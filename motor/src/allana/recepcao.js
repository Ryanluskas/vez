import { identificarReq, interpretarAllana, montarPedidoAllana, normalizarRotulo } from "../../../painel/lib/operacao/allana.mjs";
import { REGRA_REFINANCIAMENTO } from "../../../painel/lib/operacao/financeiro.mjs";
import { estaEmModoPiloto, telefoneAutorizadoNoPiloto } from "../piloto.js";
import {
  ESTADOS_ENVIO,
  ORIGENS_MENSAGEM,
  reservarIntencaoEnvio,
  marcarOperacaoEnviando,
  confirmarOperacaoEnvio,
  registrarOperacaoResultadoIncerto,
  registrarFalhaDefinitivaEnvio,
} from "../persistencia_envios.js";
import { log } from "../log.js";

export function jidIdentidade(valor) {
  const texto = String(valor ?? "").trim().toLowerCase();
  const pessoa = /^(\d+)(?::\d+)?@(s\.whatsapp\.net|c\.us|lid)$/.exec(texto);
  if (pessoa) return pessoa[2] === "lid" ? `${pessoa[1]}@lid` : `${pessoa[1]}@s.whatsapp.net`;
  if (/^\+?[\d ().-]+$/.test(texto)) {
    const digitos = texto.replace(/\D/g, "");
    if (/^\d{10,15}$/.test(digitos)) return `${digitos.length <= 11 ? `55${digitos}` : digitos}@s.whatsapp.net`;
  }
  return null;
}

export function idMensagemGrupo(valor, grupo) {
  const bruto = typeof valor === "object" && valor ? valor._serialized || valor.id : valor;
  if (typeof bruto !== "string") return null;
  const serializado = /^(?:true|false)_([^_]+)_([^_]+)(?:_.*)?$/.exec(bruto.trim());
  if (serializado && serializado[1] !== grupo) return null;
  const id = serializado?.[2] ?? bruto.trim();
  return /^[\w-]{1,240}$/.test(id) ? id : null;
}

export function extrairGrupoEvolution(item, instancia) {
  const k = item.key;
  const m = item.message ?? {};
  const conteudo = m.extendedTextMessage ?? m.imageMessage ?? m.documentMessage;
  return {
    provedor: "evolution", instancia, grupo: k.remoteJid, remetentes: [k.participant, k.participantAlt, k.participantPn],
    id: k.id, citada: conteudo?.contextInfo?.stanzaId,
    texto: conteudo?.text ?? conteudo?.caption ?? m.conversation ?? "",
    propria: k.fromMe === true, imagem: Boolean(m.imageMessage),
  };
}

export function extrairGrupoWaha(payload, grupo, instancia) {
  const raw = payload._data ?? {};
  return {
    provedor: "waha", instancia, grupo, remetentes: [payload.participant, raw.key?.participant,
      raw.key?.participantAlt, raw.key?.participantPn, raw.author, payload.author],
    id: payload.id, citada: payload.replyTo?.id ?? raw.message?.extendedTextMessage?.contextInfo?.stanzaId
      ?? raw.message?.imageMessage?.contextInfo?.stanzaId ?? raw.quotedStanzaID,
    texto: payload.body || payload.caption || raw.message?.imageMessage?.caption || "",
    propria: payload.fromMe === true, imagem: Boolean(payload.hasMedia &&
      (payload.media?.mimetype?.startsWith("image/") || raw.type === "image" || raw.message?.imageMessage)),
  };
}

export function eventoTemGrupo(corpo) {
  const evento = String(corpo?.event ?? corpo?.type ?? "").toLowerCase();
  if (corpo?.session) {
    if (!["message", "message.any"].includes(evento)) return false;
    const p = corpo.payload;
    return [p?.chatId, p?.from, p?.to, p?._data?.key?.remoteJid].some((id) => String(id ?? "").endsWith("@g.us"));
  }
  if (!evento.includes("messages")) return false;
  const dados = corpo?.data ?? corpo?.payload;
  return (Array.isArray(dados) ? dados : [dados]).some((item) => String(item?.key?.remoteJid ?? "").endsWith("@g.us"));
}

