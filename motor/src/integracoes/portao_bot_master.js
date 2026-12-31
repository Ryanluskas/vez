/*
  ============================================================================
  PORTÃO BOT MASTER & LISTAS — CONEXÃO EM PRODUÇÃO (P0-6)

  Regra comercial definitiva (independe de VEZ_ALLANA_ATIVA):
    1. O Bot Master realiza a abordagem inicial.
    2. O Vez somente assume contatos autorizados que responderam à abordagem
       correspondente.
    3. Quem não respondeu permanece cadastrado, NÃO recebe follow-up automático,
       NÃO recebe áudio, NÃO recebe nova abordagem e NÃO gera simulação.
    4. Resposta antiga de outra campanha NÃO autoriza acompanhamento da
       campanha atual.
    5. Importação ≠ envio. Envio ≠ resposta.
  ============================================================================
*/

import fs from "node:fs";
import path from "node:path";
import {
  normalizarTelefoneCompleto,
  telefonesEquivalentesEstrito,
} from "../../../painel/lib/listas/importador.mjs";
import { reconhecerClienteEntrada } from "../comercial/reconhecimento_cliente.js";
import { ehAbordagem, ehQuebraGeloIdentidade } from "../abordagem.js";
import { STATUS_ABORDAGEM_MASTER, normalizarEventoAbordagem } from "./bot_master_sync.js";

const ABORDAGEM_IDENTIDADE_ESTRITA_RX =
  /(?:^|[\s,!.?;:])(?:estou\s+falando\s+com|falo\s+com|[eé]\s+voc[eê]\s+mesm[oa]|voce\s+mesm[oa]|[eé]\s+(?:a|o)\s+[a-zà-ÿ]{2,}\s+mesm[oa]|seria\s+(?:a|o)\s+[a-zà-ÿ]{2,})(?:$|[\s,!.?;:])/i;

function ehAbordagemCampanhaValida(textoMsg) {
  const t = String(textoMsg ?? "").trim();
  if (!t) return false;
  if (ehAbordagem(t)) return true;
  // Evita falso positivo do fallback curto ("oi" + "?") em ehQuebraGeloIdentidade
  return ehQuebraGeloIdentidade(t) && ABORDAGEM_IDENTIDADE_ESTRITA_RX.test(t);
}

const ARQUIVO_BOT_MASTER_PADRAO = path.resolve(process.cwd(), "sessao", "bot_master_abordagens.json");

function lerAbordagensArquivoLocal(caminho = process.env.VEZ_BOT_MASTER_ARQUIVO || ARQUIVO_BOT_MASTER_PADRAO) {
  try {
    if (!fs.existsSync(caminho)) return [];
    const bruto = JSON.parse(fs.readFileSync(caminho, "utf8"));
    const itens = Array.isArray(bruto) ? bruto : Array.isArray(bruto?.abordagens) ? bruto.abordagens : [];
    const saida = [];
    for (const item of itens) {
      const r = normalizarEventoAbordagem(item);
      if (r.ok) saida.push(r.registro);
    }
    return saida;
  } catch {
    return [];
  }
}

const STATUS_EFETIVAMENTE_ENVIADOS = new Set([
  STATUS_ABORDAGEM_MASTER.ABORDAGEM_ENVIADA,
  STATUS_ABORDAGEM_MASTER.ABORDAGEM_CONFIRMADA,
  STATUS_ABORDAGEM_MASTER.CLIENTE_RESPONDEU,
  STATUS_ABORDAGEM_MASTER.ATENDIMENTO_INICIADO,
  STATUS_ABORDAGEM_MASTER.PAUSADO_PELO_VEZ,
]);

function msOuZero(valor) {
  if (!valor) return 0;
  const t = new Date(valor).getTime();
  return Number.isFinite(t) ? t : 0;
}

