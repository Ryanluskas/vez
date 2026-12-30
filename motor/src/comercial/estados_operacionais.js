/*
  ============================================================================
  ESTADOS OPERACIONAIS CANONICOS DO FLUXO COMERCIAL CAPITALCRED

  Reutiliza as etapas legadas de `conversas.etapa` via mapeamento explicito,
  sem duplicar tabelas nem quebrar consultas existentes do painel e do motor.
  ============================================================================
*/

export const ESTADOS_OPERACIONAIS = Object.freeze({
  IMPORTADO: "IMPORTADO",
  AGUARDANDO_ABORDAGEM: "AGUARDANDO_ABORDAGEM",
  ABORDADO: "ABORDADO",
  AGUARDANDO_RESPOSTA: "AGUARDANDO_RESPOSTA",
  RESPONDEU: "RESPONDEU",
  IDENTIDADE_CONFIRMADA: "IDENTIDADE_CONFIRMADA",
  APRESENTACAO_REALIZADA: "APRESENTACAO_REALIZADA",
  AGUARDANDO_AUTORIZACAO: "AGUARDANDO_AUTORIZACAO",
  SIMULACAO_AUTORIZADA: "SIMULACAO_AUTORIZADA",
  SIMULACAO_SOLICITADA: "SIMULACAO_SOLICITADA",
  AGUARDANDO_ALLANA: "AGUARDANDO_ALLANA",
  SIMULACAO_RECEBIDA: "SIMULACAO_RECEBIDA",
  PROPOSTA_EM_REVISAO: "PROPOSTA_EM_REVISAO",
  PROPOSTA_APRESENTADA: "PROPOSTA_APRESENTADA",
  NEGOCIACAO: "NEGOCIACAO",
  INTERESSADO: "INTERESSADO",
  AGUARDANDO_DOCUMENTOS: "AGUARDANDO_DOCUMENTOS",
  DOCUMENTACAO_PARCIAL: "DOCUMENTACAO_PARCIAL",
  DOCUMENTACAO_RECEBIDA: "DOCUMENTACAO_RECEBIDA",
  PRONTO_PARA_CONFERENCIA: "PRONTO_PARA_CONFERENCIA",
  PRONTO_PARA_CRM: "PRONTO_PARA_CRM",
  ENCAMINHADO_CRM: "ENCAMINHADO_CRM",
  CONCLUIDO: "CONCLUIDO",
  SEM_INTERESSE: "SEM_INTERESSE",
  NUMERO_INCORRETO: "NUMERO_INCORRETO",
  NAO_CONTATAR: "NAO_CONTATAR",
  ATENDIMENTO_HUMANO: "ATENDIMENTO_HUMANO",
});

export const LISTA_ESTADOS_OPERACIONAIS = Object.values(ESTADOS_OPERACIONAIS);

export const ROTULOS_ESTADO_OPERACIONAL = Object.freeze({
  IMPORTADO: "Importado",
  AGUARDANDO_ABORDAGEM: "Aguardando abordagem",
  ABORDADO: "Abordado",
  AGUARDANDO_RESPOSTA: "Aguardando resposta",
  RESPONDEU: "Respondeu",
  IDENTIDADE_CONFIRMADA: "Identidade confirmada",
  APRESENTACAO_REALIZADA: "Apresentação realizada",
  AGUARDANDO_AUTORIZACAO: "Aguardando autorização",
  SIMULACAO_AUTORIZADA: "Simulação autorizada",
  SIMULACAO_SOLICITADA: "Simulação solicitada",
  AGUARDANDO_ALLANA: "Aguardando Allana",
  SIMULACAO_RECEBIDA: "Simulação recebida",
  PROPOSTA_EM_REVISAO: "Proposta em revisão",
  PROPOSTA_APRESENTADA: "Proposta apresentada",
  NEGOCIACAO: "Negociação",
  INTERESSADO: "Interessado",
  AGUARDANDO_DOCUMENTOS: "Aguardando documentos",
  DOCUMENTACAO_PARCIAL: "Documentação parcial",
  DOCUMENTACAO_RECEBIDA: "Documentação recebida",
  PRONTO_PARA_CONFERENCIA: "Pronto para conferência",
  PRONTO_PARA_CRM: "Pronto para CRM",
  ENCAMINHADO_CRM: "Encaminhado ao CRM",
  CONCLUIDO: "Concluído",
  SEM_INTERESSE: "Sem interesse",
  NUMERO_INCORRETO: "Número incorreto",
  NAO_CONTATAR: "Não contatar",
  ATENDIMENTO_HUMANO: "Atendimento humano",
});

