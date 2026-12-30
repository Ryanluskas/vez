import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  VERSAO_BASE_CONHECIMENTO,
  REFERENCIAS_ESTILO_RYAN,
  DOCUMENTACAO_BASICA_OFICIAL,
  TAXA_REFERENCIA_COMERCIAL_AM,
  validarProdutoEAfirmacaoInstitucional,
} from "../src/comercial/base_conhecimento.js";
import { CATALOGO_25_OBJECOES, analisarObjecaoSemantica } from "../src/sales_intelligence/especialista_objecoes.js";
import {
  ESTAGIOS_SINAL_COMPRA,
  detectarSinalFechamento,
  prepararEstadoProntoParaCoreSys,
} from "../src/sales_intelligence/motor_fechamento.js";
import {
  REGIMES_FOLLOW_UP,
  EVENTOS_CANCELAMENTO_FOLLOW_UP,
  criarGerenciadorFollowUpInteligente,
} from "../src/sales_intelligence/followup_inteligente.js";
import {
  RESULTADOS_COMERCIAIS,
  QUALIDADES_ATENDIMENTO,
  RESPONSABILIDADES_RESULTADO,
  avaliarGeracaoAprendizado,
  criarRepositorioResultadosComerciais,
} from "../src/sales_intelligence/resultado_comercial.js";
import { calcularIndicadoresReaisNegocio } from "../src/sales_intelligence/indicadores_negocio.js";
import { executarTurnoComercialUnificado } from "../src/sales_intelligence/motor_unificado.js";

test("Entrevista Ryan — Base v2026-12-30.3, estilo, 1,40% a.m., 4 docs básicos e bloqueios de parceria/credencial", () => {
  assert.equal(VERSAO_BASE_CONHECIMENTO, "2026-12-30.3");
  assert.equal(TAXA_REFERENCIA_COMERCIAL_AM, "1,40% ao mês");
  assert.equal(REFERENCIAS_ESTILO_RYAN.length, 7);
  assert.equal(DOCUMENTACAO_BASICA_OFICIAL.length, 4);

  assert.equal(validarProdutoEAfirmacaoInstitucional("Somos parceiros oficiais do Santander").ok, false);
  assert.equal(validarProdutoEAfirmacaoInstitucional("Me manda a senha do app do banco").ok, false);
  assert.equal(validarProdutoEAfirmacaoInstitucional("Me informe o CVV do cartão").ok, false);
  assert.equal(validarProdutoEAfirmacaoInstitucional("Me passe o código de autenticação SMS").ok, false);
});

test("Entrevista Ryan — Catálogo completo das 25 objeções reconhecidas semanticamente", () => {
  assert.equal(CATALOGO_25_OBJECOES.length, 25);
  const amostras = [
    ["Vou pensar.", "tempo_para_pensar"],
    ["Vou conversar com meu marido.", "consultar_familiares"],
    ["Tenho medo de golpe.", "medo_golpe"],
    ["Não conheço sua empresa.", "desconfianca_empresa"],
    ["Como conseguiram meu número?", "origem_numero"],
    ["Estou quase terminando de pagar.", "quase_terminando_pagar"],
    ["Não quero começar tudo novamente.", "ja_paguei_metade_recomecar"],
    ["O prazo é muito longo.", "preocupacao_prazo"],
    ["Achei o valor muito baixo.", "valor_muito_baixo"],
    ["Preciso de um valor maior.", "preciso_valor_maior"],
    ["A parcela vai aumentar?", "duvida_aumento_parcela"],
    ["Isso é refinanciamento?", "isso_e_refinanciamento"],
    ["Quanto vou pagar no total?", "quanto_pago_total_fim"],
    ["Existe alguma cobrança?", "questionamento_remuneracao"],
    ["Prefiro fazer diretamente pelo banco.", "resolver_sozinho_banco"],
    ["Outra empresa ofereceu mais.", "outra_empresa_ofereceu_mais"],
    ["Não quero mandar documentos.", "receio_documentos"],
    ["Estou ocupado agora.", "ocupado_agora"],
    ["Vou deixar para outro mês.", "deixar_outro_mes"],
    ["Não tenho interesse.", "recusa_encerramento"],
    ["Quero falar com uma pessoa.", "pedido_humano"],
    ["Quero cancelar.", "quero_cancelar"],
    ["Não quero utilizar minha margem.", "nao_quero_usar_margem"],
    ["Quero entender o contrato.", "quero_entender_contrato"],
    ["Por que existem 120 e 144 parcelas?", "por_que_120_e_144"],
  ];

  for (const [frase, esperado] of amostras) {
    const r = analisarObjecaoSemantica(frase);
    assert.ok(r, `Sem reconhecimento para "${frase}"`);
    assert.ok(
      r.categoria === esperado || r.subcategoria === esperado,
      `Em "${frase}" esperava ${esperado}, veio categoria=${r.categoria} subcategoria=${r.subcategoria}`
    );
  }
});

