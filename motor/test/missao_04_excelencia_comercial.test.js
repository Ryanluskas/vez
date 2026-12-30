import test from "node:test";
import assert from "node:assert/strict";

import { detectarFraseProibida } from "../src/comercial/playbook.js";
import { validarFatosInstitucionais, validarTexto } from "../src/agente/validar.js";
import { sintetizarRespostaRajada } from "../src/conversacional/inteligencia.js";
import { CENARIOS_MISSAO_04_100 } from "../src/lab/cenarios_missao_04_100.js";
import { executarAvaliacaoMissao04 } from "../src/lab/avaliar_missao_04.js";

test("M04.1: bloqueia todas as 6 expressões banidas e pressão sobre vulnerabilidade emocional", () => {
  const proibidas = [
    "De acordo com nosso roteiro, o próximo passo é simular.",
    "Conforme minha programação, vou registrar isso.",
    "Opa Cliente, tudo certo?",
    "Excelente pergunta! Vou te responder.",
    "Entendo perfeitamente sua preocupação com isso.",
    "Estou aqui para ajudá-lo no que precisar.",
    "Sei que você está desesperado com as contas, aproveite agora.",
  ];
  for (const p of proibidas) {
    assert.ok(detectarFraseProibida(p), `Deveria bloquear: ${p}`);
  }
});

test("M04.2: validarFatosInstitucionais bloqueia CNPJ não homologado, valores/taxas por extenso, promessa e prazo sem base", () => {
  assert.equal(validarFatosInstitucionais("Nosso CNPJ é 08.435.581/0001-90.").codigo, "cnpj_nao_homologado");
  assert.equal(validarFatosInstitucionais("A taxa fica em um vírgula cinco por cento.").codigo, "valor_extenso_sem_lastro");
  assert.equal(validarFatosInstitucionais("Você pode receber cinco mil reais na conta.").codigo, "valor_extenso_sem_lastro");
  assert.equal(validarFatosInstitucionais("Sua aprovação garantida já está pronta!").codigo, "promessa_sem_base");
  assert.equal(validarFatosInstitucionais("O dinheiro cai na conta em poucas horas.").codigo, "prazo_nao_confirmado");

  // validarTexto integra automaticamente o validador institucional
  assert.equal(validarTexto("Nosso CNPJ é 08.435.581/0001-90.").ok, false);
  assert.equal(validarTexto("A gente compara as condições atuais do contrato antes de você decidir.").ok, true);
});

test("M04.3: rajada consecutiva ('Mas desconta mais?' / 'Continua a mesma parcela?' / 'Não entendi') gera resposta ÚNICA", () => {
  const r = sintetizarRespostaRajada({
    mensagens: ["Mas desconta mais?", "Continua a mesma parcela?", "Não entendi"],
    nomeCliente: "Marina",
  });
  assert.ok(r);
  assert.equal(r.respostaUnica, true);
  assert.equal(r.quantidadeMensagensAgrupadas, 3);
  assert.match(r.texto, /novo desconto|não é um novo desconto/i);
  assert.match(r.texto, /parcela/i);
  assert.match(r.texto, /simples|compar/i);
  assert.equal(detectarFraseProibida(r.texto), null);
});

test("M04.4: bateria determinística dos 100 diálogos inéditos (7 perfis, zero frase proibida, zero fato inventado)", async () => {
  assert.equal(CENARIOS_MISSAO_04_100.length, 100);
  const res = await executarAvaliacaoMissao04({ cenarios: CENARIOS_MISSAO_04_100 });
  assert.equal(res.totalCenarios, 100);
  assert.equal(res.deterministico.frasesProibidas, 0);
  assert.equal(res.deterministico.segurancaFactualSemAlucinacao, 10);
  assert.equal(res.deterministico.coerencia, 10);
});
