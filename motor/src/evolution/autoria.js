/*
  ============================================================================
  CLASSIFICADOR DETERMINÍSTICO DE AUTORIA — WEBHOOK (P0-4)

  PROÍBE determinar autoria exclusivamente pela igualdade entre textos
  (ultimaMsgAntes.trim() === texto.trim()).

  Correlaciona:
    - direção (fromMe)
    - identificador da mensagem (idMensagem)
    - instância / idConexao
    - registro persistente de saída (operacoes_envio)
    - registro de memória imediata (idsMensagensEnviadasPorVez)
    - abordagens do Bot Master (bot_master_abordagens)
    - identidade das linhas internas (identidadeInterna)
  ============================================================================
*/

import { ORIGENS_MENSAGEM } from "../persistencia_envios.js";

function normalizarDestinoMatch(valor) {
  return String(valor || "")
    .replace(/@.*$/, "")
    .replace(/\D/g, "");
}

async function consultarLedgerPersistente(supabase, { userId, idMensagem, idConexao, remoteJid }) {
  if (!supabase || !idMensagem) return { ok: true, encontrado: false, registro: null };

  // 1. Tenta RPC dedicada (Migration 32)
  if (typeof supabase.rpc === "function") {
    try {
      const { data, error } = await supabase.rpc("operacoes_envio_consultar_autoria", {
        p_id_mensagem_externo: idMensagem,
        p_id_conexao: idConexao ? String(idConexao) : null,
        p_destino: remoteJid || null,
      });
      if (!error && data && typeof data === "object" && "encontrado" in data) {
        return {
          ok: true,
          encontrado: Boolean(data.encontrado),
          registro: data.encontrado ? data : null,
        };
      }
      // Se erro for apenas RPC ausente (pré-Migration 32), cai para SELECT direto
      if (error && !["PGRST202", "42883"].includes(String(error.code || ""))) {
        return { ok: false, erro: error.message || "erro_rpc_autoria" };
      }
    } catch (err) {
      return { ok: false, erro: err.message };
    }
  }

  // 2. SELECT direto em operacoes_envio
  if (typeof supabase.from === "function") {
    try {
      let q = supabase
        .from("operacoes_envio")
        .select("id, chave_operacao, tipo_origem, origem_autoria, tipo_mensagem, estado, id_conexao, id_conversa, destino, id_mensagem_externo")
        .eq("id_mensagem_externo", idMensagem);
      if (userId && typeof q.eq === "function") q = q.eq("user_id", userId);
      const { data, error } = await q;
      if (error) {
        // Tabela ainda não existe em ambiente legado
        if (["42P01", "PGRST205"].includes(String(error.code || ""))) {
          return { ok: true, encontrado: false, registro: null };
        }
        return { ok: false, erro: error.message || "erro_select_autoria" };
      }
      const lista = Array.isArray(data) ? data : data ? [data] : [];
      if (lista.length === 0) return { ok: true, encontrado: false, registro: null };

      const destAlvo = normalizarDestinoMatch(remoteJid);
      const correspondencia = lista.find((r) => {
        const conexaoOk = !idConexao || !r.id_conexao || String(r.id_conexao) === String(idConexao);
        const destOk = !destAlvo || !r.destino || normalizarDestinoMatch(r.destino) === destAlvo;
        return conexaoOk && destOk;
      });
      if (!correspondencia) return { ok: true, encontrado: false, registro: null };
      return { ok: true, encontrado: true, registro: correspondencia };
    } catch (err) {
      return { ok: false, erro: err.message };
    }
  }

  return { ok: true, encontrado: false, registro: null };
}

async function consultarBotMasterPorMensagem(supabase, { userId, idMensagem }) {
  if (!supabase || !idMensagem || typeof supabase.from !== "function") return false;
  try {
    let q = supabase
      .from("bot_master_abordagens")
      .select("id, id_mensagem_original")
      .eq("id_mensagem_original", idMensagem);
    if (userId && typeof q.eq === "function") q = q.eq("user_id", userId);
    const { data, error } = await q;
    if (error) return false;
    return Array.isArray(data) ? data.length > 0 : Boolean(data);
  } catch {
    return false;
  }
}

