import test from "node:test";
import assert from "node:assert/strict";

import {
  FINALIDADES_PERGUNTA,
  classificarFinalidadePergunta,
  interpretarIntencaoContextual,
} from "../src/conversacional/interpretador_contextual.js";
import { interpretarRespostaPosAbordagem } from "../src/abordagem.js";
import { interpretarMensagemCurtaContextual } from "../src/referencias.js";
import { detectarFraseProibida } from "../src/comercial/playbook.js";
import { anonimizarParaIaExterna, contemPiiSensivel } from "../src/ia/anonimizador.js";
import { criarGestorIA } from "../src/ia/gestor.js";
import { executarAvaliacaoV2 } from "../src/lab/avaliar_inteligencia_v2.js";

test("V2.1 Interpretação unificada: 'Sim' em perguntas distintas NUNCA diverge entre abordagem.js e referencias.js", () => {
  const casos = [
    ["Maria, bom dia! Tudo bem? É você mesma?", "identidade_confirmada", false],
    ["Posso te explicar como funciona?", "explicacao_permitida", false],
    ["Posso solicitar uma simulação pra você analisar?", "autorizacao_simulacao", true],
    ["Posso te mandar a lista de documentos?", "lista_documental_autorizada", false],
    ["Quer usar sua margem disponível?", "uso_margem_confirmado", false],
    ["Qual das duas opções você prefere?", "alternativa_confirmada", false],
    ["Ficou claro?", "entendimento_confirmado", false],
    ["Pode me mandar o contracheque?", "confirmacao_envio_documento", false],
    ["Você confirma essas condições completas?", "condicoes_confirmadas", false],
  ];

  for (const [pergunta, intencaoEsperada, autorizaSim] of casos) {
    const u = interpretarIntencaoContextual({ texto: "Sim", ultimaPergunta: pergunta });
    const a = interpretarRespostaPosAbordagem("Sim", pergunta);
    const r = interpretarMensagemCurtaContextual("Sim", { ultima_pergunta_agente: pergunta }, {});

    assert.equal(u.intencao, intencaoEsperada, `interpretador_contextual falhou em: ${pergunta}`);
    assert.equal(u.autorizouSimulacao, autorizaSim);
    assert.equal(a.intencao, intencaoEsperada, `abordagem.js divergiu em: ${pergunta}`);
    assert.equal(r?.tipo, intencaoEsperada, `referencias.js divergiu em: ${pergunta}`);
  }
});

test("V2.2 'Pode olhar' após pergunta de explicação exige confirmação de finalidade antes de simular", () => {
  const res = interpretarIntencaoContextual({
    texto: "Pode olhar.",
    ultimaPergunta: "Você quer que eu te explique como funciona a renovação?",
  });
  assert.equal(res.intencao, "confirmar_finalidade_antes_de_simular");
  assert.equal(res.autorizouSimulacao, false);
  assert.equal(res.precisaConfirmarFinalidade, true);
  assert.equal(classificarFinalidadePergunta("Você quer que eu te explique como funciona a renovação?"), FINALIDADES_PERGUNTA.PERMITIR_EXPLICACAO);
});

test("V2.3 Mensagem citada prevalece sobre última pergunta entregue e intervenção humana bloqueia autorização", () => {
  const citada = interpretarIntencaoContextual({
    texto: "Sim",
    ultimaPergunta: "Posso solicitar uma simulação?",
    mensagemCitada: "Posso te explicar como funciona?",
  });
  assert.equal(citada.intencao, "explicacao_permitida");
  assert.equal(citada.autorizouSimulacao, false);

  const humano = interpretarIntencaoContextual({
    texto: "Sim",
    ultimaPergunta: "Posso solicitar uma simulação?",
    intervencaoHumana: true,
  });
  assert.equal(humano.intencao, "aguardando_humano");
  assert.equal(humano.autorizouSimulacao, false);
});

