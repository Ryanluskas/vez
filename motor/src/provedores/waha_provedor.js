import { ProvedorWhatsAppBase, ESTADOS_PROVEDOR, EVENTOS_PROVEDOR } from "./provedor_base.js";
import { criarMemoriaDeEventos } from "../travas.js";
import { log } from "../log.js";
import { exigirBarreiraPreSocket } from "../despacho_pre_socket.js";

/*
  ============================================================================
  PROVEDOR WAHA (WhatsApp HTTP API — https://waha.devlike.pro)
  
  Adaptador independente para homologação e operação do WAHA com engine NOWEB.
  Implementa o contrato unificado ProvedorWhatsAppBase com:
  - Gerenciamento de sessões REST
  - Envio e presença de digitação
  - Consulta de histórico de chat para reconciliação de envios incertos
  - Normalização de webhooks (message, message.any, message.ack, session.status)
  - Filtro estrito de deduplicação idempotente
  - Separação de contatos (@c.us) e grupos (@g.us)
  ============================================================================
*/

export class WahaProvedor extends ProvedorWhatsAppBase {
  constructor(config = {}) {
    super("WAHA");
    this.serverUrl = (config.serverUrl || process.env.WAHA_SERVER_URL || "http://localhost:3000").replace(/\/+$/, "");
    this.apiKey = config.apiKey || process.env.WAHA_API_KEY || "";
    this.session = config.session || process.env.WAHA_SESSION || "default";
    this.webhookUrl = config.webhookUrl || process.env.WAHA_WEBHOOK_URL || "";
    this.memoriaEventos = criarMemoriaDeEventos(1000);
  }

  _headers() {
    const h = { "Content-Type": "application/json" };
    if (this.apiKey) {
      h["X-Api-Key"] = this.apiKey;
    }
    return h;
  }

  _formatarChatId(telefoneOuJid) {
    const limpo = String(telefoneOuJid ?? "").trim();
    if (!limpo) return "";
    if (limpo.endsWith("@c.us") || limpo.endsWith("@g.us") || limpo.endsWith("@lid")) {
      return limpo;
    }
    // Se for formato de grupo (ex: 120363... ou contiver hífen)
    if (limpo.startsWith("120363") || limpo.includes("-")) {
      const idGrupo = limpo.replace(/@.*$/, "").trim();
      return idGrupo ? `${idGrupo}@g.us` : "";
    }
    // Telefone individual
    const apenasDigitos = limpo.replace(/@.*$/, "").replace(/\D/g, "");
    if (!apenasDigitos) return "";
    return `${apenasDigitos}@c.us`;
  }

  _extrairIdMensagem(rawId) {
    if (!rawId) return "";
    if (typeof rawId === "string") return rawId.trim();
    if (typeof rawId === "object") {
      return String(rawId._serialized || rawId.id || "").trim();
    }
    return String(rawId).trim();
  }