export const ESTADOS_FINAIS_BLOQUEADOS = new Set([
  ESTADOS_OPERACIONAIS.NAO_CONTATAR,
  ESTADOS_OPERACIONAIS.NUMERO_INCORRETO,
]);

/**
 * Mapeia estado operacional canonico para o campo legado `conversas.etapa`.
 */
export function mapearParaEtapaLegada(estado) {
  switch (estado) {
    case ESTADOS_OPERACIONAIS.IMPORTADO:
    case ESTADOS_OPERACIONAIS.AGUARDANDO_ABORDAGEM:
    case ESTADOS_OPERACIONAIS.ABORDADO:
    case ESTADOS_OPERACIONAIS.AGUARDANDO_RESPOSTA:
      return "novo";
    case ESTADOS_OPERACIONAIS.RESPONDEU:
    case ESTADOS_OPERACIONAIS.IDENTIDADE_CONFIRMADA:
    case ESTADOS_OPERACIONAIS.APRESENTACAO_REALIZADA:
    case ESTADOS_OPERACIONAIS.AGUARDANDO_AUTORIZACAO:
    case ESTADOS_OPERACIONAIS.SIMULACAO_AUTORIZADA:
      return "conversando";
    case ESTADOS_OPERACIONAIS.SIMULACAO_SOLICITADA:
    case ESTADOS_OPERACIONAIS.AGUARDANDO_ALLANA:
    case ESTADOS_OPERACIONAIS.SIMULACAO_RECEBIDA:
    case ESTADOS_OPERACIONAIS.PROPOSTA_EM_REVISAO:
      return "em_negociacao";
    case ESTADOS_OPERACIONAIS.PROPOSTA_APRESENTADA:
    case ESTADOS_OPERACIONAIS.NEGOCIACAO:
    case ESTADOS_OPERACIONAIS.INTERESSADO:
      return "proposta_apresentada";
    case ESTADOS_OPERACIONAIS.AGUARDANDO_DOCUMENTOS:
    case ESTADOS_OPERACIONAIS.DOCUMENTACAO_PARCIAL:
    case ESTADOS_OPERACIONAIS.DOCUMENTACAO_RECEBIDA:
    case ESTADOS_OPERACIONAIS.PRONTO_PARA_CONFERENCIA:
    case ESTADOS_OPERACIONAIS.PRONTO_PARA_CRM:
      return "documentos";
    case ESTADOS_OPERACIONAIS.ENCAMINHADO_CRM:
    case ESTADOS_OPERACIONAIS.CONCLUIDO:
      return "fechado";
    case ESTADOS_OPERACIONAIS.SEM_INTERESSE:
    case ESTADOS_OPERACIONAIS.NUMERO_INCORRETO:
    case ESTADOS_OPERACIONAIS.NAO_CONTATAR:
      return "perdido";
    case ESTADOS_OPERACIONAIS.ATENDIMENTO_HUMANO:
    default:
      return "conversando";
  }
}

/**
 * Impede que uma conversa marcada como NAO_CONTATAR ou NUMERO_INCORRETO
 * volte automaticamente para o funil comercial.
 */
export function podeTransicionarEstado(estadoAtual, proximoEstado) {
  if (!ESTADOS_OPERACIONAIS[proximoEstado]) return false;
  if (estadoAtual === proximoEstado) return true;
  if (estadoAtual === ESTADOS_OPERACIONAIS.NAO_CONTATAR) {
    return false;
  }
  if (estadoAtual === ESTADOS_OPERACIONAIS.NUMERO_INCORRETO) {
    return proximoEstado === ESTADOS_OPERACIONAIS.NAO_CONTATAR || proximoEstado === ESTADOS_OPERACIONAIS.ATENDIMENTO_HUMANO;
  }
  return true;
}

