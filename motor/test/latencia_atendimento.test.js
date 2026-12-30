import assert from "node:assert/strict";
import { setTimeout as esperar } from "node:timers/promises";
import test from "node:test";
import { primeiroNome } from "../src/abordagem.js";
import { nomeDe } from "../src/extrair.js";
import { criarAmbienteVez } from "../src/lab/vez_ambiente.js";
import { criarRedatorPermitido } from "../src/lab/redacao_permitida.js";

const plano = { finalidade: "esclarecimento" };
const modo = "ia";
const cenario = { sintetico: true, telefone: "5500123456799", idCenario: "latencia-atendimento", nomeCliente: "Cliente de Teste", operacaoAutomatica: true };
const turno = (lab, texto, opcoes) => lab.receberTurno({ mensagens: [{ texto }], ...opcoes });

test("cumprimento, identificação e simulação direta saem sem consultar modelos", async (t) => {
  let consultas = 0;
  const lab = await criarAmbienteVez({ cenario, redacaoLab: { modo, redator: async () => { consultas++; } } });
  t.after(() => lab.encerrar());
  const boaTarde = await turno(lab, "Boa tarde");
  assert.equal(boaTarde.respostas[0]?.texto, "Boa tarde! Tudo bem? :)");
  const identidade = await turno(lab, "Quem é você?");
  assert.match(identidade.respostas[0]?.texto, /atendimento do Ryan.*Capital Cred/);
  assert.doesNotMatch(identidade.respostas[0]?.texto, /\bVez\b/i);
  const empresa = await turno(lab, "Qual empresa?");
  assert.equal(empresa.respostas[0]?.texto, "É a Capital Cred. O Ryan é o consultor responsável.");
  const outraIdentificacao = await turno(lab, "Com quem eu falo?");
  assert.match(outraIdentificacao.respostas[0]?.texto, /atendimento do Ryan, da Capital Cred/);
  assert.doesNotMatch(outraIdentificacao.respostas[0]?.texto, /automatizad/i);
  for (const texto of ["Obrigado", "Como funciona?", "Oi", "Tudo bem?"]) await turno(lab, texto);
  const retomou = await turno(lab, "Quem é você?");
  assert.match(retomou.respostas[0]?.texto, /atendimento do Ryan/);
  assert.doesNotMatch(retomou.respostas[0]?.texto, /automatizad/i);
  assert.equal((await turno(lab, "Muito obrigada")).respostas[0]?.texto, "De nada! Se precisar, é só me chamar.");
  const simulacao = await turno(lab, "Quero uma simulação");
  assert.equal(simulacao.operacao.estado, "coleta");
  assert.match(simulacao.respostas[0]?.texto, /autorizo a simulação/);
  assert.equal(consultas, 0);
});

test("FAQ automática preserva opt-out e informa o motivo do silêncio", async (t) => {
  const lab = await criarAmbienteVez({ cenario, redacaoLab: { modo } });
  t.after(() => lab.encerrar());
  await turno(lab, "Não me mande mais mensagens");
  const r = await turno(lab, "Quem é você?");
  assert.equal(r.estado.opt_out, true);
  assert.equal(r.respostas.length, 0);
  assert.match(r.motivoSemResposta, /descadastrado/);
});

test("nomes genéricos e termos financeiros nunca viram vocativos", () => {
  for (const nome of ["Cliente de Teste", "Usuário", "Desconhecido", "Saldo", "Parcela", "Contato", "Undefined", "Null"]) {
    assert.equal(primeiroNome(nome), null);
    assert.equal(nomeDe(`Meu nome é ${nome}`), null);
  }
  assert.equal(nomeDe("A parcela e o saldo são a mesma coisa?"), null);
  assert.equal(nomeDe("Meu nome é Ana"), "Ana");
  assert.equal(primeiroNome("Dona Ana"), "Dona Ana");
});

test("429 global respeita Retry-After e impede a consulta da contingência na mesma conta", async () => {
  let chamadas = 0;
  const redigir = criarRedatorPermitido({ chave: "ficticia", tempoReal: true,
    buscar: async () => { chamadas++; return new Response(null, { status: 429, headers: { "Retry-After": "120" } }); } });
  const primeira = await redigir({ plano, modo });
  assert.equal(primeira.tentativas[0].recuperacaoMs, 120_000);
  assert.equal(primeira.tentativas[1].ignorada, true);
  const outraConversa = await redigir({ plano, modo: "comparacao" });
  assert.ok(outraConversa.tentativas.every((c) => c.ignorada));
  assert.equal(chamadas, 1);
  const reiniciado = criarRedatorPermitido({ chave: "ficticia", tempoReal: true,
    pausaOpenRouterAte: new Date(Date.now() + 60_000).toISOString(),
    buscar: async () => { chamadas++; throw Error("Provedor ainda em pausa"); } });
  assert.ok((await reiniciado({ plano, modo })).tentativas.every((c) => c.ignorada));
  assert.equal(chamadas, 1);
});

test("401 suspende o provedor inteiro e 429 de endpoint permite outra rota", async () => {
  let chamadas = 0;
  const redigir = criarRedatorPermitido({ chave: "ficticia", tempoReal: true,
    buscar: async () => { chamadas++; return new Response(null, { status: 401 }); } });
  await redigir({ plano, modo });
  const segunda = await redigir({ plano, modo });
  assert.equal(chamadas, 1);
  assert.match(segunda.tentativas[0].motivo, /Autenticação/);
  const alternativa = criarRedatorPermitido({ chave: "ficticia", tempoReal: true, buscar: async (_url, opcoes) => {
    const { model } = JSON.parse(opcoes.body);
    return model.startsWith("nvidia/")
      ? Response.json({ error: { metadata: { provider_name: "NVIDIA" } } }, { status: 429 })
      : Response.json({ model, choices: [{ message: { content: "Entendo sua dúvida e sua preocupação." } }] });
  } });
  assert.equal((await alternativa({ plano, modo })).contingencia, true);
});

test("prazo global aborta o transporte e não aproveita uma conclusão atrasada", async () => {
  let consultas = 0;
  let sinal;
  const redigir = criarRedatorPermitido({ chave: "ficticia", tempoReal: true, tempoMaxMs: 90, buscar: async (_url, opcoes) => {
    sinal = opcoes.signal;
    consultas++;
    await esperar(160);
    return Response.json({ model: JSON.parse(opcoes.body).model, choices: [{ message: { content: "Entendo sua dúvida." } }] });
  } });
  const r = await redigir({ plano, modo });
  assert.equal(sinal.aborted, true);
  assert.equal(consultas, 1);
  assert.equal(r.fonte, "fallback");
  assert.equal(r.texto, undefined);
  assert.equal(r.tentativas[1].ignorada, true);
  await esperar(90);
  assert.equal(r.fonte, "fallback");
});
