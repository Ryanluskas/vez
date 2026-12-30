import { identificarReq, interpretarAllana, montarPedidoAllana, normalizarRotulo } from "../../../painel/lib/operacao/allana.mjs";
import { REGRA_REFINANCIAMENTO } from "../../../painel/lib/operacao/financeiro.mjs";
import { estaEmModoPiloto, telefoneAutorizadoNoPiloto } from "../piloto.js";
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

  const despachandoOuEnviados = new Set();
  const bloqueadosPiloto = new Set();
  let despachando = false;

  async function despacharPendentes() {
    if (!envioAutomatico || despachando) return;
    const maestro = getMaestro?.();
    if (!maestro?.enviarPedidoSimulacaoGrupo) return;
    despachando = true;
    try {
      const { data: pendentes, error } = await supabase
        .from("allana_solicitacoes")
        .select("request_id, cliente_id, conversa_id, instancia_origem, grupo_jid, texto_pedido, status, mensagem_solicitacao_id")
        .eq("status", "aguardando_envio")
        .is("mensagem_solicitacao_id", null)
        .order("data_solicitacao", { ascending: true })
        .limit(5);
      if (error || !pendentes?.length) return;

      for (const pedido of pendentes) {
        if (despachandoOuEnviados.has(pedido.request_id)) continue;

        if (estaEmModoPiloto() && !telefoneAutorizadoNoPiloto(pedido.cliente_id)) {
          if (!bloqueadosPiloto.has(pedido.request_id)) {
            bloqueadosPiloto.add(pedido.request_id);
            log.info(`[Allana Piloto] Pedido ${pedido.request_id} mantido para envio manual (cliente fora da allowlist).`);
          }
          continue;
        }

        // Trava LGPD: nunca envia simulação de cliente em opt-out
        const { data: conv } = await supabase
          .from("conversas")
          .select("id, opt_out")
          .eq("id", pedido.conversa_id)
          .maybeSingle();
        if (conv?.opt_out === true) {
          log.info(`[Allana] Pedido ${pedido.request_id} ignorado: cliente em opt-out.`);
          despachandoOuEnviados.add(pedido.request_id);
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
          despachandoOuEnviados.add(pedido.request_id);
          continue;
        }

        // Reserva local antes do envio para impedir reenvio cego em falha de persistência
        despachandoOuEnviados.add(pedido.request_id);
        let envio;
        try {
          envio = await maestro.enviarPedidoSimulacaoGrupo(pedido.instancia_origem, {
            grupoJid: pedido.grupo_jid,
            textoPedido: limpo,
          });
        } catch (err) {
          log.alerta(`[Allana] Falha ao enviar pedido ${pedido.request_id} ao grupo (retido contra duplicidade): ${err.message}`);
          continue;
        }

        if (!envio?.ok || !envio?.keyId) {
          log.alerta(`[Allana] Envio sem keyId para pedido ${pedido.request_id} (${envio?.erro || "resposta incompleta"}); retido contra duplicidade.`);
          continue;
        }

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
    const proprios = new Set((data ?? []).filter((item) => item.ativa !== false).map((item) => jidIdentidade(item.telefone)).filter(Boolean));
    return candidatos.some((jid) => proprios.has(jid));
  };
}
