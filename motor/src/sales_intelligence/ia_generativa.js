/*
  ============================================================================
  ADAPTADOR DE IA GENERATIVA GRATUITA REAL — MISSÃO 04.3

  REGRAS INVIOLÁVEIS:
    - Custo estritamente R$ 0,00 (ZERO chamadas pagas OpenAI/Claude!).
    - Usa apenas `gemini-3.5-flash-lite` (free tier Google AI Studio), opcional
      OpenRouter `:free` não-reasoning e/ou Ollama local (`127.0.0.1:11434`).
    - `maxOutputTokens: 512` (evita truncamento observado com 180 tokens).
    - Orçamento global estrito de 8s (`AbortSignal.timeout`).
    - NUNCA mascara erro/timeout/503/429 como IA real — retorna erro explícito.
  ============================================================================
*/

import { GeminiAdaptador } from "../ia/adaptadores/gemini.js";
import { OpenRouterAdaptador } from "../ia/adaptadores/openrouter.js";
import { OllamaAdaptador } from "../ia/adaptadores/ollama.js";
import { anonimizarParaIaExterna } from "../ia/anonimizador.js";

function extrairJsonResposta(texto = "") {
  const bruto = String(texto ?? "").trim();
  if (!bruto) return null;
  // Tenta parse direto
  try {
    const obj = JSON.parse(bruto);
    if (obj && typeof obj === "object") return obj;
  } catch {}
  // Tenta extrair bloco ```json ... ```
  const mFence = bruto.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (mFence) {
    try {
      const obj = JSON.parse(mFence[1].trim());
      if (obj && typeof obj === "object") return obj;
    } catch {}
  }
  // Tenta extrair primeiro objeto {...}
  const ini = bruto.indexOf("{");
  const fim = bruto.lastIndexOf("}");
  if (ini >= 0 && fim > ini) {
    try {
      const obj = JSON.parse(bruto.slice(ini, fim + 1));
      if (obj && typeof obj === "object") return obj;
    } catch {}
  }
  return null;
}

/**
 * Cria um adaptador `iaEstruturadaFn` real de custo R$ 0,00.
 */
