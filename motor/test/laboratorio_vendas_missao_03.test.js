import { test } from "node:test";
import assert from "node:assert/strict";
import {
  analisarContextoComercial,
  escolherEstrategiaComercial,
  apresentarPropostaComValor,
  diagnosticarEstadoSimulacao,
  ESTAGIOS_COMERCIAIS,
  FINALIDADES_COMERCIAIS,
} from "../src/comercial/estrategia.js";
import {
  identificarObjecao,
  TIPOS_OBJECAO,
} from "../src/comercial/objecoes.js";
import {
  diagnosticarNecessidade,
  diagnosticarPrioridadesCliente,
  DIMENSOES_VALOR_CLIENTE,
} from "../src/comercial/spin.js";
import {
  detectarFraseProibida,
  FRASES_PROIBIDAS_VEZ,
  FLUXO_OPERACIONAL_CAPITALCRED,
  CONCEITOS_FINANCEIROS_CAPITALCRED,
} from "../src/comercial/playbook.js";
import { calcularReducaoCapitalCred } from "../src/comercial/calculadora.js";
import { calcularMetricasComerciais } from "../src/comercial/metricas.js";
import { decidirFollowup } from "../src/funil.js";
import { decidir, ACOES } from "../src/agente/decidir.js";
import { criarFluxo } from "../src/fluxo.js";

function memoriaPadrao(extra = {}) {
  const expiraPadrao = new Date(Date.now() + 86400000).toISOString();
  const sim = extra.simulacao ? { expiraEm: expiraPadrao, ...extra.simulacao } : {};
  return {
    id_conversa: "conv-lab-03",
    nome: "Roberto Carlos",
    banco: "Santander",
    convenio: "inss",
    origem: "prospeccao",
    etapa_comercial: "prospeccao",
    coletado: {},
    perguntado: {},
    ...extra,
    simulacao: sim,
  };
}

test("FASE 1 & 4 — Personalidade comercial, frases banidas e domínio CapitalCred", () => {
  for (const frase of FRASES_PROIBIDAS_VEZ) {
    assert.ok(
      detectarFraseProibida(`Olá! ${frase}`),
      `Deveria detectar frase proibida: "${frase}"`
    );
  }
  assert.equal(
    detectarFraseProibida("Roberto, conferi aqui seu contrato no Santander e consigo te explicar certinho."),
    null
  );

  // Fluxo real de 7 etapas da CapitalCred
  assert.equal(FLUXO_OPERACIONAL_CAPITALCRED.length, 7);
  assert.deepEqual(
    FLUXO_OPERACIONAL_CAPITALCRED.map((e) => e.etapa),
    [
      "lista",
      "elegibilidade",
      "abordagem",
      "simulacao",
      "consultor",
      "conferencia_gerente",
      "fechamento",
    ]
  );

  // Conceitos financeiros claramente diferenciados
  assert.ok(CONCEITOS_FINANCEIROS_CAPITALCRED.valor_liberado);
  assert.ok(CONCEITOS_FINANCEIROS_CAPITALCRED.economia_reducao);
  assert.ok(CONCEITOS_FINANCEIROS_CAPITALCRED.prestacao_servico_ps);
  assert.ok(CONCEITOS_FINANCEIROS_CAPITALCRED.parcela);
  assert.ok(CONCEITOS_FINANCEIROS_CAPITALCRED.prazo.includes("prazos confirmados"));
  assert.ok(CONCEITOS_FINANCEIROS_CAPITALCRED.custo_total);

  // Regra de refinanciamento vigente em qualquer valor
  const rAlta = calcularReducaoCapitalCred(9000);
  assert.equal(rAlta.percentualCliente, 60);
  assert.equal(rAlta.percentualEmpresa, 40);

  const rBaixa = calcularReducaoCapitalCred(6000);
  assert.equal(rBaixa.percentualCliente, 60);
  assert.equal(rBaixa.percentualEmpresa, 40);
});