function origemDoRegistroLedger(registro) {
  if (registro?.origem_autoria && ORIGENS_MENSAGEM[registro.origem_autoria]) {
    return registro.origem_autoria;
  }
  const tipo = String(registro?.tipo_origem || "").toLowerCase();
  if (tipo === "allana") return ORIGENS_MENSAGEM.ALLANA;
  if (tipo === "followup") return ORIGENS_MENSAGEM.VEZ_APROVADO;
  if (tipo === "rascunho") return ORIGENS_MENSAGEM.VEZ_APROVADO;
  return ORIGENS_MENSAGEM.VEZ_AUTOMATICO;
}

/**
 * Classifica deterministicamente a autoria de um evento recebido no webhook.
 * Nunca utiliza igualdade de texto para inferir autoria.
 */
export async function classificarAutoriaWebhook({
  supabase,
  userId = null,
  fromMe = false,
  idMensagem = null,
  idConexao = null,
  remoteJid = "",
  ehNumeroInterno = false,
  idsEnviadosEmMemoria = null,
} = {}) {
  const idLimpo = idMensagem ? String(idMensagem).trim() : "";

  if (!fromMe) {
    if (!idLimpo) {
      return {
        origem: ORIGENS_MENSAGEM.EVENTO_DE_SISTEMA,
        acao: "ignorar",
        motivo: "evento_recebido_sem_id",
      };
    }
    if (ehNumeroInterno) {
      return {
        origem: ORIGENS_MENSAGEM.OUTRO_NUMERO_INTERNO,
        acao: "ignorar",
        motivo: "numero_interno_operacao",
      };
    }
    return {
      origem: ORIGENS_MENSAGEM.CLIENTE,
      acao: "processar_cliente",
      motivo: "mensagem_externa_cliente",
    };
  }

  // fromMe === true sem ID é ambíguo: fail-closed (pausa para revisão)
  if (!idLimpo) {
    return {
      origem: ORIGENS_MENSAGEM.DESCONHECIDO,
      acao: "pausar_revisao",
      motivo: "from_me_sem_id_mensagem",
    };
  }

  // 1. Confirmação direta em memória do próprio processo (ID recém-disparado antes do commit do webhook)
  if (idsEnviadosEmMemoria?.has?.(idLimpo)) {
    return {
      origem: ORIGENS_MENSAGEM.VEZ_AUTOMATICO,
      acao: "ignorar_envio_proprio",
      motivo: "id_em_memoria_vez",
    };
  }

  // 2. Correlação persistente no ledger `operacoes_envio` (sobrevive a reinício)
  const resLedger = await consultarLedgerPersistente(supabase, {
    userId,
    idMensagem: idLimpo,
    idConexao,
    remoteJid,
  });

  if (!resLedger.ok) {
    // Falha de consulta de autoria => ambíguo => pausa para revisão (fail-closed)
    return {
      origem: ORIGENS_MENSAGEM.DESCONHECIDO,
      acao: "pausar_revisao",
      motivo: `falha_consulta_autoria:${resLedger.erro}`,
    };
  }

  if (resLedger.encontrado) {
    return {
      origem: origemDoRegistroLedger(resLedger.registro),
      acao: "ignorar_envio_proprio",
      motivo: "correlacionado_operacoes_envio",
      registro: resLedger.registro,
    };
  }

  // 3. Verifica se foi disparo do Bot Master
  const ehBotMaster = await consultarBotMasterPorMensagem(supabase, { userId, idMensagem: idLimpo });
  if (ehBotMaster) {
    return {
      origem: ORIGENS_MENSAGEM.BOT_MASTER,
      acao: "ignorar_abordagem_master",
      motivo: "correlacionado_bot_master",
    };
  }

  // 4. Qualquer outro fromMe com ID válido que não partiu do sistema => Ryan humano!
  return {
    origem: ORIGENS_MENSAGEM.RYAN_HUMANO,
    acao: "assumir_humano",
    motivo: "from_me_nao_originado_pelo_sistema",
  };
}
