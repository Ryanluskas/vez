/*
  ============================================================================
  METRICAS E FILTROS REAIS DE LISTAS E CAMPANHAS

  Calcula apenas numeros derivados dos registros reais informados.
  Zero metricas inventadas, zero projecoes ficticias.
  ============================================================================
*/

const ESTADOS_IDENTIDADE = new Set([
  "IDENTIDADE_CONFIRMADA",
  "APRESENTACAO_REALIZADA",
  "AGUARDANDO_AUTORIZACAO",
  "SIMULACAO_AUTORIZADA",
  "SIMULACAO_SOLICITADA",
  "AGUARDANDO_ALLANA",
  "SIMULACAO_RECEBIDA",
  "PROPOSTA_EM_REVISAO",
  "PROPOSTA_APRESENTADA",
  "NEGOCIACAO",
  "INTERESSADO",
  "AGUARDANDO_DOCUMENTOS",
  "DOCUMENTACAO_PARCIAL",
  "DOCUMENTACAO_RECEBIDA",
  "PRONTO_PARA_CONFERENCIA",
  "PRONTO_PARA_CRM",
  "ENCAMINHADO_CRM",
  "CONCLUIDO",
]);

const ESTADOS_AUTORIZADA = new Set([
  "SIMULACAO_AUTORIZADA",
  "SIMULACAO_SOLICITADA",
  "AGUARDANDO_ALLANA",
  "SIMULACAO_RECEBIDA",
  "PROPOSTA_EM_REVISAO",
  "PROPOSTA_APRESENTADA",
  "NEGOCIACAO",
  "INTERESSADO",
  "AGUARDANDO_DOCUMENTOS",
  "DOCUMENTACAO_PARCIAL",
  "DOCUMENTACAO_RECEBIDA",
  "PRONTO_PARA_CONFERENCIA",
  "PRONTO_PARA_CRM",
  "ENCAMINHADO_CRM",
  "CONCLUIDO",
]);

const ESTADOS_SOLICITADA = new Set([
  "SIMULACAO_SOLICITADA",
  "AGUARDANDO_ALLANA",
  "SIMULACAO_RECEBIDA",
  "PROPOSTA_EM_REVISAO",
  "PROPOSTA_APRESENTADA",
  "NEGOCIACAO",
  "INTERESSADO",
  "AGUARDANDO_DOCUMENTOS",
  "DOCUMENTACAO_PARCIAL",
  "DOCUMENTACAO_RECEBIDA",
  "PRONTO_PARA_CONFERENCIA",
  "PRONTO_PARA_CRM",
  "ENCAMINHADO_CRM",
  "CONCLUIDO",
]);

const ESTADOS_SIM_RECEBIDA = new Set([
  "SIMULACAO_RECEBIDA",
  "PROPOSTA_EM_REVISAO",
  "PROPOSTA_APRESENTADA",
  "NEGOCIACAO",
  "INTERESSADO",
  "AGUARDANDO_DOCUMENTOS",
  "DOCUMENTACAO_PARCIAL",
  "DOCUMENTACAO_RECEBIDA",
  "PRONTO_PARA_CONFERENCIA",
  "PRONTO_PARA_CRM",
  "ENCAMINHADO_CRM",
  "CONCLUIDO",
]);

const ESTADOS_PROPOSTA = new Set([
  "PROPOSTA_APRESENTADA",
  "NEGOCIACAO",
  "INTERESSADO",
  "AGUARDANDO_DOCUMENTOS",
  "DOCUMENTACAO_PARCIAL",
  "DOCUMENTACAO_RECEBIDA",
  "PRONTO_PARA_CONFERENCIA",
  "PRONTO_PARA_CRM",
  "ENCAMINHADO_CRM",
  "CONCLUIDO",
]);

const ESTADOS_DOC_RECEBIDA = new Set([
  "DOCUMENTACAO_RECEBIDA",
  "PRONTO_PARA_CONFERENCIA",
  "PRONTO_PARA_CRM",
  "ENCAMINHADO_CRM",
  "CONCLUIDO",
]);

const ESTADOS_PRONTO_CRM = new Set([
  "PRONTO_PARA_CONFERENCIA",
  "PRONTO_PARA_CRM",
  "ENCAMINHADO_CRM",
  "CONCLUIDO",
]);

const ESTADOS_BLOQUEADOS = new Set([
  "SEM_INTERESSE",
  "NUMERO_INCORRETO",
  "NAO_CONTATAR",
]);

function pct(parte, todo) {
  if (!todo || todo <= 0) return 0;
  return Number(((parte / todo) * 100).toFixed(1));
}

