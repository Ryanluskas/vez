/*
  ============================================================================
  CENTRAL DE NOTIFICAÇÕES (13 TIPOS, DEDUP, PRIVACIDADE ESTRITA)

  Nunca exibe CPF, número de conta, agência, chave PIX ou nome de arquivo
  documental em notificações externas ou tela bloqueada.
  ============================================================================
*/

import path from "node:path";
import { obterDiretorioEstado, lerJsonSeguro, gravarJsonAtomico } from "./recuperacao_sistema.js";

export const TIPOS_NOTIFICACAO = Object.freeze({
  HUMANO_SOLICITADO: "humano_solicitado",
  INTERESSE_CONFIRMADO: "interesse_confirmado",
  NOVA_SIMULACAO: "nova_simulacao",
  SIMULACAO_ERRO: "simulacao_erro",
  DIVERGENCIA_FINANCEIRA: "divergencia_financeira",
  DOCUMENTACAO_COMPLETA: "documentacao_completa",
  PROPOSTA_PRONTA_CRM: "proposta_pronta_crm",
  INSTANCIA_DESCONECTADA: "instancia_desconectada",
  IA_INDISPONIVEL: "ia_indisponivel",
  ERRO_PROCESSAMENTO: "erro_processamento",
  RESUMO_MANHA: "resumo_manha",
  RESUMO_DIA: "resumo_dia",
  META_ATINGIDA: "meta_atingida",
});

function arquivoNotificacoes(dir) {
  return path.join(obterDiretorioEstado(dir), "notificacoes.json");
}

/**
 * Remove qualquer dado pessoal/financeiro sensível antes de expor notificação
 * em push externo, banner ou tela bloqueada.
 */
export function sanitizarParaNotificacaoExterna(texto) {
  return String(texto ?? "")
    // CPF formatado ou 11 dígitos contínuos
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[CPF ocultado]")
    // E-mail
    .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, "[e-mail ocultado]")
    // Agência / Conta / PIX numérico
    .replace(/\b(?:ag[eê]ncia|ag\.?|conta|c\/c|pix)\s*[:#-]?\s*[0-9xX.\-/]{3,}/gi, "[dado bancário ocultado]")
    // Arquivos PDF/JPG/PNG que possam conter nome do cliente
    .replace(/[\wÀ-ÿ\-.\s]+\.(?:pdf|jpe?g|png|webp)\b/gi, "[documento ocultado]");
}

export function lerNotificacoes(dir = null) {
  const lista = lerJsonSeguro(arquivoNotificacoes(dir), []);
  return Array.isArray(lista) ? lista : [];
}

export function registrarNotificacao(
  {
    tipo,
    titulo,
    mensagem,
    prioridade = "P2",
    link = "/oportunidades",
    chaveDedup = null,
    registroId = null,
  },
  dir = null
) {
  const lista = lerNotificacoes(dir);
  const dedup = chaveDedup || `${tipo}:${registroId || titulo}`;

  // Evita notificações duplicadas abertas
  const existente = lista.find((n) => n.chaveDedup === dedup && !n.resolvida);
  if (existente) return { duplicada: true, notificacao: existente };

  const nova = {
    id: `not_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tipo,
    prioridade,
    titulo: sanitizarParaNotificacaoExterna(titulo).slice(0, 120),
    mensagem: sanitizarParaNotificacaoExterna(mensagem).slice(0, 280),
    link,
    registroId,
    chaveDedup: dedup,
    criadaEm: new Date().toISOString(),
    adiadaAte: null,
    resolvida: false,
    resolvidaEm: null,
  };

  gravarJsonAtomico(arquivoNotificacoes(dir), [nova, ...lista].slice(0, 300));
  return { duplicada: false, notificacao: nova };
}

export function atualizarNotificacao({ id, acao, adiarMinutos = 60 }, dir = null) {
  const lista = lerNotificacoes(dir);
  const alvo = lista.find((n) => n.id === id);
  if (!alvo) return null;

  if (acao === "resolver") {
    alvo.resolvida = true;
    alvo.resolvidaEm = new Date().toISOString();
  } else if (acao === "adiar") {
    alvo.adiadaAte = new Date(Date.now() + adiarMinutos * 60000).toISOString();
  }
  gravarJsonAtomico(arquivoNotificacoes(dir), lista);
  return alvo;
}