test("LAB VENDAS — Cenário 01: Cliente interessado em dinheiro rápido", () => {
  const texto = "Preciso de um dinheiro rápido na conta para uma emergência, quanto libera?";
  const mem = memoriaPadrao();
  const ctx = analisarContextoComercial({ texto, memoria: mem });

  assert.equal(ctx.intencaoCliente, "interesse_dinheiro_rapido");
  assert.equal(ctx.prioridadeCliente, DIMENSOES_VALOR_CLIENTE.DINHEIRO_DISPONIVEL);
  assert.equal(ctx.interesseDemonstrado, "alto");

  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.ENCAMINHAR_CONSULTOR);
  assert.equal(est.encaminharParaConsultor, true);
  assert.match(est.respostaConsultiva, /Roberto/);
  assert.match(est.respostaConsultiva, /parcela/i);
  assert.equal(detectarFraseProibida(est.respostaConsultiva), null);
});

test("LAB VENDAS — Cenário 02: Cliente interessado apenas em reduzir parcela", () => {
  const texto = "Não quero pegar troco nenhum, quero apenas reduzir a parcela que tá pesada no mês";
  const mem = memoriaPadrao();
  const ctx = analisarContextoComercial({ texto, memoria: mem });

  assert.equal(ctx.intencaoCliente, "interesse_reduzir_parcela");
  assert.equal(ctx.prioridadeCliente, DIMENSOES_VALOR_CLIENTE.VALOR_PARCELA);

  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.ENCAMINHAR_CONSULTOR);
  assert.match(est.respostaConsultiva, /reduzir o valor da parcela|aliviar o desconto/i);
  assert.equal(detectarFraseProibida(est.respostaConsultiva), null);
});

test("LAB VENDAS — Cenário 03: Cliente desconfiado de golpe", () => {
  const texto = "Isso aí não é golpe não? Como sei que vocês são uma empresa séria?";
  const mem = memoriaPadrao();
  const ctx = analisarContextoComercial({ texto, memoria: mem });

  assert.ok(ctx.objecaoPrincipal);
  assert.equal(ctx.objecaoPrincipal.tipo, TIPOS_OBJECAO.GOLPE_SEGURANCA);

  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.REMOVER_OBJECAO_LEGITIMA);
  assert.match(est.respostaConsultiva, /53\.093\.082\/0001-22/);
  assert.match(est.respostaConsultiva, /biometria facial/i);
  assert.match(est.respostaConsultiva, /nunca cobramos/i);
  assert.equal(detectarFraseProibida(est.respostaConsultiva), null);
});

test("LAB VENDAS — Cenário 04: Cliente dizendo 'não tenho interesse' (1ª vez vs recusa definitiva)", () => {
  const texto1 = "Não tenho interesse, obrigado";
  const mem = memoriaPadrao();
  const ctx1 = analisarContextoComercial({ texto: texto1, memoria: mem });

  assert.equal(ctx1.objecaoPrincipal.tipo, TIPOS_OBJECAO.NAO_TEM_INTERESSE);
  assert.equal(ctx1.pedidoEncerramento, false, "Primeira negativa leve permite esclarecimento respeitoso sem insistência");

  const est1 = escolherEstrategiaComercial(ctx1, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est1.finalidade, FINALIDADES_COMERCIAIS.REMOVER_OBJECAO_LEGITIMA);
  assert.match(est1.respostaConsultiva, /não vou insistir/i);

  // Segunda recusa: encerramento imediato
  const ctx2 = analisarContextoComercial({
    texto: "Não quero mesmo, já disse que não tenho interesse",
    memoria: mem,
  });
  assert.equal(ctx2.pedidoEncerramento, true);
  const est2 = escolherEstrategiaComercial(ctx2, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est2.finalidade, FINALIDADES_COMERCIAIS.ENCERRAR_CONTATO);
  assert.equal(est2.encerrarAtendimento, true);
});

