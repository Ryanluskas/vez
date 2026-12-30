/*
  ============================================================================
  CLIENTE HTTP — SERVIÇO LOCAL VEZ VOICE STUDIO (127.0.0.1:8090)

  Mantém o motor conversacional desacoplado do runtime Python de síntese.
  Se o serviço estiver offline, devolve erro estruturado para degradação
  graciosa ao modo texto sem interromper o atendimento.
  ============================================================================
*/

const URL_PADRAO = () =>
  (process.env.VEZ_VOZ_URL || "http://127.0.0.1:8090").replace(/\/+$/, "");

export function criarClienteVoz({
  baseUrl = URL_PADRAO(),
  timeoutMs = 120_000,
  fetchImpl = globalThis.fetch,
} = {}) {
  const url = String(baseUrl || "http://127.0.0.1:8090").replace(/\/+$/, "");

  async function req(caminho, { metodo = "GET", corpo = null, timeout = timeoutMs, headers = {} } = {}) {
    const config = {
      method: metodo,
      headers: { ...headers },
      signal: AbortSignal.timeout(timeout),
    };
    if (corpo !== null && corpo !== undefined) {
      if (corpo instanceof FormData) {
        config.body = corpo;
      } else {
        config.headers["Content-Type"] = "application/json";
        config.body = JSON.stringify(corpo);
      }
    }
    const res = await fetchImpl(`${url}${caminho}`, config);
    const ct = res.headers?.get?.("content-type") || "";
    const dados = ct.includes("application/json")
      ? await res.json().catch(() => null)
      : await res.text().catch(() => null);
    if (!res.ok) {
      const msg = (dados && (dados.detail || dados.erro)) || `HTTP ${res.status}`;
      const err = new Error(`[Vez Voice] ${metodo} ${caminho} falhou: ${msg}`);
      err.statusHttp = res.status;
      throw err;
    }
    return dados;
  }

  return {
    baseUrl: url,

    async saude() {
      try {
        return await req("/saude", { timeout: 4000 });
      } catch (err) {
        return { ok: false, offline: true, erro: err.message };
      }
    },

    listarModelos() {
      return req("/modelos", { timeout: 8000 });
    },

    listarVozes() {
      return req("/vozes", { timeout: 8000 });
    },

    selecionarVozOficial(vozId, motorId = null) {
      return req(`/vozes/${encodeURIComponent(vozId)}/oficial`, {
        metodo: "POST",
        corpo: { motor_id: motorId },
        timeout: 8000,
      });
    },

    gerarAudio({
      texto,
      motor = null,
      voz = null,
      perfilId = null,
      velocidade = 1.0,
      expressividade = null,
      temperatura = null,
      categoria = "gerado",
      chaveFrequente = null,
      usarCache = true,
      autoOtimizar = true,
      converterWhatsapp = true,
    }) {
      return req("/gerar", {
        metodo: "POST",
        corpo: {
          texto,
          motor,
          voz,
          perfil_id: perfilId,
          velocidade,
          expressividade,
          temperatura,
          categoria,
          chave_frequente: chaveFrequente,
          usar_cache: usarCache,
          auto_otimizar: autoOtimizar,
          converter_whatsapp: converterWhatsapp,
        },
      });
    },

    async transcreverAudio({ buffer, nomeArquivo = "audio.ogg", mimeType = "audio/ogg" }) {
      const form = new FormData();
      form.append("arquivo", new Blob([buffer], { type: mimeType }), nomeArquivo);
      return req("/transcrever", { metodo: "POST", corpo: form, timeout: 60_000 });
    },

    converterWhatsapp({ itemId }) {
      return req("/converter-whatsapp", {
        metodo: "POST",
        corpo: { item_id: itemId },
        timeout: 30_000,
      });
    },

    consultarFila() {
      return req("/fila", { timeout: 5000 });
    },

    cancelarGeracao(jobId) {
      return req(`/cancelar/${encodeURIComponent(jobId)}`, {
        metodo: "POST",
        timeout: 5000,
      });
    },

    listarBiblioteca(categoria = "todos") {
      return req(`/biblioteca?categoria=${encodeURIComponent(categoria)}`, { timeout: 10_000 });
    },

    avaliarQualidade({ itemId, avaliacao, nota = null }) {
      return req("/biblioteca/avaliar", {
        metodo: "POST",
        corpo: { id: itemId, avaliacao, nota },
        timeout: 8000,
      });
    },
  };
}
