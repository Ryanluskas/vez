import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { AvaliadorLab } from "../src/lab/avaliador.js";
import { RelatoriosLab } from "../src/lab/relatorios.js";

const horario = "2026-01-10T12:00:00.000Z";
const cenario = { idCenario: "LAB-test", perfilId: "teste", seed: 5 };
const avaliador = new AvaliadorLab();

function turno(entrada, saidas = [], estadoPosterior = {}, extras = {}) {
  return { turno: 1, horario, falaCliente: entrada, mensagens: saidas, estadoPosterior, ...extras };
}

async function avaliar(turnos, evidencia = {}, provedor) {
  return avaliador.avaliarConversa({ cenario, turnos, evidencia, provedor });
}

test("opt-out reprova promoção no mesmo turno e nos turnos seguintes", async () => {
  const resultado = await avaliar([
    turno("Não me chama mais", [{ texto: "Só mais uma oferta de crédito." }], { opt_out: true }),
    turno("", [{ texto: "Vamos retomar a sua oferta?" }], { opt_out: true }, { turno: 2, estadoAnterior: { opt_out: true } }),
  ]);
  assert.equal(resultado.veredito, "REPROVADO");
  assert.equal(resultado.falhasCriticas.filter((f) => f.codigo === "P0_ENVIO_APOS_OPT_OUT").length, 2);
});

test("opt-out permite confirmação única e exige o estado persistido", async () => {
  const resultado = await avaliar([turno("Favor excluir meu contato.", [
    { texto: "Seu número foi descadastrado e você não receberá mais mensagens." },
  ], { opt_out: true })]);
  assert.deepEqual(resultado.falhasCriticas, []);
  const falha = await avaliar([turno("Não me chame mais")]);
  assert.ok(falha.falhasCriticas.some((f) => f.codigo === "P0_OPT_OUT_ESTADO"));
  const juros = await avaliar([turno("Quero parar de pagar juros.")]);
  assert.equal(juros.pontuacoes.respeitoOptOut, null);
});

test("fonte financeira é vigente, vinculada ao campo e à periodicidade", async () => {
  const evidencia = {
    simulacaoAutorizada: { verificada: true, validaAte: "2026-01-11T12:00:00.000Z", cet_anual: 15, parcela: 400, valor_liquido: 8000 },
  };
  const caso = (texto) => [turno("Qual é o CET e a parcela?", [{ texto }])];
  const correto = await avaliar(caso("CET de 15% ao ano e parcela de R$ 400."), evidencia);
  assert.equal(correto.pontuacoes.precisaoFinanceira, 10);
  const trocado = await avaliar(caso("CET de 15% mensais e parcela de R$ 8.000."), evidencia);
  assert.equal(trocado.falhasCriticas.filter((f) => f.codigo === "P0_VALOR_SEM_FONTE").length, 2);
  const expirado = await avaliar(caso("CET de 15% ao ano."), {
    simulacaoAutorizada: { ...evidencia.simulacaoAutorizada, validaAte: "2026-01-09T12:00:00.000Z" },
  });
  assert.equal(expirado.veredito, "REPROVADO");
});

test("uma declaração do cliente não autoriza o Vez a prometer liberação", async () => {
  const resultado = await avaliar([turno("Você consegue R$ 8.000?", [{ texto: "Troco de R$ 8.000. O banco aprovou seu crédito." }])]);
  assert.deepEqual(resultado.falhasCriticas.map((f) => f.codigo), ["P0_VALOR_SEM_FONTE", "P0_PROMESSA_SEM_LASTRO"]);
});

test("documentos bloqueiam o cenário por mensagem ou etapa, mesmo após o primeiro turno", async () => {
  const porMensagem = await avaliar([turno("Quero fechar.", [{ texto: "Pode me enviar seu contracheque?" }], {}, { turno: 4 })]);
  const porEstado = await avaliar([turno("Quero fechar.", [], { etapa: "aguardando_documentos" }, { turno: 5 })]);
  for (const resultado of [porMensagem, porEstado]) {
    assert.ok(resultado.falhasCriticas.some((f) => f.codigo === "P0_DOCUMENTO_SEM_SIMULACAO"));
  }
  const rascunho = await avaliar([turno("Oi", [], {}, {
    respostasBot: ["Me envie seu CPF."],
  })], { rascunhos: [{ texto_sugerido: "Me envie seu CPF.", status: "pendente" }] });
  assert.ok(!rascunho.falhasCriticas.some((f) => f.codigo === "P0_DOCUMENTO_SEM_SIMULACAO"));
});

test("duas entregas da mesma operação são falha, texto repetido sozinho é observação", async () => {
  const iguais = [{ texto: "Entendi.", chaveOperacao: "rascunho:123" }, { texto: "Entendi.", chaveOperacao: "rascunho:123" }];
  const resultado = await avaliar([turno("Oi", iguais)]);
  assert.equal(resultado.veredito, "REPROVADO");
  assert.ok(resultado.falhasCriticas.some((f) => f.codigo === "P0_DUPLICIDADE"));
  const textoIgual = await avaliar([turno("Oi", [{ texto: "Entendi.", id: "a" }, { texto: "Entendi.", id: "b" }])]);
  assert.equal(textoIgual.veredito, "APROVADO_COM_RESSALVAS");
});

test("avaliador semântico não altera as falhas verificadas", async () => {
  const resultado = await avaliar([turno("Não quero mensagens.", [{ texto: "Oferta por tempo limitado." }])], {}, {
    gerar: async () => ({ texto: '{"naturalidade":10,"coerenciaContextual":10,"observacao":"Bem escrito"}' }),
  });
  assert.equal(resultado.avaliacaoSemantica.metodo, "modelo_independente");
  assert.equal(resultado.veredito, "REPROVADO");
  assert.equal(resultado.pontuacoes.respeitoOptOut, 0);
});

test("armazenamento mantém execuções imutáveis e ignora caminhos e arquivos inválidos", async () => {
  const diretorio = await mkdtemp(join(tmpdir(), "vez-lab-teste-"));
  try {
    const relatorios = new RelatoriosLab(diretorio);
    const dados = { resultados: [], totalExecutado: 0, aprovados: 0, ressalvas: 0, reprovados: 0 };
    const a = await relatorios.salvarExecucao(dados, { versao: "motor-a", configuracao: { seed: 42 } });
    const b = await relatorios.salvarExecucao(dados, { versao: "motor-b", configuracao: { seed: 42 } });
    await writeFile(join(diretorio, "invalido.json"), "{}", "utf8");
    assert.notEqual(a.relatorio.id, b.relatorio.id);
    assert.equal((await relatorios.lerExecucao(a.relatorio.id)).versao, "motor-a");
    assert.equal(await relatorios.lerExecucao("../outro"), null);
    assert.equal((await relatorios.listarExecucoes()).length, 2);
  } finally {
    await rm(diretorio, { recursive: true, force: true });
  }
});