test("LAB VENDAS — Cenário 05: Cliente dizendo 'vou pensar'", () => {
  const texto = "Vou pensar com calma e depois te falo";
  const mem = memoriaPadrao();
  const ctx = analisarContextoComercial({ texto, memoria: mem });

  assert.equal(ctx.objecaoPrincipal.tipo, TIPOS_OBJECAO.VOU_PENSAR);
  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.AGENDAR_RETORNO);
  assert.match(est.respostaConsultiva, /calma|dúvida/i);
  assert.equal(detectarFraseProibida(est.respostaConsultiva), null);
});

test("LAB VENDAS — Cenário 06: Cliente dizendo 'preciso falar com minha esposa'", () => {
  const texto = "Preciso conversar com minha esposa hoje à noite antes de decidir";
  const mem = memoriaPadrao();
  const ctx = analisarContextoComercial({ texto, memoria: mem });

  assert.equal(ctx.objecaoPrincipal.tipo, TIPOS_OBJECAO.CONVERSAR_FAMILIA);
  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.REMOVER_OBJECAO_LEGITIMA);
  assert.match(est.respostaConsultiva, /família|resumo/i);
  assert.match(est.respostaConsultiva, /prazo, parcela e valor de liberação conforme a simulação validada/);
});

test("LAB VENDAS — Cenário 07: Cliente perguntando 'Mas isso aí é empréstimo de novo?'", () => {
  const texto = "Mas isso aí é empréstimo de novo?";
  const mem = memoriaPadrao();
  const ctx = analisarContextoComercial({ texto, memoria: mem });

  assert.ok(ctx.objecaoPrincipal);
  assert.equal(ctx.objecaoPrincipal.tipo, TIPOS_OBJECAO.DUVIDA_REFINANCIAMENTO);

  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.ESCLARECER_DUVIDA);
  // A explicação preserva a diferença entre operações e depende da proposta para prazo e parcela.
  assert.match(est.respostaConsultiva, /refinanciamento do seu contrato atual/i);
  assert.match(est.respostaConsultiva, /parcela e prazo apuradas pelo consultor/i);
  assert.doesNotMatch(est.respostaConsultiva, /120 meses|mesma parcela/i);
});

test("LAB VENDAS — Cenário 08: Cliente dizendo que não quer aumentar dívida", () => {
  const texto = "Não quero aumentar dívida nem fazer conta nova";
  const mem = memoriaPadrao();
  const ctx = analisarContextoComercial({ texto, memoria: mem });

  assert.ok(ctx.objecaoPrincipal);
  assert.equal(ctx.objecaoPrincipal.tipo, TIPOS_OBJECAO.NAO_QUERO_AUMENTAR_DIVIDA);

  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.REMOVER_OBJECAO_LEGITIMA);
  assert.match(est.respostaConsultiva, /conferir a parcela mensal/i);
  assert.match(est.respostaConsultiva, /alongamento do prazo/i);
});

test("LAB VENDAS — Cenário 09: Cliente questionando os 120 meses", () => {
  const texto = "Por que volta pra 120 meses? 120 meses é muito tempo!";
  const mem = memoriaPadrao();
  const ctx = analisarContextoComercial({ texto, memoria: mem });

  assert.ok(ctx.objecaoPrincipal);
  assert.equal(ctx.objecaoPrincipal.tipo, TIPOS_OBJECAO.QUESTIONA_120_MESES);

  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.REMOVER_OBJECAO_LEGITIMA);
  assert.match(est.respostaConsultiva, /120 meses/i);
  assert.match(est.respostaConsultiva, /consultor pode verificar/i);
});

test("LAB VENDAS — Cenário 10: Cliente questionando a prestação de serviço (PS)", () => {
  const texto = "O que é essa prestação de serviço (PS)? Vocês cobram comissão?";
  const mem = memoriaPadrao();
  const ctx = analisarContextoComercial({ texto, memoria: mem });

  assert.ok(ctx.objecaoPrincipal);
  assert.equal(ctx.objecaoPrincipal.tipo, TIPOS_OBJECAO.QUESTIONA_PS);

  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.REMOVER_OBJECAO_LEGITIMA);
  assert.match(est.respostaConsultiva, /jamais pedimos pagamento adiantado|não há custo nenhum/i);
  assert.match(est.respostaConsultiva, /proposta validada/);
  assert.doesNotMatch(est.respostaConsultiva, /50%|62%|R\$ 8\.000,00/);
});

