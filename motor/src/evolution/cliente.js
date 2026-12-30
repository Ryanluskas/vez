import { log } from "../log.js";
import { exigirBarreiraPreSocket } from "../despacho_pre_socket.js";
import { montarPedidoAllana } from "../../../painel/lib/operacao/allana.mjs";

/*
  ============================================================================
  CLIENTE HTTP — EVOLUTION API v2

  Adaptador de comunicação REST com a Evolution API v2 desacoplada.
  Isola totalmente as chamadas de rede para a Evolution API.
  ============================================================================
*/

export function criarClienteEvolution({
  serverUrl = process.env.EVOLUTION_SERVER_URL || "http://localhost:8085",
  apiKey = process.env.EVOLUTION_API_KEY || process.env.EVOLUTION_APIKEY || "",
  timeoutMs = 5_000,
} = {}) {
  const urlLimpa = serverUrl.replace(/\/+$/, "");

  async function requisicao(caminho, { metodo = "GET", corpo = null, customHeaders = {}, timeout = timeoutMs } = {}) {
    const ehDisparoMensagem =
      metodo === "POST" && /^\/message\/(?:sendText|sendMedia|sendWhatsAppAudio|send)/i.test(caminho);

    const headers = {
      "Content-Type": "application/json",
      apikey: apiKey,
      ...customHeaders,
    };

    const config = {
      method: metodo,
      headers,
      signal: AbortSignal.timeout(timeout),
    };

    if (corpo) {
      config.body = JSON.stringify(corpo);
    }

    let res;
    try {
      res = await fetch(`${urlLimpa}${caminho}`, config);
    } catch (err) {
      const msg = String(err?.message || "").toLowerCase();
      const code = String(err?.code || err?.cause?.code || "").toUpperCase();
      const name = String(err?.name || "");
      const ehTimeoutOuDropPosPost =
        ehDisparoMensagem &&
        (name === "TimeoutError" ||
          name === "AbortError" ||
          code === "ETIMEDOUT" ||
          code === "ECONNRESET" ||
          code === "ECONNABORTED" ||
          code === "EPIPE" ||
          code === "UND_ERR_SOCKET" ||
          msg.includes("timeout") ||
          msg.includes("timed out") ||
          msg.includes("aborted") ||
          msg.includes("socket hang up") ||
          msg.includes("econnreset"));

      if (ehTimeoutOuDropPosPost) {
        const erroIncerto = new Error(
          `[RESULTADO_INCERTO] [Evolution API] Timeout ou queda de conexão em ${metodo} ${caminho}: ${err.message}`
        );
        erroIncerto.resultadoIncerto = true;
        erroIncerto.cause = err;
        throw erroIncerto;
      }
      throw err;
    }

    const contentType = res.headers.get("content-type") || "";

    let dados = null;
    if (contentType.includes("application/json")) {
      const textoBruto = await res.text().catch(() => "");
      if (textoBruto) {
        try {
          dados = JSON.parse(textoBruto);
        } catch {
          if (ehDisparoMensagem && res.ok) {
            const erroJson = new Error(
              `[RESULTADO_INCERTO] [Evolution API] Resposta 200 JSON malformada após ${metodo} ${caminho}`
            );
            erroJson.resultadoIncerto = true;
            throw erroJson;
          }
          dados = null;
        }
      }
    } else {
      dados = await res.text().catch(() => null);
    }

    if (!res.ok) {
      const msgErro =
        typeof dados === "object" && dados?.response?.message
          ? Array.isArray(dados.response.message)
            ? dados.response.message.join(", ")
            : dados.response.message
          : typeof dados === "string"
            ? dados
            : `HTTP ${res.status}`;
      const statusAmbiguoPosPost = ehDisparoMensagem && [408, 502, 503, 504, 524].includes(res.status);
      const erroHttp = new Error(
        `${statusAmbiguoPosPost ? "[RESULTADO_INCERTO] " : ""}[Evolution API] ${metodo} ${caminho} falhou (${res.status}): ${msgErro}`
      );
      erroHttp.statusHttp = res.status;
      if (statusAmbiguoPosPost) {
        erroHttp.resultadoIncerto = true;
      }
      throw erroHttp;
    }

    return dados;
  }

  return {
    async estaOnline() {
      try {
        const res = await fetch(`${urlLimpa}/`, {
          signal: AbortSignal.timeout(4000),
        });
        return res.ok;
      } catch {
        return false;
      }
    },

    async criarInstancia({
      nomeInstancia,
      webhookUrl = null,
      webhookSecret = null,
    }) {
      const payload = {
        instanceName: nomeInstancia,
        qrcode: true,
        integration: "WHATSAPP-BAILEYS",
      };

      if (webhookUrl) {
        payload.webhook = {
          url: webhookUrl,
          byEvents: false,
          base64: true,
          headers: webhookSecret ? { "x-webhook-secret": webhookSecret } : {},
          events: [
            "MESSAGES_UPSERT",
            "MESSAGES_UPDATE",
            "CONNECTION_UPDATE",
            "QRCODE_UPDATED",
          ],
        };
      }

      log.info(`[Evolution] Criando instância "${nomeInstancia}"...`);
      return requisicao("/instance/create", {
        metodo: "POST",
        corpo: payload,
      });
    },

    async listarInstancias() {
      try {
        const res = await requisicao("/instance/fetchInstances", { metodo: "GET" });
        return Array.isArray(res) ? res : [];
      } catch (err) {
        log.erro(`[Evolution] Erro ao listar instâncias: ${err.message}`);
        return [];
      }
    },

    async obterConexao({ nomeInstancia }) {
      return requisicao(`/instance/connect/${encodeURIComponent(nomeInstancia)}`, {
        metodo: "GET",
      });
    },

    async obterEstadoConexao({ nomeInstancia }) {
      try {
        const res = await requisicao(
          `/instance/connectionState/${encodeURIComponent(nomeInstancia)}`,
          { metodo: "GET" }
        );
        return res?.instance?.state ?? "close";
      } catch (err) {
        log.erro(`[Evolution] Erro ao obter estado de "${nomeInstancia}": ${err.message}`);
        return "close";
      }
    },

    async configurarWebhook({ nomeInstancia, webhookUrl, webhookSecret = null }) {
      return requisicao(`/webhook/set/${encodeURIComponent(nomeInstancia)}`, {
        metodo: "POST",
        corpo: {
          webhook: {
            enabled: true,
            url: webhookUrl,
            byEvents: false,
            base64: true,
            headers: webhookSecret ? { "x-webhook-secret": webhookSecret } : {},
            events: [
              "MESSAGES_UPSERT",
              "MESSAGES_UPDATE",
              "CONNECTION_UPDATE",
              "QRCODE_UPDATED",
            ],
          },
        },
      });
    },

    async enviarTexto({ nomeInstancia, instancia, numero, para, texto, quoted = null, operacaoEnvio = null } = {}) {
      const inst = nomeInstancia || instancia;
      const destino = numero || para;
      if (!destino || !texto) {
        throw new Error("Número e texto são obrigatórios para envio.");
      }
      if (!inst) {
        throw new Error("Nome da instância Evolution é obrigatório para envio.");
      }

      // Barreira Pré-Socket (Ponto de Linearização Física): Fail-closed obrigatório antes da rede
      await exigirBarreiraPreSocket({ destino, texto, operacaoEnvio });

      // Se for JID (@s.whatsapp.net, @lid, @g.us), preserva o identificador original.
      // Se vier do legado como @c.us, normaliza para @s.whatsapp.net exigido pelo Baileys/Evolution.
      // Se for apenas dígitos, normaliza limpando caracteres não-numéricos.
      let destinoFormatado = String(destino).trim();
      if (destinoFormatado.endsWith("@c.us")) {
        destinoFormatado = destinoFormatado.replace(/@c\.us$/, "@s.whatsapp.net");
      } else if (!destinoFormatado.includes("@")) {
        destinoFormatado = destinoFormatado.replace(/\D/g, "");
      }

      const payload = {
        number: destinoFormatado,
        text: texto,
        delay: 1200,
      };

      if (quoted && typeof quoted === "object") {
        payload.quoted = quoted;
      }

      const res = await requisicao(`/message/sendText/${encodeURIComponent(inst)}`, {
        metodo: "POST",
        corpo: payload,
      });

      const keyId = res?.key?.id || res?.keyId || null;
      return {
        ok: true,
        keyId,
        dados: res,
      };
    },

    async enviarAudio({
      nomeInstancia,
      instancia,
      numero,
      para,
      audioBase64,
      textoReferencia = "[áudio]",
      operacaoEnvio = null,
      encoding = undefined,
      formato = "ogg",
    } = {}) {
      const inst = nomeInstancia || instancia;
      const destino = numero || para;
      if (!destino || !audioBase64) {
        throw new Error("Número e audioBase64 são obrigatórios para envio de áudio.");
      }
      if (!inst) {
        throw new Error("Nome da instância Evolution é obrigatório para envio de áudio.");
      }

      // Barreira Pré-Socket (fail-closed antes de qualquer POST externo)
      await exigirBarreiraPreSocket({ destino, texto: textoReferencia, operacaoEnvio });

      let destinoFormatado = String(destino).trim();
      if (destinoFormatado.endsWith("@c.us")) {
        destinoFormatado = destinoFormatado.replace(/@c\.us$/, "@s.whatsapp.net");
      } else if (!destinoFormatado.includes("@")) {
        destinoFormatado = destinoFormatado.replace(/\D/g, "");
      }

      // Evita dupla compressão Opus->Opus:
      // - Se já vem em OGG Opus 48kHz mono, encoding padrão é false (pass-through sem re-encodar).
      // - Se vem em WAV sem perda, encoding padrão é true (single-pass dentro da Evolution).
      // Pode ser sobrescrito via EVOLUTION_AUDIO_ENCODING ("true"|"false").
      const envEnc = process.env.EVOLUTION_AUDIO_ENCODING;
      const usarEncoding =
        typeof encoding === "boolean"
          ? encoding
          : envEnc === "true"
            ? true
            : envEnc === "false"
              ? false
              : formato === "wav";

      const res = await requisicao(`/message/sendWhatsAppAudio/${encodeURIComponent(inst)}`, {
        metodo: "POST",
        timeout: 25_000,
        corpo: {
          number: destinoFormatado,
          audio: audioBase64,
          encoding: usarEncoding,
        },
      });

      const keyId = res?.key?.id || res?.keyId || null;
      return {
        ok: true,
        id: keyId,
        keyId,
        key: res?.key || null,
        status: res?.status || null,
        tipo: "audio",
        dados: res,
      };
    },

    async enviarPedidoSimulacaoGrupo({
      nomeInstancia,
      instancia,
      grupoJid,
      textoPedido,
      operacaoEnvio = null,
    } = {}) {
      const inst = nomeInstancia || instancia;
      if (!inst) {
        throw new Error("Nome da instância Evolution é obrigatório para envio ao grupo.");
      }
      const grupo = String(grupoJid || "").trim();
      if (!/^[0-9]+(?:-[0-9]+)?@g\.us$/.test(grupo)) {
        throw new Error("JID de grupo inválido para envio de simulação.");
      }
      const limpo = String(textoPedido || "").replace(/\r/g, "").trim();
      const linhas = limpo.split("\n");
      if (linhas.length !== 3) {
        throw new Error("Pedido de simulação deve conter exatamente 3 linhas (NOME, CPF, CIDADE).");
      }
      const [nome, cpf, cidade] = linhas;
      const validado = montarPedidoAllana({ nome, cpf, cidade });
      if (!validado || validado !== limpo) {
        throw new Error("Pedido de simulação recusado: formato ou CPF inválido.");
      }
      if (process.env.VEZ_EXIGIR_BARREIRA_ALLANA === "1" && !operacaoEnvio) {
        throw new Error("Bloqueado: operacaoEnvio obrigatória para envio de simulação ao grupo.");
      }

      const res = await requisicao(`/message/sendText/${encodeURIComponent(inst)}`, {
        metodo: "POST",
        corpo: {
          number: grupo,
          text: limpo,
          delay: 800,
        },
      });

      const keyId = res?.key?.id || res?.keyId || null;
      return {
        ok: true,
        keyId,
        dados: res,
      };
    },

    async enviarMedia({
      nomeInstancia,
      instancia,
      numero,
      para,
      mediaUrlOuBase64,
      urlOuBase64,
      mediatype = "document",
      mimetype = null,
      fileName = null,
      nomeArquivo = null,
      caption = "",
      legenda = "",
    } = {}) {
      const inst = nomeInstancia || instancia;
      const destino = numero || para;
      const midia = mediaUrlOuBase64 || urlOuBase64;
      if (!inst || !destino || !midia) {
        throw new Error("Instância, destinatário e mídia são obrigatórios para enviarMedia.");
      }

      const destinoFormatado = String(destino).includes("@")
        ? String(destino).trim()
        : String(destino).replace(/\D/g, "");

      const corpo = {
        number: destinoFormatado,
        media: midia,
        mediatype: mediatype || (mimetype && mimetype.startsWith("image/") ? "image" : "document"),
        caption: caption || legenda || "",
        delay: 1200,
      };
      if (mimetype) corpo.mimetype = mimetype;
      if (fileName || nomeArquivo) corpo.fileName = fileName || nomeArquivo;

      return requisicao(`/message/sendMedia/${encodeURIComponent(inst)}`, {
        metodo: "POST",
        timeout: 25_000,
        corpo,
      });
    },

    async desconectar({ nomeInstancia }) {
      return requisicao(`/instance/logout/${encodeURIComponent(nomeInstancia)}`, {
        metodo: "DELETE",
      }).catch((e) => {
        log.alerta(`[Evolution] Logout de "${nomeInstancia}": ${e.message}`);
      });
    },

    async deletarInstancia({ nomeInstancia }) {
      return requisicao(`/instance/delete/${encodeURIComponent(nomeInstancia)}`, {
        metodo: "DELETE",
      }).catch((e) => {
        log.alerta(`[Evolution] Delete de "${nomeInstancia}": ${e.message}`);
      });
    },
  };
}