/**
 * Deriva o estado operacional atual a partir dos registros reais do atendimento.
 */
export function derivarEstadoOperacional({
  optOut = false,
  numeroIncorreto = false,
  semInteresse = false,
  soVoce = false,
  statusAllana = null,
  documentosObrigatorios = 0,
  documentosRecebidos = 0,
  identidadeConfirmada = false,
  apresentacaoRealizada = false,
  autorizacaoSimulacao = false,
  abordagemEnviada = false,
  clienteRespondeu = false,
  propostaApresentada = false,
} = {}) {
  if (optOut) return ESTADOS_OPERACIONAIS.NAO_CONTATAR;
  if (numeroIncorreto) return ESTADOS_OPERACIONAIS.NUMERO_INCORRETO;
  if (semInteresse) return ESTADOS_OPERACIONAIS.SEM_INTERESSE;
  if (soVoce) return ESTADOS_OPERACIONAIS.ATENDIMENTO_HUMANO;

  const mapaAllana = {
    aguardando_envio: ESTADOS_OPERACIONAIS.SIMULACAO_SOLICITADA,
    aguardando_allana: ESTADOS_OPERACIONAIS.AGUARDANDO_ALLANA,
    validando: ESTADOS_OPERACIONAIS.SIMULACAO_RECEBIDA,
    simulacao_recebida: ESTADOS_OPERACIONAIS.SIMULACAO_RECEBIDA,
    divergencia_comercial: ESTADOS_OPERACIONAIS.PROPOSTA_EM_REVISAO,
    revisao: ESTADOS_OPERACIONAIS.PROPOSTA_EM_REVISAO,
    proposta_aprovada: ESTADOS_OPERACIONAIS.PROPOSTA_EM_REVISAO,
    proposta_apresentada: ESTADOS_OPERACIONAIS.PROPOSTA_APRESENTADA,
    aguardando_documentos: ESTADOS_OPERACIONAIS.AGUARDANDO_DOCUMENTOS,
    documentacao_incompleta: ESTADOS_OPERACIONAIS.DOCUMENTACAO_PARCIAL,
    aguardando_conferencia: ESTADOS_OPERACIONAIS.PRONTO_PARA_CONFERENCIA,
    pronto_crm: ESTADOS_OPERACIONAIS.PRONTO_PARA_CRM,
    encaminhado_crm: ESTADOS_OPERACIONAIS.ENCAMINHADO_CRM,
    finalizado: ESTADOS_OPERACIONAIS.CONCLUIDO,
    negativa: ESTADOS_OPERACIONAIS.SEM_INTERESSE,
  };
  if (statusAllana && mapaAllana[statusAllana]) {
    return mapaAllana[statusAllana];
  }

  if (documentosObrigatorios > 0 && documentosRecebidos >= documentosObrigatorios) {
    return ESTADOS_OPERACIONAIS.DOCUMENTACAO_RECEBIDA;
  }
  if (documentosRecebidos > 0) return ESTADOS_OPERACIONAIS.DOCUMENTACAO_PARCIAL;
  if (propostaApresentada) return ESTADOS_OPERACIONAIS.PROPOSTA_APRESENTADA;
  if (autorizacaoSimulacao) return ESTADOS_OPERACIONAIS.SIMULACAO_AUTORIZADA;
  if (apresentacaoRealizada) return ESTADOS_OPERACIONAIS.AGUARDANDO_AUTORIZACAO;
  if (identidadeConfirmada) return ESTADOS_OPERACIONAIS.IDENTIDADE_CONFIRMADA;
  if (clienteRespondeu) return ESTADOS_OPERACIONAIS.RESPONDEU;
  if (abordagemEnviada) return ESTADOS_OPERACIONAIS.AGUARDANDO_RESPOSTA;
  return ESTADOS_OPERACIONAIS.IMPORTADO;
}