test("LAB VENDAS — Cenário 11: Cliente dizendo que está caro", () => {
  const texto = "Achei que tá caro, os juros estão altos";
  const mem = memoriaPadrao();
  const ctx = analisarContextoComercial({ texto, memoria: mem });

  assert.ok(ctx.objecaoPrincipal);
  assert.equal(ctx.objecaoPrincipal.tipo, TIPOS_OBJECAO.TA_CARO);

  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.REMOVER_OBJECAO_LEGITIMA);
  assert.match(est.respostaConsultiva, /reduzir a taxa|consultor revisar/i);
});

test("LAB VENDAS — Cenário 12: Cliente dizendo que já tem outro consultor", () => {
  const texto = "Já tenho outro consultor que faz minhas coisas do banco";
  const mem = memoriaPadrao();
  const ctx = analisarContextoComercial({ texto, memoria: mem });

  assert.ok(ctx.objecaoPrincipal);
  assert.equal(ctx.objecaoPrincipal.tipo, TIPOS_OBJECAO.JA_TEM_CONSULTOR);

  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.REMOVER_OBJECAO_LEGITIMA);
  assert.match(est.respostaConsultiva, /segunda opinião gratuita|comparar/i);
});

test("LAB VENDAS — Cenário 13: Cliente pedindo contato depois", () => {
  const texto = "Agora estou no trabalho, me chama depois por favor";
  const mem = memoriaPadrao();
  const ctx = analisarContextoComercial({ texto, memoria: mem });

  assert.ok(ctx.objecaoPrincipal);
  assert.equal(ctx.objecaoPrincipal.tipo, TIPOS_OBJECAO.ME_CHAMA_DEPOIS);

  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.AGENDAR_RETORNO);
  assert.match(est.respostaConsultiva, /não quero te atrapalhar|horário/i);
});

test("LAB VENDAS — Cenário 14: Cliente que para de responder após ver simulação (Follow-up inteligente)", () => {
  const agora = new Date("2026-08-10T15:00:00");
  const seisHorasAtras = new Date(agora.getTime() - 6 * 60 * 60 * 1000).toISOString();

  const convPosSimulacao = {
    nome: "Roberto Carlos",
    telefone: "5511999991111",
    etapa: "proposta_enviada",
    estagio: "aguardando_bot",
    atender: true,
    seguir: true,
    opt_out: false,
    followups_enviados: 0,
    ultimo_followup_em: null,
    ultima_recebida_em: seisHorasAtras,
  };

  const f1 = decidirFollowup(convPosSimulacao, agora, {
    viuSimulacao: true,
    ultimaRespostaCliente: "Ok, vou olhar a simulação",
  });

  assert.equal(f1.seguir, true);
  assert.equal(f1.tentativa, 1);
  assert.equal(f1.motivoFollowup, "retomada_pos_simulacao");
  assert.match(f1.texto, /Roberto/);
  assert.match(f1.texto, /simulação/i);

  // E se o cliente tiver pedido não contato, jamais faz follow-up
  const fBloqueado = decidirFollowup(
    { ...convPosSimulacao, opt_out: true },
    agora
  );
  assert.equal(fBloqueado.seguir, false);
});