export function filtrarListas(listas = [], filtros = {}) {
  const {
    cidade = "",
    convenio = "",
    id_conexao = "",
    situacao = "",
    periodo_inicio = "",
    periodo_fim = "",
    busca = "",
  } = filtros ?? {};

  const b = String(busca).trim().toLowerCase();
  const c = String(cidade).trim().toLowerCase();
  const cv = String(convenio).trim().toLowerCase();
  const sit = String(situacao).trim().toLowerCase();

  return listas.filter((l) => {
    if (c && String(l.cidade ?? "").toLowerCase() !== c) return false;
    if (cv && String(l.convenio ?? "").toLowerCase() !== cv) return false;
    if (id_conexao && String(l.id_conexao ?? "") !== String(id_conexao)) return false;
    if (sit) {
      const sitAtual = String(l.situacao ?? (l.ativa ? "ativa" : "pausada")).toLowerCase();
      if (sitAtual !== sit) return false;
    }
    if (periodo_inicio && l.criado_em && new Date(l.criado_em) < new Date(periodo_inicio)) {
      return false;
    }
    if (periodo_fim && l.criado_em) {
      const fim = new Date(periodo_fim);
      fim.setHours(23, 59, 59, 999);
      if (new Date(l.criado_em) > fim) return false;
    }
    if (b) {
      const alvo = [l.nome, l.arquivo, l.cidade, l.convenio, l.origem, l.responsavel]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!alvo.includes(b)) return false;
    }
    return true;
  });
}

/**
 * Calcula as 15 metricas reais consolidadas para as listas selecionadas.
 */
export function calcularMetricasListas({
  listas = [],
  abordagens = [],
  conversas = [],
} = {}) {
  const idsListas = new Set(listas.map((l) => l.id));
  const total_importados = listas.reduce((acc, l) => acc + (Number(l.linhas) || 0), 0);

  const ab = abordagens.filter((a) => !idsListas.size || !a.id_lista || idsListas.has(a.id_lista));
  const conv = conversas.filter(
    (c) => !idsListas.size || !c.id_lista_origem || idsListas.has(c.id_lista_origem)
  );

  const abordagens_enviadas = ab.filter((a) =>
    ["abordagem_enviada", "abordagem_confirmada", "cliente_respondeu", "atendimento_iniciado", "pausado_pelo_vez"].includes(
      a.status
    )
  ).length;

  const abordagens_confirmadas = ab.filter(
    (a) => a.confirmada === true || a.status === "abordagem_confirmada"
  ).length;

  const responderamAb = ab.filter(
    (a) =>
      a.respondeu === true ||
      ["cliente_respondeu", "atendimento_iniciado", "pausado_pelo_vez"].includes(a.status)
  ).length;

  const responderam = Math.max(responderamAb, conv.length);
  const nao_responderam = Math.max(0, abordagens_enviadas - responderam);
  const aguardando_abordagem = Math.max(0, total_importados - abordagens_enviadas);

  const identidades_confirmadas = conv.filter((c) => ESTADOS_IDENTIDADE.has(c.estado_operacional)).length;
  const simulacoes_autorizadas = conv.filter((c) => ESTADOS_AUTORIZADA.has(c.estado_operacional)).length;
  const simulacoes_solicitadas = conv.filter((c) => ESTADOS_SOLICITADA.has(c.estado_operacional)).length;
  const aguardando_allana = conv.filter((c) => c.estado_operacional === "AGUARDANDO_ALLANA").length;
  const simulacoes_recebidas = conv.filter((c) => ESTADOS_SIM_RECEBIDA.has(c.estado_operacional)).length;
  const propostas_apresentadas = conv.filter((c) => ESTADOS_PROPOSTA.has(c.estado_operacional)).length;
  const documentacao_recebida = conv.filter((c) => ESTADOS_DOC_RECEBIDA.has(c.estado_operacional)).length;
  const prontos_para_crm = conv.filter((c) => ESTADOS_PRONTO_CRM.has(c.estado_operacional)).length;
  const sem_interesse_ou_bloqueados = conv.filter(
    (c) => c.opt_out === true || ESTADOS_BLOQUEADOS.has(c.estado_operacional)
  ).length;

  return {
    total_importados,
    aguardando_abordagem,
    abordagens_enviadas,
    abordagens_confirmadas,
    nao_responderam,
    responderam,
    identidades_confirmadas,
    simulacoes_autorizadas,
    simulacoes_solicitadas,
    aguardando_allana,
    simulacoes_recebidas,
    propostas_apresentadas,
    documentacao_recebida,
    prontos_para_crm,
    sem_interesse_ou_bloqueados,
    taxa_resposta_pct: pct(responderam, abordagens_enviadas),
    taxa_autorizacao_pct: pct(simulacoes_autorizadas, responderam),
    taxa_pronto_crm_pct: pct(prontos_para_crm, simulacoes_solicitadas),
  };
}