export function criarPortaoBotMaster({
  supabase = null,
  userId = null,
  carregarArquivoLocal = lerAbordagensArquivoLocal,
  exigirListaOuAbordagem = process.env.VEZ_EXIGIR_LISTA_BOT_MASTER === "1",
} = {}) {
  async function carregarAbordagens(telefone) {
    const todas = [];
    for (const local of carregarArquivoLocal() ?? []) {
      if (telefonesEquivalentesEstrito(local.telefone, telefone)) {
        todas.push(local);
      }
    }

    if (supabase && typeof supabase.from === "function") {
      try {
        let q = supabase.from("bot_master_abordagens").select("*");
        if (userId && typeof q.eq === "function") q = q.eq("user_id", userId);
        const { data, error } = await q;
        if (!error && Array.isArray(data)) {
          for (const row of data) {
            if (telefonesEquivalentesEstrito(row.telefone, telefone)) {
              todas.push(row);
            }
          }
        }
      } catch {}
    }

    // Mais recente primeiro
    return todas.sort((a, b) => {
      const ta = Math.max(msOuZero(a.enviada_em), msOuZero(a.atualizado_em), msOuZero(a.criado_em));
      const tb = Math.max(msOuZero(b.enviada_em), msOuZero(b.atualizado_em), msOuZero(b.criado_em));
      return tb - ta;
    });
  }

  async function carregarClientesLista(telefone) {
    if (!supabase || typeof supabase.from !== "function") return [];
    const consultar = async (tabela) => {
      let q = supabase.from(tabela).select("*");
      if (userId && typeof q.eq === "function") q = q.eq("user_id", userId);
      return await q;
    };
    try {
      let { data, error } = await consultar("lista_clientes");
      if (error) {
        ({ data, error } = await consultar("clientes_lista"));
      }
      if (error || !Array.isArray(data)) return [];
      return data.filter((item) => telefonesEquivalentesEstrito(item.telefone, telefone));
    } catch {
      return [];
    }
  }

  /**
   * Avalia uma mensagem de entrada do cliente com as 10 verificações do protocolo.
   */
  async function avaliarEntradaCliente({
    telefone,
    idChat = "",
    fromMe = false,
    ehGrupo = false,
    conversa = null,
    optOutsGlobais = new Set(),
    numerosProprios = new Set(),
    ultimaMensagemEnviada = null,
  } = {}) {
    const telInfo = normalizarTelefoneCompleto(telefone || idChat);
    if (!telInfo.valido) {
      // Em laboratório / testes sintéticos sem lista obrigatória, preserva conversas existentes DDD 00.
      if (!exigirListaOuAbordagem && conversa?.id) {
        return { autorizado: true, motivo: "conversa_sintetica_sem_restricao_lista", reconhecimento: null, abordagemAtual: null };
      }
      return { autorizado: false, motivo: `telefone_invalido:${telInfo.motivo}`, reconhecimento: null };
    }

    const [abordagens, listasClientes] = await Promise.all([
      carregarAbordagens(telInfo.telefone),
      carregarClientesLista(telInfo.telefone),
    ]);

    const conversasAnteriores = conversa ? [conversa] : [];
    const rec = reconhecerClienteEntrada({
      mensagem: { telefone: telInfo.telefone, idChat, fromMe, ehGrupo, ultimaMensagemEnviada },
      listasClientes,
      abordagensMaster: abordagens,
      conversasAnteriores,
      optOutsGlobais,
      numerosProprios,
    });

    // Quando não há integração de listas/abordagens ativa (ex: modo testes unitários),
    // só bloqueia se exigido explicitamente ou se houver lista/abordagem cadastrada.
    const temAlgumaBase = listasClientes.length > 0 || abordagens.length > 0;
    if (!rec.autorizadoParaVez) {
      if (rec.motivo === "contato_fora_de_lista" && !exigirListaOuAbordagem && !temAlgumaBase && conversa?.id) {
        return { autorizado: true, motivo: "conversa_sem_restricao_lista", reconhecimento: rec, abordagemAtual: null };
      }
      return { autorizado: false, motivo: rec.motivo, reconhecimento: rec, abordagemAtual: rec.abordagem };
    }

    const abordagemAtual = abordagens.find((a) => STATUS_EFETIVAMENTE_ENVIADOS.has(a.status) || Boolean(a.enviada_em)) ?? null;
    return {
      autorizado: true,
      motivo: rec.motivo,
      reconhecimento: rec,
      abordagemAtual,
      apenasImportado: abordagens.length > 0 && !abordagemAtual,
    };
  }

  /**
   * Avalia se o contato está elegível para ação proativa (follow-up, áudio, nova abordagem, simulação).
   * Exige resposta POSTERIOR à abordagem da campanha mais recente.
   */
  async function avaliarElegibilidadeProativa({ telefone, conversa = null } = {}) {
    if (conversa?.opt_out === true) {
      return { permitido: false, motivo: "opt_out_ativo" };
    }
    if (conversa?.so_voce === true) {
      return { permitido: false, motivo: "atendimento_humano_ativo" };
    }

    const telInfo = normalizarTelefoneCompleto(telefone || conversa?.telefone || "");
    if (!telInfo.valido) {
      return { permitido: false, motivo: "telefone_invalido" };
    }

    const abordagens = await carregarAbordagens(telInfo.telefone);
    const ultimaRecebidaMs = msOuZero(conversa?.ultima_recebida_em);

    if (abordagens.length > 0) {
      const maisRecente = abordagens[0];
      const foiEnviada =
        STATUS_EFETIVAMENTE_ENVIADOS.has(maisRecente.status) || Boolean(maisRecente.enviada_em);

      if (!foiEnviada) {
        return { permitido: false, motivo: "contato_apenas_importado_sem_envio", abordagem: maisRecente };
      }

      const enviadaMs = msOuZero(maisRecente.enviada_em);
      const respondeuEstaAbordagem =
        Boolean(maisRecente.respondeu && (!maisRecente.respondida_em || msOuZero(maisRecente.respondida_em) >= enviadaMs)) ||
        (ultimaRecebidaMs > 0 && enviadaMs > 0 && ultimaRecebidaMs >= enviadaMs);

      if (!respondeuEstaAbordagem) {
        const teveRespostaAntiga =
          ultimaRecebidaMs > 0 && enviadaMs > 0 && ultimaRecebidaMs < enviadaMs;
        return {
          permitido: false,
          motivo: teveRespostaAntiga
            ? "resposta_antiga_outra_campanha"
            : "sem_resposta_abordagem_atual",
          abordagem: maisRecente,
        };
      }

      return { permitido: true, motivo: "respondeu_abordagem_atual", abordagem: maisRecente };
    }

    // Sem registro de Bot Master: exige ao menos uma resposta recebida do cliente
    if (ultimaRecebidaMs === 0) {
      return { permitido: false, motivo: "sem_resposta_do_cliente", abordagem: null };
    }
    return { permitido: true, motivo: "conversa_com_resposta", abordagem: null };
  }

  /**
   * Marca handoff no Bot Master quando o Vez assume uma conversa após resposta válida.
   */
  async function registrarHandoffVez({ telefone, idConversa = null, idLista = null } = {}) {
    const telInfo = normalizarTelefoneCompleto(telefone);
    if (!telInfo.valido) return { ok: false, motivo: "telefone_invalido" };
    if (!supabase || typeof supabase.from !== "function") return { ok: true, local: true };

    const agora = new Date().toISOString();
    try {
      let q = supabase
        .from("bot_master_abordagens")
        .update({
          status: STATUS_ABORDAGEM_MASTER.PAUSADO_PELO_VEZ,
          respondeu: true,
          pausar_bot_master: true,
          respondida_em: agora,
          assumido_vez_em: agora,
          id_conversa: idConversa,
          atualizado_em: agora,
        })
        .eq("telefone", telInfo.telefone);
      if (userId && typeof q.eq === "function") q = q.eq("user_id", userId);
      if (idLista && typeof q.eq === "function") q = q.eq("id_lista", idLista);
      await q;
      return { ok: true };
    } catch (err) {
      return { ok: false, motivo: err.message };
    }
  }

  /**
   * Missão 04.5 — Modo definitivo SEM API externa do Bot Master:
   * Identifica elegibilidade unicamente por:
   *   1. Telefone presente na lista importada no VEZ (`clientesLista`).
   *   2. Mensagem inicial `fromMe` compatível com abordagem do Bot Master
   *      observada no próprio histórico do WhatsApp.
   *   3. Resposta posterior do destinatário (nunca mensagens `fromMe` do Bot Master).
   *   4. Reimportação de nova lista NUNCA reinicia conversa já em andamento.
   */
  function avaliarPorListaEHistoricoWhatsapp({
    telefone,
    listasClientes = [],
    historicoWhatsapp = [],
    conversa = null,
    fromMe = false,
    ehGrupo = false,
  } = {}) {
    if (ehGrupo) return { autorizado: false, motivo: "grupo_ignorado" };
    if (fromMe) return { autorizado: false, motivo: "mensagem_propria_bot_master_ignorada" };
    if (conversa?.opt_out === true) return { autorizado: false, motivo: "opt_out_ativo" };

    const telInfo = normalizarTelefoneCompleto(telefone);
    if (!telInfo.valido) return { autorizado: false, motivo: `telefone_invalido:${telInfo.motivo}` };

    const naLista = (Array.isArray(listasClientes) ? listasClientes : []).find((c) =>
      telefonesEquivalentesEstrito(c.telefone, telInfo.telefone)
    );
    if (!naLista) {
      return { autorizado: false, motivo: "contato_pessoal_ou_fora_das_listas" };
    }

    // Nunca reinicia atendimento existente ao reimportar lista!
    if (conversa?.id && conversa?.etapa && conversa.etapa !== "novo") {
      return {
        autorizado: true,
        motivo: "atendimento_existente_preservado_sem_reiniciar",
        idLista: naLista.id_lista || naLista.lista || null,
        idConexaoResponsavel: conversa.id_conexao || naLista.id_conexao || null,
        reiniciarConversa: false,
      };
    }

    const hist = Array.isArray(historicoWhatsapp) ? historicoWhatsapp : [];
    const campanhaInicioMs = msOuZero(
      naLista.campanha_iniciada_em || naLista.criada_em || naLista.enviada_em
    );
    const abordagensFromMe = hist.filter((m) => {
      if (!m || m.fromMe !== true) return false;
      const textoMsg = String(m.texto ?? m.text ?? m.body ?? m.conteudo ?? "").trim();
      if (!ehAbordagemCampanhaValida(textoMsg)) return false;
      if (campanhaInicioMs > 0) {
        const tsMsg = msOuZero(m.em || m.timestamp || m.criado_em);
        if (tsMsg === 0 || tsMsg < campanhaInicioMs) return false;
      }
      return true;
    });
    const respostasCliente = hist.filter((m) => m && m.fromMe === false);

    if (!abordagensFromMe.length) {
      return {
        autorizado: false,
        motivo: "nenhuma_abordagem_valida_da_campanha_atual",
        idLista: naLista.id_lista || naLista.lista || null,
      };
    }

    const ultimaAbordagemMs = Math.max(...abordagensFromMe.map((m) => msOuZero(m.em || m.timestamp || m.criado_em)));
    const respondeuAposAbordagem = respostasCliente.some(
      (m) => msOuZero(m.em || m.timestamp || m.criado_em) >= ultimaAbordagemMs
    );

    if (!respondeuAposAbordagem) {
      return {
        autorizado: false,
        motivo: "sem_resposta_posterior_a_abordagem",
        idLista: naLista.id_lista || naLista.lista || null,
      };
    }

    return {
      autorizado: true,
      motivo: "lista_confirmada_com_abordagem_e_resposta_whatsapp",
      idLista: naLista.id_lista || naLista.lista || null,
      idConexaoResponsavel: naLista.id_conexao || conversa?.id_conexao || null,
      reiniciarConversa: false,
    };
  }

  return {
    avaliarEntradaCliente,
    avaliarElegibilidadeProativa,
    avaliarPorListaEHistoricoWhatsapp,
    registrarHandoffVez,
    carregarAbordagens,
  };
}