  async estaOnline() {
    try {
      const res = await fetch(`${this.serverUrl}/api/sessions/`, {
        headers: this._headers(),
        signal: AbortSignal.timeout(5000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async iniciar() {
    this._definirEstado(ESTADOS_PROVEDOR.INICIANDO, `Verificando sessão "${this.session}" no WAHA`);
    try {
      // 1. Consulta se a sessão existe
      const res = await fetch(`${this.serverUrl}/api/sessions/${encodeURIComponent(this.session)}`, {
        headers: this._headers(),
        signal: AbortSignal.timeout(6000),
      });

      if (res.status === 404) {
        // Cria a sessão com engine NOWEB por padrão
        log.info(`[WAHA] Criando sessão "${this.session}"...`);
        const configSessao = {
          engine: process.env.WHATSAPP_DEFAULT_ENGINE || "NOWEB",
        };
        if (this.webhookUrl) {
          configSessao.webhooks = [
            {
              url: this.webhookUrl,
              events: ["message", "message.any", "session.status", "message.ack"],
            },
          ];
        }

        const resCriar = await fetch(`${this.serverUrl}/api/sessions/`, {
          method: "POST",
          headers: this._headers(),
          body: JSON.stringify({
            name: this.session,
            start: true,
            config: configSessao,
          }),
          signal: AbortSignal.timeout(10_000),
        });

        if (!resCriar.ok) {
          const txt = await resCriar.text().catch(() => "");
          throw new Error(`Falha ao criar sessão WAHA: HTTP ${resCriar.status} - ${txt}`);
        }
        this._definirEstado(ESTADOS_PROVEDOR.AGUARDANDO_QR, `Sessão "${this.session}" iniciada, aguardando QR Code`);
        return;
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ao consultar sessão`);
      }

      const dados = await res.json();
      const status = dados?.status;
      this._atualizarStatusWaha(status);
    } catch (err) {
      this._definirEstado(ESTADOS_PROVEDOR.ERRO, `Falha de conexão com WAHA: ${err.message}`);
      log.alerta(`[WAHA] Erro ao iniciar provedor: ${err.message}`);
    }
  }

  async parar() {
    try {
      await fetch(`${this.serverUrl}/api/sessions/${encodeURIComponent(this.session)}/stop`, {
        method: "POST",
        headers: this._headers(),
        signal: AbortSignal.timeout(5000),
      });
    } catch {}
    this._definirEstado(ESTADOS_PROVEDOR.DESLIGADO, `Sessão "${this.session}" parada`);
  }

  async obterQrCode() {
    try {
      const res = await fetch(`${this.serverUrl}/api/${encodeURIComponent(this.session)}/auth/qr?format=raw`, {
        headers: this._headers(),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return null;
      const raw = await res.text();
      return raw.trim() || null;
    } catch {
      return null;
    }
  }

  async enviarTexto(telefoneOuJid, texto, opcoes = {}) {
    const chatId = this._formatarChatId(telefoneOuJid);
    if (!chatId || !texto) {
      return { ok: false, erro: "Destinatário ou texto ausente." };
    }

    // Barreira Pré-Socket (Ponto de Linearização Física): Fail-closed obrigatório
    try {
      await exigirBarreiraPreSocket({ destino: chatId, texto, operacaoEnvio: opcoes.operacaoEnvio });
    } catch (erroBarreira) {
      return { ok: false, erro: erroBarreira.message };
    }

    try {
      const corpo = {
        session: this.session,
        chatId,
        text: texto,
      };

      const res = await fetch(`${this.serverUrl}/api/sendText`, {
        method: "POST",
        headers: this._headers(),
        body: JSON.stringify(corpo),
        signal: AbortSignal.timeout(opcoes.timeoutMs || 10_000),
      });

      if (!res.ok) {
        const erroTxt = await res.text().catch(() => "");
        const statusAmbiguoPosPost = [408, 502, 503, 504, 524].includes(res.status);
        log.erro(`[WAHA] Falha no envio para ${chatId}: HTTP ${res.status} ${erroTxt}`);
        return {
          ok: false,
          statusHttp: res.status,
          resultadoIncerto: statusAmbiguoPosPost,
          erro: `${statusAmbiguoPosPost ? "[RESULTADO_INCERTO] " : ""}HTTP ${res.status}: ${erroTxt.slice(0, 200)}`,
        };
      }

      let dados;
      try {
        dados = await res.json();
      } catch (errJson) {
        log.erro(`[WAHA] Resposta 200 malformada para ${chatId}: ${errJson.message}`);
        return {
          ok: false,
          statusHttp: res.status,
          resultadoIncerto: true,
          erro: `[RESULTADO_INCERTO] WAHA retornou HTTP ${res.status} com JSON inválido após POST /api/sendText`,
        };
      }

      const idMensagem =
        this._extrairIdMensagem(dados?.id) ||
        this._extrairIdMensagem(dados?._data?.id) ||
        this._extrairIdMensagem(dados?.key?.id) ||
        null;

      if (!idMensagem) {
        log.alerta(`[WAHA] Envio para ${chatId} retornou HTTP ${res.status} sem idMensagem; retido para reconciliação.`);
        return {
          ok: false,
          statusHttp: res.status,
          resultadoIncerto: true,
          erro: "[RESULTADO_INCERTO] WAHA respondeu 200 OK sem idMensagem externo; entrega aguarda reconciliação.",
        };
      }

      return {
        ok: true,
        idMensagem,
      };
    } catch (err) {
      const msgLower = String(err.message || "").toLowerCase();
      const codeUpper = String(err.code || err.cause?.code || "").toUpperCase();
      const ehTimeout =
        err.name === "TimeoutError" ||
        err.name === "AbortError" ||
        codeUpper === "ETIMEDOUT" ||
        codeUpper === "ECONNRESET" ||
        codeUpper === "ECONNABORTED" ||
        codeUpper === "EPIPE" ||
        codeUpper === "UND_ERR_SOCKET" ||
        msgLower.includes("timeout") ||
        msgLower.includes("timed out") ||
        msgLower.includes("aborted") ||
        msgLower.includes("socket hang up") ||
        msgLower.includes("econnreset");

      log.erro(`[WAHA] Exceção no envio para ${chatId}: ${err.message}`);
      return {
        ok: false,
        resultadoIncerto: ehTimeout,
        erro: ehTimeout ? `Timeout na comunicação com o WAHA: ${err.message}` : err.message,
      };
    }
  }

  /**
   * Consulta as mensagens recentes de um chat no WAHA para reconciliação de envios incertos.
   * Endpoint WAHA (NOWEB): GET /api/{session}/chats/{chatId}/messages?limit={limit}
   */
  async consultarMensagensChat(telefoneOuJid, { limit = 20, timeoutMs = 5000 } = {}) {
    const chatId = this._formatarChatId(telefoneOuJid);
    if (!chatId) return { ok: false, mensagens: [], erro: "Destinatário inválido." };

    try {
      const url = `${this.serverUrl}/api/${encodeURIComponent(this.session)}/chats/${encodeURIComponent(chatId)}/messages?limit=${Number(limit) || 20}`;
      const res = await fetch(url, {
        headers: this._headers(),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        return { ok: false, statusHttp: res.status, mensagens: [] };
      }

      const lista = await res.json();
      if (!Array.isArray(lista)) {
        return { ok: false, mensagens: [] };
      }

      const normalizadas = lista.map((m) => ({
        id: this._extrairIdMensagem(m.id) || this._extrairIdMensagem(m._data?.id) || null,
        fromMe: Boolean(m.fromMe ?? m._data?.key?.fromMe),
        texto: String(m.body ?? m.text ?? "").trim(),
        timestamp: m.timestamp ? Number(m.timestamp) * 1000 : null,
        ack: m.ack ?? null,
      }));

      return { ok: true, mensagens: normalizadas };
    } catch (err) {
      return { ok: false, mensagens: [], erro: err.message };
    }
  }

  async enviarPresenca(telefoneOuJid, presenca = "composing") {
    const chatId = this._formatarChatId(telefoneOuJid);
    if (!chatId) return false;

    try {
      const endpoint = presenca === "composing" ? "/api/startTyping" : "/api/stopTyping";
      const res = await fetch(`${this.serverUrl}${endpoint}`, {
        method: "POST",
        headers: this._headers(),
        body: JSON.stringify({ session: this.session, chatId }),
        signal: AbortSignal.timeout(3000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  _atualizarStatusWaha(statusWaha) {
    switch (statusWaha) {
      case "WORKING":
        this._definirEstado(ESTADOS_PROVEDOR.CONECTADO, "Sessão conectada (WORKING)");
        break;
      case "SCAN_QR_CODE":
        this._definirEstado(ESTADOS_PROVEDOR.AGUARDANDO_QR, "Aguardando leitura de QR Code");
        break;
      case "STARTING":
        this._definirEstado(ESTADOS_PROVEDOR.INICIANDO, "Iniciando engine");
        break;
      case "STOPPED":
        this._definirEstado(ESTADOS_PROVEDOR.DESLIGADO, "Sessão parada");
        break;
      case "FAILED":
      default:
        this._definirEstado(ESTADOS_PROVEDOR.ERRO, `Status de sessão: ${statusWaha}`);
        break;
    }
  }

  /**
   * Processa e normaliza eventos recebidos pelo Webhook HTTP do WAHA.
   * Suporta eventos: 'message', 'message.any', 'message.ack', 'session.status'.
   *
   * @param {object} evento - Payload bruto do webhook
   * @returns {{ tipo: string, processado: boolean, duplicado?: boolean, mensagem?: object }}
   */
  processarEventoWebhook(evento) {
    if (!evento || typeof evento !== "object") {
      return { tipo: "invalido", processado: false };
    }

    const nomeEvento = evento.event;

    // Atualização de estado da sessão
    if (nomeEvento === "session.status") {
      const novoStatus = evento.payload?.status;
      this._atualizarStatusWaha(novoStatus);
      return { tipo: "status", processado: true, status: novoStatus };
    }

    // Confirmação de entrega (ACK) para reconciliação de envios
    if (nomeEvento === "message.ack") {
      const p = evento.payload;
      if (!p) return { tipo: "ack_sem_payload", processado: false };
      const idMensagem = this._extrairIdMensagem(p.id);
      return {
        tipo: "ack",
        processado: Boolean(idMensagem),
        idMensagem: idMensagem || null,
        ack: p.ack ?? null,
        ackName: p.ackName || null,
        chatId: String(p.from || p.to || ""),
        fromMe: Boolean(p.fromMe),
      };
    }

    // Mensagens recebidas
    if (nomeEvento === "message" || nomeEvento === "message.any") {
      const p = evento.payload;
      if (!p) return { tipo: "mensagem_sem_payload", processado: false };

      const idMensagem = this._extrairIdMensagem(p.id);
      if (!idMensagem) {
        return { tipo: "mensagem_sem_id", processado: false };
      }

      // Deduplicação idempotente: descarta se já recebido
      if (!this.memoriaEventos.novo(idMensagem)) {
        log.info(`[WAHA Webhook] Mensagem ${idMensagem} duplicada descartada.`);
        return { tipo: "mensagem_duplicada", processado: false, duplicado: true };
      }

      const from = String(p.from ?? "");
      const ehGrupo = from.endsWith("@g.us");
      const deMim = Boolean(p.fromMe);

      // Extrai texto e mídias
      let texto = String(p.body ?? "").trim();
      const temMidia = Boolean(p.hasMedia);
      if (!texto && temMidia) {
        const tipoMidia = p.media?.mimetype || p._data?.mimetype || "";
        if (tipoMidia.includes("image")) texto = "[imagem]";
        else if (tipoMidia.includes("pdf") || tipoMidia.includes("document")) texto = "[documento]";
        else if (tipoMidia.includes("audio")) texto = "[áudio]";
        else texto = "[arquivo]";
      }

      const telefoneLimpo = from.replace(/@.*$/, "").replace(/\D/g, "");

      const mensagemNormalizada = {
        id: idMensagem,
        idWhatsapp: idMensagem,
        chatId: from,
        telefone: telefoneLimpo,
        texto,
        deMim,
        ehGrupo,
        temMidia,
        timestamp: p.timestamp ? p.timestamp * 1000 : Date.now(),
        tipo: temMidia ? "documento" : "texto",
        provedor: "waha",
        sessao: evento.session || this.session,
      };

      this._emitirMensagem(mensagemNormalizada);

      return {
        tipo: "mensagem",
        processado: true,
        mensagem: mensagemNormalizada,
      };
    }

    return { tipo: nomeEvento || "desconhecido", processado: false };
  }
}
