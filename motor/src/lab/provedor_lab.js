const ENDPOINTS = {
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
  openai: "https://api.openai.com/v1/chat/completions",
  gemini: "https://generativelanguage.googleapis.com/v1beta",
  ollama: "http://127.0.0.1:11434/api/chat",
};
const NANOS_POR_DOLAR = 1_000_000_000;
const PAPEIS = new Set(["system", "user", "assistant"]);

function exigirNumero(nome, valor, { minimo = 0, inteiro = false } = {}) {
  if (!Number.isFinite(valor) || valor < minimo || (inteiro && !Number.isSafeInteger(valor))) {
    throw new Error(`Configuração inválida do Vez Lab: ${nome}`);
  }
}

/**
 * Único ponto de saída para IA externa/local no laboratório. Suporta:
 * - "openrouter" (padrão legado)
 * - "openai" (OpenAI GPT-4o / GPT-4o-mini)
 * - "gemini" (Google Gemini API — header x-goog-api-key)
 * - "ollama" (local CPU 127.0.0.1:11434)
 *
 * O cliente recebe apenas a resposta, nunca a credencial. As reservas são
 * síncronas antes do primeiro await, de modo que chamadas concorrentes
 * compartilham o mesmo teto.
 */
export function criarProvedorLab({
  provedor = "openrouter",
  chave,
  modelo,
  baseUrl = null,
  orcamentoUsd,
  precoEntradaPorMilhao = 0,
  precoSaidaPorMilhao = 0,
  limiteTokens = 500_000,
  maxEntradaTokens = 32_768,
  maxSaidaTokens = 220,
  timeoutMs = 20_000,
  papel = "cliente",
  telemetria = null,
  estadoCompartilhado = null,
} = {}, { fetchImpl = globalThis.fetch } = {}) {
  if (!["openrouter", "openai", "gemini", "ollama"].includes(provedor)) {
    throw new Error(`Provedor inválido no Vez Lab: ${provedor}`);
  }
  if (provedor !== "ollama" && !chave?.trim()) {
    throw new Error(`A IA do Vez Lab (${provedor}) exige chave de API explícita.`);
  }
  if (!modelo?.trim()) {
    throw new Error("A IA do Vez Lab exige modelo explícito.");
  }
  exigirNumero("orcamentoUsd", orcamentoUsd, { minimo: 0.000001 });
  exigirNumero("precoEntradaPorMilhao", precoEntradaPorMilhao);
  exigirNumero("precoSaidaPorMilhao", precoSaidaPorMilhao);
  exigirNumero("limiteTokens", limiteTokens, { minimo: 1, inteiro: true });
  exigirNumero("maxEntradaTokens", maxEntradaTokens, { minimo: 1024, inteiro: true });
  exigirNumero("maxSaidaTokens", maxSaidaTokens, { minimo: 16, inteiro: true });
  exigirNumero("timeoutMs", timeoutMs, { minimo: 1, inteiro: true });

  const custo = (entrada, saida) =>
    Math.ceil((entrada * precoEntradaPorMilhao + saida * precoSaidaPorMilhao) * 1000);
  const limiteNanos = Math.floor(orcamentoUsd * NANOS_POR_DOLAR);
  const reservaTokens = maxEntradaTokens + maxSaidaTokens;
  const reservaNanos = custo(maxEntradaTokens, maxSaidaTokens);
  const estado = estadoCompartilhado || {
    tokensComprometidos: 0,
    nanosComprometidos: 0,
    chamadas: 0,
    comUsoConfirmado: 0,
    bloqueado: false,
    recusas: {},
  };

  function semResposta(motivo, { papelChamada = papel, idCenario = null, idConversa = null, latenciaMs = 0, status = 500 } = {}) {
    estado.recusas[motivo] = (estado.recusas[motivo] ?? 0) + 1;
    if (telemetria) {
      telemetria.registrar({
        papel: papelChamada,
        idCenario,
        idConversa,
        provedor,
        modeloSolicitado: modelo,
        modeloEfetivo: modelo,
        tokensEntrada: 0,
        tokensSaida: 0,
        custoUsd: 0,
        latenciaMs,
        status,
        fallback: true,
        erro: motivo,
      });
    }
    return { texto: null, motivo };
  }

  return {
    provedor,
    modelo,
    async gerar({ mensagens, seed, papel: papelChamada = papel, idCenario = null, idConversa = null } = {}) {
      if (!Array.isArray(mensagens) || !mensagens.length ||
          mensagens.some((m) => !PAPEIS.has(m?.role) || typeof m.content !== "string")) {
        return semResposta("prompt_invalido", { papelChamada, idCenario, idConversa });
      }
      const prompt = mensagens.map(({ role, content }) => ({ role, content }));
      if (Buffer.byteLength(JSON.stringify(prompt), "utf8") + 512 > maxEntradaTokens) {
        return semResposta("entrada_acima_do_limite", { papelChamada, idCenario, idConversa });
      }
      if (estado.bloqueado || estado.tokensComprometidos + reservaTokens > limiteTokens ||
          estado.nanosComprometidos + reservaNanos > limiteNanos) {
        return semResposta("orcamento_esgotado", { papelChamada, idCenario, idConversa });
      }

      estado.tokensComprometidos += reservaTokens;
      estado.nanosComprometidos += reservaNanos;
      estado.chamadas++;
      const inicioMs = Date.now();

      try {
        let resposta;
        if (provedor === "gemini") {
          const url = `${baseUrl || ENDPOINTS.gemini}/models/${encodeURIComponent(modelo)}:generateContent`;
          const sys = prompt.filter((m) => m.role === "system").map((m) => m.content).join("\n");
          const contents = prompt
            .filter((m) => m.role !== "system")
            .map((m) => ({
              role: m.role === "assistant" ? "model" : "user",
              parts: [{ text: m.content }],
            }));
          resposta = await fetchImpl(url, {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(timeoutMs),
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": chave,
            },
            body: JSON.stringify({
              ...(sys ? { systemInstruction: { parts: [{ text: sys }] } } : {}),
              contents: contents.length ? contents : [{ role: "user", parts: [{ text: "" }] }],
              generationConfig: {
                temperature: 0.3,
                maxOutputTokens: maxSaidaTokens,
                responseMimeType: "application/json",
              },
            }),
          });
        } else if (provedor === "ollama") {
          const url = baseUrl || ENDPOINTS.ollama;
          resposta = await fetchImpl(url, {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(timeoutMs),
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: modelo,
              messages: prompt,
              stream: false,
              format: "json",
              options: {
                num_predict: maxSaidaTokens,
                temperature: 0.3,
                ...(Number.isSafeInteger(seed) ? { seed: seed >>> 0 } : {}),
              },
            }),
          });
        } else if (provedor === "openai") {
          resposta = await fetchImpl(baseUrl || ENDPOINTS.openai, {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(timeoutMs),
            headers: {
              Authorization: `Bearer ${chave}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: modelo,
              messages: prompt,
              max_tokens: maxSaidaTokens,
              ...(Number.isSafeInteger(seed) ? { seed: seed >>> 0 } : {}),
              response_format: { type: "json_object" },
            }),
          });
        } else {
          resposta = await fetchImpl(baseUrl || ENDPOINTS.openrouter, {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(timeoutMs),
            headers: {
              Authorization: `Bearer ${chave}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: modelo,
              messages: prompt,
              max_tokens: maxSaidaTokens,
              max_completion_tokens: maxSaidaTokens,
              ...(Number.isSafeInteger(seed) ? { seed: seed >>> 0 } : {}),
              response_format: { type: "json_object" },
              provider: { data_collection: "deny" },
            }),
          });
        }

        const latenciaMs = Date.now() - inicioMs;
        if (!resposta.ok) {
          return semResposta(`provedor_http_${resposta.status}`, {
            papelChamada, idCenario, idConversa, latenciaMs, status: resposta.status,
          });
        }

        const dados = await resposta.json();
        let entrada;
        let saida;
        let texto = "";
        let modeloEfetivo = modelo;

        if (provedor === "gemini") {
          entrada = dados.usageMetadata?.promptTokenCount;
          saida = dados.usageMetadata?.candidatesTokenCount;
          texto = (dados.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
          modeloEfetivo = dados.modelVersion || modelo;
        } else if (provedor === "ollama") {
          entrada = dados.prompt_eval_count;
          saida = dados.eval_count;
          texto = String(dados.message?.content ?? "").trim();
          modeloEfetivo = dados.model || modelo;
        } else if (provedor === "openai") {
          resposta = await fetchImpl(baseUrl || ENDPOINTS.openai, {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(timeoutMs),
            headers: {
              Authorization: `Bearer ${chave}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: modelo,
              messages: prompt,
              max_tokens: maxSaidaTokens,
              ...(Number.isSafeInteger(seed) ? { seed: seed >>> 0 } : {}),
              response_format: { type: "json_object" },
            }),
          });
        } else {
          entrada = dados.usage?.prompt_tokens;
          saida = dados.usage?.completion_tokens;
          texto = dados.choices?.[0]?.message?.content?.trim() ?? "";
          modeloEfetivo = dados.model || modelo;
        }

        let custoEfetivoUsd = 0;
        if (Number.isSafeInteger(entrada) && entrada >= 0 &&
            Number.isSafeInteger(saida) && saida >= 0) {
          estado.comUsoConfirmado++;
          estado.tokensComprometidos += entrada + saida - reservaTokens;
          estado.nanosComprometidos += custo(entrada, saida) - reservaNanos;
          custoEfetivoUsd = typeof dados.usage?.cost === "number"
            ? dados.usage.cost
            : (entrada * precoEntradaPorMilhao + saida * precoSaidaPorMilhao) / 1_000_000;

          if (entrada > maxEntradaTokens || saida > maxSaidaTokens) {
            estado.bloqueado = true;
            return semResposta("uso_excedeu_reserva", {
              papelChamada, idCenario, idConversa, latenciaMs, status: 200,
            });
          }
        }

        if (telemetria) {
          telemetria.registrar({
            papel: papelChamada,
            idCenario,
            idConversa,
            provedor,
            modeloSolicitado: modelo,
            modeloEfetivo,
            tokensEntrada: entrada || 0,
            tokensSaida: saida || 0,
            custoUsd: custoEfetivoUsd,
            latenciaMs,
            status: 200,
            fallback: false,
          });
        }

        return texto
          ? { texto, uso: Number.isSafeInteger(entrada) ? { entrada, saida } : null, modeloEfetivo, provedor, custoUsd: custoEfetivoUsd, latenciaMs }
          : semResposta("provedor_sem_texto", { papelChamada, idCenario, idConversa, latenciaMs, status: 200 });
      } catch {
        const latenciaMs = Date.now() - inicioMs;
        return semResposta("provedor_indisponivel", {
          papelChamada, idCenario, idConversa, latenciaMs, status: 503,
        });
      }
    },

    obterConsumo() {
      return {
        provedor,
        modelo,
        chamadas: estado.chamadas,
        comUsoConfirmado: estado.comUsoConfirmado,
        tokensComprometidos: estado.tokensComprometidos,
        limiteTokens,
        custoComprometidoUsd: estado.nanosComprometidos / NANOS_POR_DOLAR,
        orcamentoUsd,
        recusas: { ...estado.recusas },
      };
    },
  };
}
