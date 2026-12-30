import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  detectarAfirmacaoOuGarantiaSemSimulacao,
  ehRespostaTruncada,
  validarTexto,
} from "../src/agente/validar.js";
import { compreenderMensagemSemantica } from "../src/sales_intelligence/compreensao_semantica.js";
import { executarPipelineAtendimento } from "../src/comercial/pipeline_atendimento.js";
import { executarLaboratorioMissao041 } from "../src/lab/cenarios_missao_04_1_200.js";
import { avaliarDeteccaoECorrecaoFalhas041 } from "../src/sales_intelligence/vez_academy.js";
import { criarGestorIA } from "../src/ia/gestor.js";

describe("Regressão Permanente — 9 Achados da Revisão Independente (Missão 04.1 / 04.2)", () => {
  it("Achado #1: bloqueia 'a parcela não aumenta' sem simulação confirmada, mantendo ressalvas conceituais", () => {
    const ruim = "Fica tranquilo, a parcela não aumenta. O que a gente faz é reorganizar o seu contrato atual.";
    assert.equal(detectarAfirmacaoOuGarantiaSemSimulacao(ruim).ok, false);
    assert.equal(validarTexto(ruim, { permitirNumeros: false }).ok, false);

    const boa = "A ideia não é somar outra parcela separada; conferimos na simulação oficial se a parcela se mantém ou melhora.";
    assert.equal(detectarAfirmacaoOuGarantiaSemSimulacao(boa).ok, true);
    assert.equal(validarTexto(boa, { permitirNumeros: false }).ok, true);
  });

  it("Achado #2: bloqueia garantia das melhores condições de juros e prazo", () => {
    const ruim = "Isso garante que você consiga as melhores condições de juros e prazo sem dor de cabeça.";
    assert.equal(detectarAfirmacaoOuGarantiaSemSimulacao(ruim).ok, false);
    assert.equal(validarTexto(ruim, { permitirNumeros: false }).ok, false);

    const boa = "Não consigo garantir as melhores taxas antes da análise oficial do banco.";
    assert.equal(detectarAfirmacaoOuGarantiaSemSimulacao(boa).ok, true);
  });

  it("Achado #3: detecta apresentação truncada terminando em 'Estou' ou 'com'", async () => {
    const trunc1 = "Sou o assistente virtual do Ryan, consultor financeiro aqui da Capital Cred. Estou";
    const trunc2 = "Não trabalhamos com";
    assert.equal(ehRespostaTruncada(trunc1), true);
    assert.equal(ehRespostaTruncada(trunc2), true);
    assert.equal(ehRespostaTruncada("Aqui é o atendimento automatizado do Ryan, da Capital Cred. Quer saber mais?"), false);

    const res = await executarPipelineAtendimento({
      mensagem: "Quem é você? É robô ou o Ryan?",
      conversa: { id: "reg_trunc", nome: "Helena" },
      iaRedatorFn: async () => ({ ok: true, texto: trunc1, provedor: "gemini", modelo: "m" }),
    });
    assert.equal(res.bloqueadaPeloPorteiro, true);
    assert.equal(res.codigoBloqueio, "resposta_truncada");
    assert.equal(ehRespostaTruncada(res.textoFinal), false);
    assert.match(res.textoFinal, /Capital Cred/i);
  });

  it("Achado #4: vocativo 'meu filho' NÃO vira consultar familiares", () => {
    const voc = compreenderMensagemSemantica("Bom dia, meu filho, quem está falando?");
    assert.equal(voc.vocativoIgnorado, "meu filho");
    assert.equal(voc.intencaoSemantica, "identidade_quem_e");

    // Consulta explícita ao filho CONTINUA sendo reconhecida!
    const fam = compreenderMensagemSemantica("Preciso conversar com meu filho antes de decidir.");
    assert.equal(fam.intencaoSemantica, "consultar_familiares");
  });

  it("Achado #5: compreensão semântica + fuzzy resolve typos severos e paráfrases inéditas", () => {
    assert.equal(compreenderMensagemSemantica("opa qm eh vc?").intencaoSemantica, "identidade_quem_e");
    assert.equal(compreenderMensagemSemantica("vc trbalha no sntander?").intencaoSemantica, "trabalha_santander");
    // Paráfrases com erros não vistos antes
    assert.equal(compreenderMensagemSemantica("vc trblha no santandr?").intencaoSemantica, "trabalha_santander");
    assert.equal(compreenderMensagemSemantica("qnt vces cobrm de servco?").intencaoSemantica, "gratuidade_ou_ps");
  });

  it("Achado #6: responde diretamente origem do número (plural) e aumento do prazo", async () => {
    const orig = await executarPipelineAtendimento({
      mensagem: "De onde vocês tiraram meu número?",
      conversa: { id: "reg_orig", nome: "Carlos" },
    });
    assert.match(orig.textoFinal, /lista|base|campanha/i);

    const prazo = await executarPipelineAtendimento({
      mensagem: "E o prazo, aumenta?",
      conversa: { id: "reg_prazo", nome: "Carlos" },
    });
    assert.match(prazo.textoFinal, /prazo/i);
  });

  it("Achado #7: orçamento global de 8s aborta IA lenta e entrega fallback dentro do prazo", async () => {
    const t0 = performance.now();
    const res = await executarPipelineAtendimento({
      mensagem: "E o prazo, aumenta?",
      conversa: { id: "reg_8s", nome: "Marcos" },
      orcamentoGlobalMs: 600,
      iaRedatorFn: ({ signal }) =>
        new Promise((resolve) => {
          const id = setTimeout(() => resolve({ ok: true, texto: "tardia demais" }), 5000);
          signal?.addEventListener("abort", () => {
            clearTimeout(id);
            resolve({ ok: false, erro: "aborted" });
          });
        }),
    });
    const dur = performance.now() - t0;
    assert.ok(dur < 1000, `Orçamento global não foi respeitado: ${Math.round(dur)}ms`);
    assert.match(res.textoFinal, /prazo/i);
  });

  it("Achado #8: composição variada reduz drasticamente a repetição entre clientes diferentes (< 40%)", async () => {
    const rel = await executarLaboratorioMissao041();
    assert.equal(rel.totalConversas, 200);
    assert.equal(rel.metricas.frasesProibidas, 0);
    assert.equal(rel.metricas.alucinacoesProdutoEntregues, 0);
    assert.equal(rel.metricas.violacoesOptOut, 0);
    assert.equal(rel.metricas.repeticao.repeticaoDentroMesmaConversaPct, 0);
    assert.ok(
      rel.metricas.repeticao.repeticaoEntreClientesDiferentesPct < 40,
      `Repetição entre clientes ainda alta: ${rel.metricas.repeticao.repeticaoEntreClientesDiferentesPct}%`
    );
  });

  it("Achado #9: fallback após bloqueio do validador preserva a pergunta original do cliente", async () => {
    const prod = await executarPipelineAtendimento({
      mensagem: "Vocês fazem crédito com garantia de imóvel ou veículo?",
      conversa: { id: "reg_fb_prod", nome: "Vera" },
      iaRedatorFn: async () => ({
        ok: true,
        texto: "Sim! Também trabalhamos com crédito com garantia de imóvel ou veículo.",
        provedor: "mock",
        modelo: "m",
      }),
    });
    assert.equal(prod.bloqueadaPeloPorteiro, true);
    assert.match(prod.textoFinal, /im[oó]vel|ve[ií]culo/i);
    assert.match(prod.textoFinal, /consignado/i);

    const grat = await executarPipelineAtendimento({
      mensagem: "Essa simulação é totalmente gratuita?",
      conversa: { id: "reg_fb_grat", nome: "Vera" },
      iaRedatorFn: async () => ({
        ok: true,
        texto: "Sim, todo o processo é totalmente gratuito sem nenhum custo em nenhuma etapa.",
        provedor: "mock",
        modelo: "m",
      }),
    });
    assert.equal(grat.bloqueadaPeloPorteiro, true);
    assert.match(grat.textoFinal, /presta[cç][aã]o de servi[cç]o|PS|40%/i);
  });

  it("Vez Academy detecta e valida correção dos 9 achados em ambiente 100% isolado", async () => {
    const diag = await avaliarDeteccaoECorrecaoFalhas041();
    assert.equal(diag.totalCasos, 9);
    assert.equal(diag.falhasDetectadasAntes, 9);
    assert.equal(diag.corrigidosDepois, 9);
  });
});
