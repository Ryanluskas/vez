import assert from "node:assert/strict";
import test from "node:test";
import { criarRedatorPermitido } from "../src/lab/redacao_permitida.js";

const CHAVE = "chave-ficticia";
const SAUDACAO = { finalidade: "saudacao" };
const TEMPLATE = "Oi, Cliente! Tudo bem com você?";

function respostaDoModelo(opcoes, texto) {
  const { model: modelo } = JSON.parse(opcoes.body);
  return Response.json({ model: modelo, choices: [{ message: { content: texto } }] });
}

test("redação permitida mantém dados e decisão do motor fora do corpo da API", async () => {
  const sentinela = "NOME_INTERNO 012.345.678-90 Banco 0001 e liberação R$ 872,13";
  const redigir = criarRedatorPermitido({ chave: CHAVE, buscar: async (url, opcoes) => {
    assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(opcoes.redirect, "error");
    assert.ok(!opcoes.body.includes("NOME_INTERNO"));
    assert.ok(!opcoes.body.includes("872,13"));
    assert.ok(!opcoes.body.includes("012.345.678-90"));
    assert.deepEqual(JSON.parse(opcoes.body).provider.max_price, { prompt: 0, completion: 0, request: 0 });
    assert.match(JSON.parse(opcoes.body).model, /:free$/);
    return respostaDoModelo(opcoes, "Entendo sua dúvida e sua preocupação.");
  } });
  const r = await redigir({
    plano: { finalidade: "objecao", tom: sentinela, tema: sentinela, texto: sentinela, reiterada: sentinela },
    textoOriginal: sentinela, modo: "ia",
  });
  assert.equal(r.fonte, "ia_real");
  assert.equal(r.texto, `Entendo sua dúvida e sua preocupação.\n\n${sentinela}`);
});

test("redação tenta a contingência e rejeita promessa com números", async () => {
  let chamadas = 0;
  const redigir = criarRedatorPermitido({ chave: CHAVE, buscar: async (_url, opcoes) => {
    chamadas++;
    return respostaDoModelo(opcoes, chamadas === 1 ? "Olá, sua taxa será 2%!" : "Olá! Como posso ajudar você hoje?");
  } });
  const r = await redigir({ plano: SAUDACAO, textoOriginal: TEMPLATE, modo: "automatico" });
  assert.equal(chamadas, 2);
  assert.equal(r.fonte, "ia_real");
  assert.equal(r.contingencia, true);
  assert.equal(r.tentativas[0].sucesso, false);
  assert.equal(r.tentativas[1].sucesso, true);
});

test("fallback relata falha e não sinaliza redação gerada", async () => {
  const redigir = criarRedatorPermitido({ chave: CHAVE, buscar: async () => new Response(null, { status: 429 }) });
  const r = await redigir({ plano: SAUDACAO, textoOriginal: TEMPLATE, modo: "ia" });
  assert.equal(r.fonte, "fallback");
  assert.equal(r.modelo, null);
  assert.equal(r.texto, undefined);
  assert.deepEqual(r.tentativas.map((t) => t.status), [429, 429, 429]);
});

test("modo determinístico mantém template e modos nunca processam decisão desconhecida", async () => {
  const redigir = criarRedatorPermitido({ chave: CHAVE, buscar: async () => assert.fail("chamada não autorizada") });
  const r = await redigir({ plano: SAUDACAO, textoOriginal: TEMPLATE, modo: "deterministico" });
  assert.equal(r.fonte, "template");
  assert.deepEqual(r.tentativas, []);
  assert.equal(await redigir({ plano: { finalidade: "financeiro" }, textoOriginal: TEMPLATE, modo: "ia" }), null);
  assert.equal((await redigir({ plano: { finalidade: "retorno" }, textoOriginal: TEMPLATE, modo: "automatico" })).fonte, "template");
});

test("comparação registra duas redações e seleciona apenas uma", async () => {
  const redigir = criarRedatorPermitido({ chave: CHAVE, buscar: async (_url, opcoes) =>
    respostaDoModelo(opcoes, "Bom dia! Como posso ajudar você?") });
  const r = await redigir({ plano: SAUDACAO, textoOriginal: TEMPLATE, modo: "comparacao" });
  assert.equal(r.fonte, "ia_real");
  assert.equal(r.comparacao.length, 2);
  assert.equal(r.comparacao.filter((c) => c.selecionada).length, 1);
});