export function criarAdaptadorIaGenerativaGratuita({
  geminiKey = process.env.GEMINI_API_KEY || null,
  modeloGemini = process.env.GEMINI_MODELO || "gemini-3.5-flash-lite",
  openrouterKey = process.env.OPENROUTER_API_KEY || null,
  modeloOpenRouterFree = process.env.OPENROUTER_MODELO_FREE || null,
  permitirOllamaFallback = false, // desligado por padrão em benchmark rápido; i3 CPU pode ultrapassar 8s
  modeloOllama = process.env.OLLAMA_MODELO || "qwen2.5:1.5b",
  orcamentoGlobalMs = 8000,
  maxTokens = 512,
  temperatura = 0.35,
} = {}) {
  const gemini = geminiKey ? new GeminiAdaptador({ apiKey: geminiKey, modeloPadrao: modeloGemini }) : null;
  const openrouter =
    openrouterKey && modeloOpenRouterFree && /:free$/i.test(modeloOpenRouterFree)
      ? new OpenRouterAdaptador({ apiKey: openrouterKey, modeloPadrao: modeloOpenRouterFree })
      : null;
  const ollama = permitirOllamaFallback ? new OllamaAdaptador({ modeloPadrao: modeloOllama }) : null;

  const stats = {
    tentativas: 0,
    sucessos: 0,
    falhas: 0,
    falhas429: 0,
    falhas503: 0,
    falhasTimeout: 0,
    falhasParseJson: 0,
    porProvedor: {},
    custoReais: 0,
  };

  function anotar(provedor, ok, status, errMsg) {
    if (!stats.porProvedor[provedor]) {
      stats.porProvedor[provedor] = { tentativas: 0, sucessos: 0, falhas: 0, falhas429: 0, falhas503: 0 };
    }
    const p = stats.porProvedor[provedor];
    p.tentativas++;
    if (ok) {
      p.sucessos++;
      stats.sucessos++;
    } else {
      p.falhas++;
      stats.falhas++;
      if (Number(status) === 429) {
        p.falhas429++;
        stats.falhas429++;
      }
      if (Number(status) === 503) {
        p.falhas503++;
        stats.falhas503++;
      }
      if (/timeout|abort/i.test(String(errMsg || ""))) stats.falhasTimeout++;
    }
  }

  async function iaEstruturadaFn({ sistema = "", prompt = "" } = {}) {
    const t0 = Date.now();
    stats.tentativas++;

    const promptAnon = anonimizarParaIaExterna(prompt).texto;
    const cadeia = [];
    if (gemini?.estaConfigurado()) cadeia.push({ nome: "gemini", adaptador: gemini, modelo: modeloGemini });
    if (openrouter?.estaConfigurado()) cadeia.push({ nome: "openrouter", adaptador: openrouter, modelo: modeloOpenRouterFree });
    if (ollama) cadeia.push({ nome: "ollama", adaptador: ollama, modelo: modeloOllama });

    if (!cadeia.length) {
      stats.falhas++;
      return {
        ok: false,
        provedor: null,
        modelo: null,
        erro: "nenhum_provedor_gratuito_configurado",
        codigoStatus: 401,
        latenciaMs: Date.now() - t0,
        custoReais: 0,
      };
    }

    let ultimoErro = null;
    for (const item of cadeia) {
      const restante = orcamentoGlobalMs - (Date.now() - t0);
      if (restante < 400) break;

      const resp = await item.adaptador.gerarJson({
        sistema,
        prompt: promptAnon,
        modelo: item.modelo,
        temperatura,
        maxTokens,
        timeoutMs: Math.max(500, restante),
      });

      if (resp?.ok) {
        const bruto = resp.dados || extrairJsonResposta(resp.texto);
        const textoResp = bruto?.resposta || bruto?.mensagem || bruto?.texto || null;
        if (textoResp && String(textoResp).trim().length >= 8) {
          anotar(item.nome, true, 200, null);
          return {
            ok: true,
            provedor: item.nome,
            modelo: resp.modelo || item.modelo,
            estrategiaSugerida: bruto?.estrategia || null,
            resposta: String(textoResp).trim(),
            confianca: typeof bruto?.confianca === "number" ? bruto.confianca : null,
            tokensEntrada: resp.tokensEntrada || 0,
            tokensSaida: resp.tokensSaida || 0,
            latenciaMs: Date.now() - t0,
            custoReais: 0, // estritamente free tier!
          };
        }
        stats.falhasParseJson++;
        anotar(item.nome, false, 422, "json_sem_campo_resposta");
        ultimoErro = { provedor: item.nome, modelo: item.modelo, erro: "json_sem_campo_resposta", codigoStatus: 422 };
        continue;
      }

      anotar(item.nome, false, resp?.codigoStatus || 0, resp?.erro);
      ultimoErro = {
        provedor: item.nome,
        modelo: resp?.modelo || item.modelo,
        erro: resp?.erro || "falha_provedor",
        codigoStatus: resp?.codigoStatus || 0,
      };
    }

    return {
      ok: false,
      provedor: ultimoErro?.provedor || null,
      modelo: ultimoErro?.modelo || null,
      erro: ultimoErro?.erro || "todos_provedores_gratuitos_falharam",
      codigoStatus: ultimoErro?.codigoStatus || 0,
      latenciaMs: Date.now() - t0,
      custoReais: 0,
    };
  }

  return {
    iaEstruturadaFn,
    obterEstatisticas: () => structuredClone(stats),
    provedoresDisponiveis: {
      gemini: Boolean(gemini?.estaConfigurado()),
      modeloGemini,
      openrouterFree: Boolean(openrouter?.estaConfigurado()),
      modeloOpenRouterFree,
      ollamaFallback: Boolean(ollama),
    },
  };
}