test("LAB VENDAS — Cenário 15: Cliente pronto para fechar", () => {
  const texto = "Gostei da proposta, pode fazer! Vamos fechar";
  const mem = memoriaPadrao({
    simulacao: {
      valor: "R$ 4.560,00",
      parcela: "R$ 380,00",
      de: "consultor",
      valida: true,
      expiraEm: new Date(Date.now() + 86400000).toISOString(),
    },
    etapa_comercial: "documentos",
  });

  const ctx = analisarContextoComercial({
    texto,
    conversa: { etapa: "proposta_enviada", atender: true },
    memoria: mem,
  });

  assert.equal(ctx.intencaoCliente, "pronto_para_fechar");
  assert.equal(ctx.estagioComercial, ESTAGIOS_COMERCIAIS.FECHAMENTO_DOCUMENTOS);

  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.CONVIDAR_FECHAMENTO);
  assert.equal(est.acaoRecomendada, "PERGUNTAR_CLIENTE");
  assert.equal(est.pedido.chaves.length, 1, "Pede apenas 1 documento por vez no fechamento");
  assert.equal(/agora ou prefere/i.test(est.respostaConsultiva), false);
});

test("LAB VENDAS — Cenário 16: Cliente comparando propostas", () => {
  const texto = "Estou comparando propostas porque outro banco me ofereceu uma condição melhor";
  const mem = memoriaPadrao();
  const ctx = analisarContextoComercial({ texto, memoria: mem });

  assert.ok(ctx.objecaoPrincipal);
  assert.equal(ctx.objecaoPrincipal.tipo, TIPOS_OBJECAO.COMPARANDO_PROPOSTAS);
  assert.equal(ctx.necessidadeEncaminhamentoHumano, true);

  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.encaminharParaConsultor, true);
  assert.match(est.respostaConsultiva, /comparar|valor líquido|consultor/i);
});

test("LAB VENDAS — Cenário 17: Cliente perguntando sobre custo total", () => {
  const texto = "Qual o custo total da operação? Quanto vou pagar no final somando todas as parcelas?";
  const mem = memoriaPadrao();
  const ctx = analisarContextoComercial({ texto, memoria: mem });

  assert.ok(ctx.objecaoPrincipal);
  assert.equal(ctx.objecaoPrincipal.tipo, TIPOS_OBJECAO.CUSTO_TOTAL);
  assert.equal(ctx.necessidadeEncaminhamentoHumano, true);

  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.ENCAMINHAR_CONSULTOR);
  assert.equal(est.encaminharParaConsultor, true);
  assert.match(est.respostaConsultiva, /custo total|CET|consultor/i);
  assert.equal(/R\$\s*\d/.test(est.respostaConsultiva), false, "Nunca inventa valor de custo total");
});

test("LAB VENDAS — Cenário 18: Cliente com simulação desatualizada", () => {
  const texto = "Quero fechar aquele valor da simulação que você me falou";
  const memDesatualizada = memoriaPadrao({
    simulacao: {
      valor: "R$ 5.200,00",
      parcela: "R$ 410,00",
      de: "consultor",
      valida: true,
      expiraEm: new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString(), // expirada há 2 dias
    },
  });

  const diagSim = diagnosticarEstadoSimulacao(memDesatualizada);
  assert.equal(diagSim.status, "desatualizada");
  assert.equal(diagSim.temSimulacaoValida, false);
  assert.equal(diagSim.expirada, true);

  const ctx = analisarContextoComercial({ texto, memoria: memDesatualizada });
  assert.equal(ctx.intencaoCliente, "simulacao_desatualizada");
  assert.equal(ctx.necessidadeEncaminhamentoHumano, true);

  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: memDesatualizada });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.ENCAMINHAR_CONSULTOR);
  assert.equal(est.acaoRecomendada, "PEDIR_AO_CONSULTOR");
  assert.equal(est.encaminharParaConsultor, true);
  assert.equal(/5\.200/.test(est.respostaConsultiva), false, "Jamais repete número de simulação expirada");
  assert.match(est.respostaConsultiva, /validade|atualizar/i);
});