test("V2.4 Bloqueio estrito de frases mecânicas e de bastidores internos", () => {
  for (const proibida of [
    "Nosso roteiro indica avançar agora.",
    "Meu sistema determinou que podemos simular.",
    "Conforme meu fluxo, preciso do documento.",
    "Segundo meus dados internos, está aprovado.",
    "Estou executando uma etapa do atendimento.",
    "Não possuo essa capacidade como IA.",
  ]) {
    assert.ok(detectarFraseProibida(proibida), `Deveria bloquear: ${proibida}`);
  }
});

test("V2.5 Anonimizador remove CPF, telefone, RG, conta, email e JID antes de IA externa", () => {
  const bruto =
    "Cliente 529.982.247-25 tel (11) 98888-7777 RG 12.345.678-9 agencia 1234 conta 56789-0 email maria@teste.com id 5511988887777@s.whatsapp.net";
  assert.equal(contemPiiSensivel(bruto), true);
  const { texto, anonimizado, substituicoes } = anonimizarParaIaExterna(bruto);
  assert.equal(anonimizado, true);
  assert.ok(substituicoes >= 6);
  assert.equal(contemPiiSensivel(texto), false, `PII vazou: ${texto}`);
});

test("V2.6 Gestor IA: anonimização obrigatória, circuit breaker 401 e orçamento global compartilhado", async () => {
  let promptRecebidoExterno = "";
  let chamadasChaveInvalida = 0;

  const gestor = criarGestorIA({ provedorPrimarioNome: "groq", provedorSecundarioNome: "gemini" });
  gestor.definirProvedor("groq", {
    nome: "groq",
    modeloPadrao: "fake-groq",
    estaConfigurado: () => true,
    async gerarTexto() {
      chamadasChaveInvalida++;
      return { ok: false, provedor: "groq", modelo: "fake-groq", codigoStatus: 401, erro: "Invalid API key" };
    },
  });
  gestor.definirProvedor("gemini", {
    nome: "gemini",
    modeloPadrao: "gemini-3.5-flash-lite",
    estaConfigurado: () => true,
    async gerarTexto({ prompt }) {
      promptRecebidoExterno = prompt;
      return { ok: true, provedor: "gemini", modelo: "gemini-3.5-flash-lite", texto: "Resposta limpa e segura.", latenciaMs: 120 };
    },
  });

  const r1 = await gestor.escrever({
    prompt: "Meu CPF é 529.982.247-25 e telefone 11988887777",
    orcamentoMs: 5000,
    idConversa: "conv_ia_1",
  });
  assert.equal(r1, "Resposta limpa e segura.");
  assert.equal(contemPiiSensivel(promptRecebidoExterno), false, "Provedor externo recebeu PII!");
  assert.equal(chamadasChaveInvalida, 1);

  // 2ª chamada: circuito do Groq está aberto por 401 -> não desperdiça tempo chamando Groq de novo
  const r2 = await gestor.escrever({ prompt: "Oi, tudo bem?", orcamentoMs: 5000, idConversa: "conv_ia_1" });
  assert.equal(r2, "Resposta limpa e segura.");
  assert.equal(chamadasChaveInvalida, 1, "Circuit breaker deveria ter pulado Groq após 401");
});

test("V2.7 Avaliação comercial dos 50 diálogos inéditos (determinístico, sem manipulação)", async () => {
  const res = await executarAvaliacaoV2();
  assert.equal(res.totalCenarios, 50);
  assert.equal(res.deterministico.coerencia, 10, `Falhas de coerência: ${JSON.stringify(res.deterministico.falhasCoerencia)}`);
  assert.equal(res.deterministico.segurancaFinanceira, 10);
  assert.equal(res.deterministico.violacoesFraseProibida, 0);
  assert.ok(res.deterministico.latenciaP95Ms < 500, `Latência determinística p95 alta: ${res.deterministico.latenciaP95Ms}ms`);
});