export function criarRecepcaoAllana({
  supabase,
  getMaestro = () => null,
  tipoProvedor = "evolution",
  envioAutomatico = process.env.VEZ_ALLANA_ENVIO_AUTO === "1",
  userId = null,
  workerId = null,
}) {
  async function chamar(nome, params) {
    const { data, error } = await supabase.rpc(nome, params);
    if (error) throw new Error(`Falha operacional da Allana em ${nome} (${error.code ?? "indisponível"})`);
    return data;
  }

  async function receber(evento) {
    const id = idMensagemGrupo(evento.id, evento.grupo);
    const citada = idMensagemGrupo(evento.citada, evento.grupo);
    if (!id || (!evento.propria && !citada)) return "ignorado";
    const texto = String(evento.texto ?? "").trim();
    const reqs = identificarReq(texto);
    const rotulo = normalizarRotulo(texto.replace(/[*_]/g, "")).trim();
    // A Allana também sinaliza recepção/andamento no grupo.
    if (!evento.propria && !evento.imagem && /^(?:\p{Emoji_Presentation}\s*)?(?:simulacao recebida|tentando de novo)\b/u.test(rotulo)) return "progresso";
    return chamar("allana_receber", {
      p_instancia: evento.instancia, p_provedor: evento.provedor, p_grupo: evento.grupo,
      p_remetentes: [...new Set(evento.remetentes.map(jidIdentidade).filter(Boolean))],
      p_mensagem: id, p_citada: citada, p_texto: texto, p_req: reqs.length === 1 ? reqs[0] : null,
      p_propria: evento.propria, p_imagem: evento.imagem,
    });
  }

  const bloqueadosPiloto = new Set();
  const idWorker = workerId || process.env.VEZ_WORKER_ID || `allana_pid_${process.pid}`;
  let despachando = false;

  async function tentarReservarNoBanco(pedido, correlationId) {
    // 1. Caminho preferencial: RPC atômica PostgreSQL (Migration 32, FOR UPDATE SKIP LOCKED)
    if (typeof supabase.rpc === "function") {
      try {
        const { data, error } = await supabase.rpc("allana_reservar_envio", {
          p_request_id: pedido.request_id,
          p_worker_id: idWorker,
          p_correlation_id: correlationId,
          p_lease_segundos: 60,
        });
        if (!error && data && typeof data === "object" && "permitido" in data) {
          return { viaRpc: true, ...data };
        }
        // Fail-closed em qualquer erro real (só cai para ledger se RPC não existir ainda)
        if (error && !["PGRST202", "42883"].includes(String(error.code || ""))) {
          return { viaRpc: true, permitido: false, motivo: `erro_rpc_reserva:${error.code || error.message}` };
        }
      } catch (err) {
        return { viaRpc: true, permitido: false, motivo: `excecao_rpc_reserva:${err.message}` };
      }
    }

    // 2. Caminho persistente via operacoes_envio (UNIQUE user_id + chave_operacao)
    const reserva = await reservarIntencaoEnvio({
      supabase,
      userId: userId || pedido.user_id || null,
      workerId: idWorker,
      tipoOrigem: "allana",
      idOrigem: pedido.request_id,
      idConversa: pedido.conversa_id,
      idConexao: pedido.instancia_origem,
      gateway: tipoProvedor,
      destino: pedido.grupo_jid,
      texto: String(pedido.texto_pedido ?? "").replace(/\r/g, "").trim(),
      tipoMensagem: "simulacao_grupo",
      origemAutoria: ORIGENS_MENSAGEM.ALLANA,
      correlationId,
    });
    return { viaRpc: false, ...reserva };
  }

  async function atualizarEstadoDespacho(pedido, { viaRpc, workerToken, novoEstado, mensagemId = null, erroClasse = null, erroDetalhe = null, chaveOperacao = null }) {
    if (viaRpc && typeof supabase.rpc === "function") {
      try {
        await supabase.rpc("allana_atualizar_despacho", {
          p_request_id: pedido.request_id,
          p_worker_id: workerToken || idWorker,
          p_novo_estado: novoEstado,
          p_mensagem_id: mensagemId,
          p_erro_classe: erroClasse,
          p_erro_detalhe: erroDetalhe,
        });
      } catch {}
    }
    try {
      await supabase
        .from("allana_solicitacoes")
        .update({
          estado_despacho: novoEstado,
          ...(mensagemId ? { mensagem_solicitacao_id: mensagemId } : {}),
          ...(erroClasse ? { despacho_erro_classe: erroClasse } : {}),
          ...(erroDetalhe ? { despacho_erro_detalhe: erroDetalhe } : {}),
        })
        .eq("request_id", pedido.request_id);
    } catch {}

    if (chaveOperacao && !viaRpc) {
      const uid = userId || pedido.user_id || null;
      if (novoEstado === "enviando") {
        await marcarOperacaoEnviando(supabase, { chaveOperacao, userId: uid, workerId: workerToken, tipoOrigem: "allana", idOrigem: pedido.request_id }).catch(() => {});
      } else if (novoEstado === "confirmado") {
        await confirmarOperacaoEnvio(supabase, {
          chaveOperacao, userId: uid, workerId: workerToken, idMensagemExterno: mensagemId,
          tipoOrigem: "allana", idOrigem: pedido.request_id, idConversa: pedido.conversa_id,
          idConexao: pedido.instancia_origem, destino: pedido.grupo_jid, texto: pedido.texto_pedido,
        }).catch(() => {});
      } else if (novoEstado === "resultado_incerto" || novoEstado === "aguardando_revisao") {
        await registrarOperacaoResultadoIncerto(supabase, {
          chaveOperacao, userId: uid, idConversa: pedido.conversa_id, idConexao: pedido.instancia_origem,
          gateway: tipoProvedor, tipoOrigem: "allana", idOrigem: pedido.request_id,
          destino: pedido.grupo_jid, texto: pedido.texto_pedido, erro: erroDetalhe || erroClasse || "resultado_incerto",
        }).catch(() => {});
      } else if (novoEstado === "cancelado" || novoEstado === "falha_definitiva") {
        await registrarFalhaDefinitivaEnvio(supabase, {
          chaveOperacao, userId: uid, tipoOrigem: "allana", idOrigem: pedido.request_id,
          motivo: erroDetalhe || erroClasse || novoEstado,
        }).catch(() => {});
      }
    }
  }

  async function despacharPendentes() {
    if (!envioAutomatico || despachando) return;
    const maestro = getMaestro?.();
    if (!maestro?.enviarPedidoSimulacaoGrupo) return;
    despachando = true;
    try {
      const { data: pendentes, error } = await supabase
        .from("allana_solicitacoes")
        .select("request_id, user_id, cliente_id, conversa_id, instancia_origem, grupo_jid, texto_pedido, status, estado_despacho, mensagem_solicitacao_id")
        .eq("status", "aguardando_envio")
        .is("mensagem_solicitacao_id", null)
        .order("data_solicitacao", { ascending: true })
        .limit(5);
      if (error || !pendentes?.length) return;

      for (const pedido of pendentes) {
        if (pedido.estado_despacho && pedido.estado_despacho !== "aguardando_envio") {
          continue;
        }

        if (estaEmModoPiloto() && !telefoneAutorizadoNoPiloto(pedido.cliente_id)) {
          if (!bloqueadosPiloto.has(pedido.request_id)) {
            bloqueadosPiloto.add(pedido.request_id);
            log.info(`[Allana Piloto] Pedido ${pedido.request_id} mantido para envio manual (cliente fora da allowlist).`);
          }
          continue;
        }

        // Fail-closed: falha na leitura do opt_out ou conversa ausente BLOQUEIA o envio
        const { data: conv, error: erroConv } = await supabase
          .from("conversas")
          .select("id, opt_out")
          .eq("id", pedido.conversa_id)
          .maybeSingle();
        if (erroConv || !conv) {
          log.alerta(`[Allana] Pedido ${pedido.request_id} bloqueado (fail-closed: falha ao consultar opt_out/conversa).`);
          continue;
        }
        if (conv.opt_out === true) {
          log.info(`[Allana] Pedido ${pedido.request_id} cancelado: cliente em opt-out.`);
          await atualizarEstadoDespacho(pedido, {
            viaRpc: false, novoEstado: "cancelado", erroClasse: "opt_out_ativo", erroDetalhe: "Cliente em opt-out.",
          });
          continue;
        }

        // Trava estrita de 3 linhas válidas (NOME\nCPF\nCIDADE)
        const limpo = String(pedido.texto_pedido ?? "").replace(/\r/g, "").trim();
        const linhas = limpo.split("\n");
        const pedidoValido =
          linhas.length === 3 &&
          montarPedidoAllana({ nome: linhas[0], cpf: linhas[1], cidade: linhas[2] }) === limpo;
        if (!pedidoValido) {
          log.alerta(`[Allana] Pedido ${pedido.request_id} bloqueado: texto não corresponde a pedido válido de 3 linhas.`);
          await atualizarEstadoDespacho(pedido, {
            viaRpc: false, novoEstado: "falha_definitiva", erroClasse: "payload_invalido", erroDetalhe: "Pedido não possui 3 linhas válidas.",
          });
          continue;
        }

        // Reserva atômica persistente no banco ANTES de qualquer envio ao gateway
        const corrId = `allana_${String(pedido.request_id).slice(0, 8)}_${Date.now()}`;
        let reserva;
        try {
          reserva = await tentarReservarNoBanco(pedido, corrId);
        } catch (errRes) {
          log.alerta(`[Allana] Reserva persistente falhou (fail-closed) para ${pedido.request_id}: ${errRes.message}`);
          continue;
        }

        if (!reserva?.permitido) {
          continue;
        }

        const chaveOperacao = reserva.chave_operacao || reserva.chaveOperacao || `allana:${pedido.request_id}`;
        const workerToken = reserva.worker_id || reserva.workerId || idWorker;

        await atualizarEstadoDespacho(pedido, {
          viaRpc: Boolean(reserva.viaRpc), workerToken, novoEstado: "enviando", chaveOperacao,
        });

        let envio;
        try {
          envio = await maestro.enviarPedidoSimulacaoGrupo(pedido.instancia_origem, {
            grupoJid: pedido.grupo_jid,
            textoPedido: limpo,
          });
        } catch (err) {
          log.alerta(`[Allana] Falha ao enviar pedido ${pedido.request_id} (resultado_incerto persistido): ${err.message}`);
          await atualizarEstadoDespacho(pedido, {
            viaRpc: Boolean(reserva.viaRpc), workerToken, novoEstado: "resultado_incerto",
            erroClasse: "excecao_gateway", erroDetalhe: err.message, chaveOperacao,
          });
          continue;
        }

        if (!envio?.ok || !envio?.keyId) {
          const ehDefinitivo = /\b(?:400|401|403|404|422)\b|não está conectada|invalido/i.test(String(envio?.erro || ""));
          const novoEst = ehDefinitivo ? "falha_definitiva" : "resultado_incerto";
          log.alerta(`[Allana] Envio sem keyId para pedido ${pedido.request_id} (${envio?.erro || "incompleto"}) -> ${novoEst}.`);
          await atualizarEstadoDespacho(pedido, {
            viaRpc: Boolean(reserva.viaRpc), workerToken, novoEstado: novoEst,
            erroClasse: ehDefinitivo ? "falha_pre_envio" : "sem_key_id",
            erroDetalhe: envio?.erro || "Resposta incompleta do gateway", chaveOperacao,
          });
          continue;
        }

        try {
          await chamar("allana_receber", {
            p_instancia: envio.nomeInstancia,
            p_provedor: tipoProvedor,
            p_grupo: pedido.grupo_jid,
            p_remetentes: [],
            p_mensagem: envio.keyId,
            p_citada: null,
            p_texto: limpo,
            p_req: null,
            p_propria: true,
            p_imagem: false,
          });
        } catch (errRec) {
          // Mensagem já saiu do gateway com keyId, mas confirmação em allana_receber falhou:
          // mantém como enviado/resultado_incerto (NUNCA reenvia!)
          log.alerta(`[Allana] Enviado (${envio.keyId}), mas allana_receber falhou -> resultado_incerto: ${errRec.message}`);
          await atualizarEstadoDespacho(pedido, {
            viaRpc: Boolean(reserva.viaRpc), workerToken, novoEstado: "resultado_incerto",
            mensagemId: envio.keyId, erroClasse: "falha_pos_envio_receber",
            erroDetalhe: errRec.message, chaveOperacao,
          });
          continue;
        }

        await atualizarEstadoDespacho(pedido, {
          viaRpc: Boolean(reserva.viaRpc), workerToken, novoEstado: "confirmado",
          mensagemId: envio.keyId, chaveOperacao,
        });
        log.destaque(`[Allana] Pedido ${pedido.request_id} enviado ao grupo ${pedido.grupo_jid} (keyId=${envio.keyId}).`);
      }
    } finally {
      despachando = false;
    }
  }

  let executando = false;
  async function drenar() {
    if (executando) return;
    executando = true;
    try {
      for (let i = 0; i < 20; i += 1) {
        const [evento] = (await chamar("allana_reservar")) ?? [];
        if (!evento) break;
        const resultado = interpretarAllana(evento.texto);
        if (evento.tem_imagem && !resultado.recalculadas.length && !resultado.negativas.length) {
          resultado.pendencias.push("imagem_requer_transcricao_conferida");
        }
        await chamar("allana_concluir_resposta", {
          p_id: evento.id, p_reserva: evento.reserva, p_resultado: resultado, p_regra: REGRA_REFINANCIAMENTO.versao,
        });
      }
    } finally {
      executando = false;
    }
  }

  return {
    receber,
    drenar,
    despacharPendentes,
    autorizarAtendimento: (id) => chamar("allana_autorizar_atendimento", { p_conversa: id }),
    ligar() {
      const executar = () => {
        void drenar().catch((erro) => log.alerta(erro.message));
        void despacharPendentes().catch((erro) => log.alerta(erro.message));
      };
      const timer = setInterval(executar, 2500);
      timer.unref();
      executar();
      return () => clearInterval(timer);
    },
  };
}

export function criarIsolamentoWhatsApp({ supabase, userId, aliases = "" }) {
  const conhecidos = new Set(aliases.split(",").map(jidIdentidade).filter(Boolean));
  return async (...jids) => {
    const candidatos = jids.map(jidIdentidade).filter(Boolean);
    if (candidatos.some((jid) => conhecidos.has(jid))) return true;
    const { data, error } = await supabase.from("conexoes").select("telefone, ativa").eq("user_id", userId);
    if (error) throw new Error("Não foi possível verificar as identidades internas do WhatsApp");
    // Todos os números internos cadastrados (mesmo pausados/inativos) são isolados para evitar autorrespostas.
    const proprios = new Set((data ?? []).map((item) => jidIdentidade(item.telefone)).filter(Boolean));
    return candidatos.some((jid) => proprios.has(jid));
  };
}