test("LAB VENDAS — Cenário 19: Cliente apontando erro de informação", () => {
  const texto = "Essa informação está errada, meu contrato não é esse valor que vocês falaram";
  const mem = memoriaPadrao();
  const ctx = analisarContextoComercial({ texto, memoria: mem });

  assert.ok(ctx.objecaoPrincipal);
  assert.equal(ctx.objecaoPrincipal.tipo, TIPOS_OBJECAO.APONTA_ERRO);
  assert.equal(ctx.necessidadeEncaminhamentoHumano, true);

  const est = escolherEstrategiaComercial(ctx, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(est.finalidade, FINALIDADES_COMERCIAIS.ENCAMINHAR_CONSULTOR);
  assert.equal(est.encaminharParaConsultor, true);
  assert.match(est.respostaConsultiva, /razão|conferir|revisar/i);
});

test("LAB VENDAS — Cenário 20: Cliente insatisfeito ou pedindo encerramento", () => {
  // 20A: Cliente pedindo encerramento
  const textoEncerrar = "Não quero continuar, pode encerrar por aqui obrigado";
  const mem = memoriaPadrao();
  const ctxEncerrar = analisarContextoComercial({ texto: textoEncerrar, memoria: mem });

  assert.equal(ctxEncerrar.pedidoEncerramento, true);
  const estEncerrar = escolherEstrategiaComercial(ctxEncerrar, { nomeCliente: "Roberto", memoria: mem });
  assert.equal(estEncerrar.finalidade, FINALIDADES_COMERCIAIS.ENCERRAR_CONTATO);
  assert.equal(estEncerrar.encerrarAtendimento, true);
  assert.match(estEncerrar.respostaConsultiva, /respeito|encerro/i);

  // 20B: Cliente insatisfeito com o atendimento -> escala imediatamente para humano
  const textoInsatisfeito = "Que atendimento ruim, vocês demoram demais e ninguém resolve!";
  const objIns = identificarObjecao(textoInsatisfeito);
  assert.equal(objIns.tipo, TIPOS_OBJECAO.INSATISFEITO_ATENDIMENTO);

  const decIns = decidir({ conversa: { atender: true }, objecao: objIns });
  assert.equal(decIns.acao, ACOES.PEDIR_AO_CONSULTOR);
  assert.equal(decIns.assumirManual, true);
});

test("FASE 3.2 — Apresentação de proposta com geração de valor e transparência de 120 meses", () => {
  const memValida = memoriaPadrao({
    simulacao: {
      valor: "R$ 4.560,00",
      parcela: "R$ 390,00",
      taxa: "1,40% a.m.",
      prazo: "120 meses",
      reducao_total: 7600,
      mostrar_divisao_ps: true,
      de: "consultor",
      valida: true,
    },
  });

  const textoProposta = apresentarPropostaComValor({
    nomeCliente: "Roberto Carlos",
    memoria: memValida,
    prioridadeCliente: DIMENSOES_VALOR_CLIENTE.DINHEIRO_DISPONIVEL,
  });

  assert.ok(textoProposta);
  assert.match(textoProposta, /Roberto/);
  assert.match(textoProposta, /R\$ 4\.560,00/);
  assert.match(textoProposta, /R\$ 390,00/);
  assert.match(textoProposta, /120 meses/);
  assert.match(textoProposta, /60%/);
  assert.match(textoProposta, /40%/);
});

test("FASE 7 — Métricas Comerciais: separação estrita entre fatos observados, fechamento agente vs humano e estimativas", () => {
  // 1. Sem dados reais: taxas devem ser null (nunca inventadas)
  const vazio = calcularMetricasComerciais({});
  assert.equal(vazio.possuiDadosReais, false);
  assert.equal(vazio.taxasObservadas.taxaFechamentoConfirmado, null);
  assert.equal(vazio.taxasObservadas.taxaResposta, null);

  // 2. Com dados operacionais reais
  const metricas = calcularMetricasComerciais({
    conversas: [
      {
        id: "c1",
        etapa: "fechado",
        qualificacao: "quente",
        atender: true,
        ultima_recebida_em: "2026-08-10T10:00:00Z",
      },
      {
        id: "c2",
        etapa: "fechado",
        qualificacao: "quente",
        so_voce: true,
        exclusivamente_humano: true,
        atender: true,
        ultima_recebida_em: "2026-08-10T11:00:00Z",
      },
      {
        id: "c3",
        etapa: "proposta_enviada",
        qualificacao: "morna",
        escalonamentos: 1,
        atender: true,
        ultima_recebida_em: "2026-08-10T12:00:00Z",
      },
      {
        id: "c4",
        etapa: "perdido",
        etapa_anterior: "primeiro_atendimento",
        opt_out: true,
        motivo_perda: "opt_out_lgpd",
        atender: false,
        ultima_recebida_em: "2026-08-10T13:00:00Z",
      },
    ],
    memorias: [
      {
        id_conversa: "c1",
        objetivo: "troco",
        simulacao: { valor: "R$ 4.000,00", de: "consultor" },
        objecoes_identificadas: [{ tipo: "duvida_refinanciamento" }, { tipo: "questiona_120_meses" }],
      },
      {
        id_conversa: "c3",
        objetivo: "reduzir_parcela",
        simulacao: { valor: "R$ 3.100,00", de: "lista" },
        objecoes_identificadas: [{ tipo: "duvida_refinanciamento" }],
      },
    ],
    mensagens: [
      { id_conversa: "c1", direcao: "recebida", criado_em: "2026-08-10T10:00:00Z" },
      { id_conversa: "c1", direcao: "enviada", criado_em: "2026-08-10T10:00:04Z" },
    ],
    rascunhos: [
      { id_conversa: "c1", origem: "bot", automatico: true },
      { id_conversa: "c2", origem: "consultor", automatico: false },
    ],
    pendencias: [{ id_conversa: "c3", status: "aberta" }],
    eventosObservadosLog: [
      { tipo: "validou", ok: false, codigo: "inventou_numero", detalhe: "inventou_numero: R$ 9999" },
      { tipo: "validou", ok: false, codigo: "numero_de_exemplo", detalhe: "numero_de_exemplo: 6240" },
    ],
  });

  assert.equal(metricas.possuiDadosReais, true);
  assert.equal(metricas.eventosObservados.totalConversas, 4);
  assert.equal(metricas.eventosObservados.conversasComRespostaCliente, 4);
  assert.equal(metricas.eventosObservados.conversasComSimulacao, 3);
  assert.equal(metricas.eventosObservados.conversasOptOut, 1);

  // Separação entre fechamento com participação do agente (c1) e exclusivamente humano (c2)
  assert.equal(metricas.eventosObservados.fechamentosConfirmados.total, 2);
  assert.equal(metricas.eventosObservados.fechamentosConfirmados.comParticipacaoAgente, 1);
  assert.equal(metricas.eventosObservados.fechamentosConfirmados.exclusivamenteHumanos, 1);
  assert.equal(metricas.taxasObservadas.taxaFechamentoConfirmado, 50);
  assert.equal(metricas.taxasObservadas.taxaFechamentoComAgente, 25);
  assert.equal(metricas.taxasObservadas.taxaFechamentoExclusivamenteHumano, 25);

  // Erros financeiros bloqueados
  assert.equal(metricas.eventosObservados.errosInformacaoFinanceiraBloqueados.total, 2);
  assert.equal(
    metricas.eventosObservados.errosInformacaoFinanceiraBloqueados.porCodigo.inventou_numero,
    1
  );

  // Objeções mais comuns
  assert.equal(metricas.eventosObservados.objecoesMaisComuns[0].tipo, "duvida_refinanciamento");
  assert.equal(metricas.eventosObservados.objecoesMaisComuns[0].quantidade, 2);

  // Tempo médio de resposta (4000ms = 4s)
  assert.equal(metricas.eventosObservados.tempoMedioRespostaMs, 4000);
  assert.equal(metricas.eventosObservados.tempoMedioRespostaSegundos, 4);

  // Resultados estimados separados e marcados
  assert.equal(metricas.resultadosEstimados.estimado, true);
  assert.equal(metricas.resultadosEstimados.pipelineComSimulacaoEmAberto, 1);
});