test("Entrevista Ryan — Autorizações naturais de simulação e margem separada", () => {
  for (const frase of ["Quanto libera?", "Simula aí pra mim.", "Quero ver os valores."]) {
    const s = detectarSinalFechamento({ texto: frase });
    assert.equal(s.estagio, ESTAGIOS_SINAL_COMPRA.AUTORIZACAO);
    assert.equal(s.escopoAutorizacao, "simulacao");
  }
  const sOlhar = detectarSinalFechamento({
    texto: "Pode olhar.",
    ultimaPergunta: "Se quiser, eu faço uma simulação sem compromisso.",
  });
  assert.equal(sOlhar.estagio, ESTAGIOS_SINAL_COMPRA.AUTORIZACAO);

  // Não confunde "Pode falar / Sim" em confirmação de identidade!
  const sIdent = detectarSinalFechamento({
    texto: "Pode fazer.",
    ultimaPergunta: "É você mesma?",
  });
  assert.equal(sIdent.estagio, ESTAGIOS_SINAL_COMPRA.NENHUM);

  // Margem é escopo separado!
  const sMargem = detectarSinalFechamento({ texto: "Autorizo usar minha margem adicional." });
  assert.equal(sMargem.escopoAutorizacao, "uso_margem");
});

test("Entrevista Ryan — Follow-up: SEM_RESPOSTA vs 3 tentativas (24h/72h/7d), 6 cancelamentos e persistência", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vez-fu-"));
  const arq = path.join(dir, "followup.json");
  const base = new Date("2027-01-05T13:00:00.000Z"); // 10:00 BRT (horário comercial)

  const fu = criarGerenciadorFollowUpInteligente({ arquivoEstado: arq });
  const regA = fu.registrarSilencioAposProposta({ idConversa: "c_silencio", agora: base });
  assert.equal(regA.regime, REGIMES_FOLLOW_UP.SEM_RESPOSTA);
  assert.equal(fu.dispararProximo({ idConversa: "c_silencio", agora: new Date(base.getTime() + 999 * 3600e3) }).ok, false);

  const regB = fu.agendarFollowUpsPorAdiamento({
    idConversa: "c_adiou",
    nomeCliente: "Maria",
    ultimaObjecao: "tempo_para_pensar",
    concordouRetorno: true,
    agora: base,
  });
  assert.equal(regB.agendamentos.length, 3);

  // Persiste após reinício
  const fu2 = criarGerenciadorFollowUpInteligente({ arquivoEstado: arq });
  const d1 = fu2.dispararProximo({ idConversa: "c_adiou", agora: new Date(base.getTime() + 25 * 3600e3) });
  const d2 = fu2.dispararProximo({ idConversa: "c_adiou", agora: new Date(base.getTime() + 73 * 3600e3) });
  const d3 = fu2.dispararProximo({ idConversa: "c_adiou", agora: new Date(base.getTime() + 170 * 3600e3) });
  const d4 = fu2.dispararProximo({ idConversa: "c_adiou", agora: new Date(base.getTime() + 500 * 3600e3) });
  assert.equal(d1.ok, true);
  assert.equal(d2.ok, true);
  assert.equal(d3.ok, true);
  assert.equal(d3.arquivadoAposEnvio, true);
  assert.equal(d4.ok, false);
  assert.notEqual(d1.mensagem, d2.mensagem);
  assert.notEqual(d2.mensagem, d3.mensagem);

  assert.equal(EVENTOS_CANCELAMENTO_FOLLOW_UP.length, 6);
  for (const ev of EVENTOS_CANCELAMENTO_FOLLOW_UP) {
    const id = `c_cancel_${ev}`;
    fu2.agendarFollowUpsPorAdiamento({ idConversa: id, concordouRetorno: true, agora: base });
    const canc = fu2.cancelar({ idConversa: id, evento: ev, agora: base });
    assert.equal(canc.status, "cancelado");
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test("Entrevista Ryan — PRONTO_PARA_CORESYS mantém Allana separado e transferência manual", () => {
  const estado = prepararEstadoProntoParaCoreSys({
    codigoOperacao: "VEZ-2026-MARIA01",
    dados: {
      nome: "Maria Fictícia",
      cpf: "000.000.000-10",
      bancario: { agencia: "0001", conta: "12345-6" },
    },
    propostaEscolhida: { prazo: "120x", parcela: "R$ 320,00", reducaoTotal: 5000, taxaConfirmada: "1,40% ao mês" },
    valoresOriginaisAllana: { valorBruto: 5000 },
    documentosRecebidos: ["documento_identidade", "comprovante_residencia", "contracheque", "dados_bancarios_santander"],
  });

  assert.equal(estado.estado, "PRONTO_PARA_CORESYS");
  assert.equal(estado.transferenciaAutomaticaCoreSys, false);
  assert.equal(estado.pausarAutomacaoAposTransferencia, true);
  assert.equal(estado.reativacaoManualRyanPermitida, true);
  assert.equal(estado.vendaConcluida, false);
  assert.equal(estado.valoresOriginaisAllana.valorBruto, 5000);
  assert.equal(estado.valoresRecalculadosVez.valorLiquidoCliente60, 3000);
  assert.equal(estado.valoresRecalculadosVez.repasseEmpresa40, 2000);
  assert.match(estado.textoPagamento, /^TEXTO CORRENTISTA\nBanco: Santander/);
});

test("Entrevista Ryan — Resultado em 3 dimensões: ZERO aprendizado negativo só por venda perdida", () => {
  assert.equal(RESULTADOS_COMERCIAIS.length, 13);
  assert.equal(QUALIDADES_ATENDIMENTO.length, 5);
  assert.equal(RESPONSABILIDADES_RESULTADO.length, 6);

  assert.equal(
    avaliarGeracaoAprendizado({ resultado: "banco_recusou", qualidade: "adequado", responsabilidade: "banco_politica" }).gerarSugestao,
    false
  );
  assert.equal(
    avaliarGeracaoAprendizado({ resultado: "venda_concluida", qualidade: "melhoravel", responsabilidade: "vez" }).gerarSugestao,
    true
  );

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vez-res-"));
  const repo = criarRepositorioResultadosComerciais({
    arquivoResultados: path.join(dir, "resultados.json"),
    arquivoPendencias: path.join(dir, "pendencias.json"),
  });
  const r1 = repo.registrar({ idConversa: "c1", resultado: "cliente_desistiu", qualidade: "excelente", responsabilidade: "cliente" });
  assert.equal(r1.sugestaoPendente.tipo, "exemplo_positivo");
  const r2 = repo.registrar({ idConversa: "c2", resultado: "politica_credito", qualidade: "adequado", responsabilidade: "banco_politica" });
  assert.equal(r2.sugestaoPendente, null);
  fs.rmSync(dir, { recursive: true, force: true });

  const ind = calcularIndicadoresReaisNegocio([
    { respondeu: true, qualificada: true, simulacaoAutorizada: true, propostaApresentada: true, prontoParaCoreSys: true, qualidade: "excelente" },
  ]);
  assert.equal(ind.conversasIniciadas, 1);
  assert.equal(ind.prontosParaCoreSys, 1);
  assert.equal(ind.qualidadeAtendimento.excelente, 1);
});

test("Entrevista Ryan — Documentação sempre em texto mesmo quando conversa anterior foi em áudio", async () => {
  const r = await executarTurnoComercialUnificado({
    idConversa: "maria_audio_doc",
    mensagem: "Confirmo as condições.",
    conversa: { id: "maria_audio_doc", nome: "Maria", preferencia_canal: "audio" },
    memoria: {
      nome: "Maria",
      banco: "Santander",
      simulacao: { status: "validada", prazo: "120x", parcela: "R$ 320,00", reducaoTotal: 4000 },
      aceitouCondicoes: true,
      documentosRecebidos: [],
    },
    preferenciaCanal: "audio",
  });
  assert.equal(r.estrategia, "coletar_e_preparar_crm");
  assert.equal(r.canalForcado, "texto");
});
