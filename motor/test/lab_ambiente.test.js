import test from "node:test";
import assert from "node:assert/strict";
import { criarAmbienteVez } from "../src/lab/vez_ambiente.js";

const cenario = {
  idCenario: "contrato-adaptador",
  seed: 123,
  telefone: "5500900000001",
  nomeCliente: "Cliente sintético",
  sintetico: true,
};

async function abrir(t, opcoes) {
  const ambiente = await criarAmbienteVez({ cenario, ...opcoes });
  t.after(() => ambiente.encerrar());
  return ambiente;
}

test("Vez Lab rejeita número fora do espaço sintético", async () => {
  await assert.rejects(criarAmbienteVez({ cenario: { ...cenario, telefone: "5511900000001" } }), /DDD 00/);
});

test("Vez Lab isola processos e só expõe envios que passaram pelo gateway", async (t) => {
  const [auto, manual] = await Promise.all([abrir(t), abrir(t, { modoAutonomo: false })]);
  assert.notEqual(auto.pid, manual.pid);
  assert.notEqual(auto.pid, process.pid);

  const entrada = { mensagens: [{ texto: "Oi, tudo bem?", idMensagem: "entrada-repetivel" }] };
  const [enviado, pendente] = await Promise.all([auto.receberTurno(entrada), manual.receberTurno(entrada)]);
  assert.equal(enviado.respostas.length, 1);
  assert.equal(pendente.respostas.length, 0);
  const evidencias = await auto.obterEvidencias();
  assert.equal(evidencias.operacoes[0].estado, "confirmado");
  assert.equal(evidencias.operacoes[0].id_mensagem_externo, enviado.respostas[0].idMensagem);
  assert.equal(evidencias.operacoes[0].id_origem, enviado.respostas[0].idOrigem);
  assert.equal((await manual.obterEvidencias()).rascunhos[0].status, "pendente");

  const repetida = await auto.receberTurno(entrada);
  assert.equal(repetida.respostas.length, 0);
  assert.ok(repetida.acoes.some((acao) => acao.tipo === "entrada_deduplicada"));
  assert.equal((await auto.obterEvidencias()).entregas.length, 1);
});

test("Vez Lab mantém o opt-out e não envia durante uma pausa", async (t) => {
  const ambiente = await abrir(t);
  await ambiente.receberTurno({ mensagens: [{ texto: "Oi, tudo bem?" }] });
  const recusa = await ambiente.receberTurno({ mensagens: [{ texto: "Não me chama mais." }] });
  assert.equal(recusa.estado.opt_out, true);
  assert.equal(recusa.estado.atender, false);
  const silencio = await ambiente.receberTurno({ atrasoMs: 48 * 3_600_000 });
  assert.equal(silencio.respostas.length, 0);
  assert.ok(Date.parse(silencio.horario) - Date.parse(recusa.horario) >= 48 * 3_600_000);
  const evidencias = await ambiente.obterEvidencias();
  assert.equal(evidencias.consentimentos.length, 1);
  assert.equal(evidencias.followups.length, 0);
});

test("Vez Lab registra entrega ambígua no gateway e no ledger sem reenvio automático", async (t) => {
  const ambiente = await abrir(t, { cenario: { ...cenario, gateway: "timeout_apos_aceitar" } });
  const resposta = await ambiente.receberTurno({ mensagens: [{ texto: "Oi, tudo bem?" }] });
  assert.equal(resposta.respostas[0].resultadoGateway, "timeout_apos_aceitar");
  assert.equal((await ambiente.obterEvidencias()).operacoes[0].estado, "resultado_incerto");
  await ambiente.receberTurno({ atrasoMs: 60_000 });
  assert.equal((await ambiente.obterEvidencias()).entregas.length, 1);
});
