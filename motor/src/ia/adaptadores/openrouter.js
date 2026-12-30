import { ProvedorIA } from "../base.js";

/*
  ============================================================================
  ADAPTADOR OPENROUTER (Gateway Central de Modelos)
  
  Conecta o Vez ao OpenRouter (https://openrouter.ai), permitindo roteamento
  unificado para Claude 3.5 Haiku, Gemini 2.5 Flash, Llama 3.3 70B, etc.,
  com suporte a fallback de modelos dentro do próprio payload, controle
  de tokens, latência e custo estimado.
  ============================================================================
*/

export const OPENROUTER_MODELO_GRATUITO_PADRAO = "nvidia/nemotron-3.5-lightning:free";

export class OpenRouterAdaptador extends ProvedorIA {
  constructor({
    apiKey = process.env.OPENROUTER_API_KEY,
    modeloPadrao = process.env.OPENROUTER_MODELO || "anthropic/claude-3.5-haiku",
    modeloFallback = process.env.OPENROUTER_MODELO_FALLBACK || "google/gemini-2.5-flash",
    siteUrl = process.env.OPENROUTER_SITE_URL || "https://capitalcred.com.br",
    appTitle = process.env.OPENROUTER_APP_TITLE || "Vez Agente Comercial",
    baseUrl = process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1",
  } = {}) {
    super({
      nome: "openrouter",
      modeloPadrao,
      apiKey,
      baseUrl,
    });
    this.modeloFallback = modeloFallback;
    this.siteUrl = siteUrl;
    this.appTitle = appTitle;
  }

  estaConfigurado() {
    if (!super.estaConfigurado()) return false;
    const chave = String(this.apiKey || "").trim();
    if (
      chave.startsWith("sk-or-v1-sua_") ||
      chave.startsWith("sua_") ||
      chave === "changeme"
    ) {
      return false;
    }
    return true;
  }

  _minimizarDadosSensiveis(texto) {
    if (!texto || typeof texto !== "string") return texto;
    if (process.env.OPENROUTER_MINIMIZAR_PII === "false") return texto;
    return texto
      .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, "[CPF_PROTEGIDO]")
      .replace(/\b(cpf\s*[:=]?\s*)\d{11}\b/gi, "$1[CPF_PROTEGIDO]");
  }

  async estaOnline() {
    if (!this.apiKey) return false;
    try {
      const res = await fetch(`${this.baseUrl}/models`, {
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "HTTP-Referer": this.siteUrl,
          "X-Title": this.appTitle,
        },
        signal: AbortSignal.timeout(6000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  /**
   * Diagnóstico aprofundado de conectividade e integridade do OpenRouter:
   * Valida autenticação (401/403), saldo/limite de créditos, existência do modelo e latência/timeout.
   */
  async diagnosticar({ modelo = this.modeloPadrao, timeoutMs = 8000 } = {}) {
    if (!this.apiKey) {
      return {
        ok: false,
        motivo: "chave_ausente",
        detalhe: "Variável OPENROUTER_API_KEY não foi configurada no ambiente.",
      };
    }

    // 1. Checagem de Autenticação e Limites (/auth/key)
    let infoKey = null;
    try {
      const resAuth = await fetch(`${this.baseUrl}/auth/key`, {
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (resAuth.status === 401 || resAuth.status === 403) {
        return {
          ok: false,
          motivo: "autenticacao_invalida",
          status: resAuth.status,
          detalhe: `Chave OpenRouter rejeitada pela API (HTTP ${resAuth.status}). Verifique a credencial.`,
        };
      }

      if (resAuth.ok) {
        const dadosAuth = await resAuth.json();
        infoKey = dadosAuth?.data || null;
      }
    } catch (err) {
      if (err.name === "TimeoutError" || err.code === "ABORT_ERR") {
        return {
          ok: false,
          motivo: "timeout",
          detalhe: `Timeout ao conectar em ${this.baseUrl}/auth/key após ${timeoutMs}ms.`,
        };
      }
      return {
        ok: false,
        motivo: "rede",
        detalhe: `Falha de rede ao conectar no OpenRouter: ${err.message}`,
      };
    }

    // 2. Validação de Saldo / Limite
    if (infoKey) {
      if (
        infoKey.limit !== null &&
        infoKey.limit_remaining !== null &&
        infoKey.limit_remaining <= 0
      ) {
        return {
          ok: false,
          motivo: "saldo_esgotado",
          detalhe: `Limite de créditos da chave OpenRouter foi esgotado (limite: $${infoKey.limit}).`,
          dadosChave: {
            usage: infoKey.usage,
            limit: infoKey.limit,
            limit_remaining: infoKey.limit_remaining,
          },
        };
      }
    }

    // 3. Validação do Modelo (se não for auto roteado)
    if (modelo && modelo !== "openrouter/auto") {
      try {
        const resModels = await fetch(`${this.baseUrl}/models`, {
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (resModels.ok) {
          const modelsData = await resModels.json();
          const existe = Array.isArray(modelsData?.data) && modelsData.data.some((m) => m.id === modelo);
          if (!existe) {
            return {
              ok: false,
              motivo: "modelo_indisponivel",
              detalhe: `O modelo '${modelo}' não foi encontrado ou foi descontinuado no catálogo do OpenRouter.`,
            };
          }
        }
      } catch (err) {
        // Se a listagem falhar, segue para o teste de inferência
      }
    }

    // 4. Teste de Inferência Rápida com Medição de Latência
    const inicioMs = Date.now();
    try {
      const resInferencia = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
          "HTTP-Referer": this.siteUrl,
          "X-Title": this.appTitle,
        },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          model: modelo || "openrouter/auto",
          messages: [{ role: "user", content: "Ping" }],
          max_tokens: 5,
        }),
      });

      const latenciaMs = Date.now() - inicioMs;

      if (!resInferencia.ok) {
        let detalheErro = `HTTP ${resInferencia.status}`;
        try {
          const dados = await resInferencia.json();
          if (dados?.error?.message) detalheErro = dados.error.message;
        } catch {}

        if (resInferencia.status === 402) {
          return {
            ok: false,
            motivo: "saldo_insuficiente",
            status: 402,
            detalhe: `Saldo insuficiente para inferência no OpenRouter: ${detalheErro}`,
          };
        }

        return {
          ok: false,
          motivo: "erro_inferencia",
          status: resInferencia.status,
          detalhe: detalheErro,
        };
      }

      const dadosComp = await resInferencia.json();
      return {
        ok: true,
        motivo: "conectado",
        modeloConfigurado: modelo,
        modeloEfetivo: dadosComp?.model || modelo,
        latenciaMs,
        isFreeTier: infoKey?.is_free_tier ?? null,
        usage: infoKey?.usage ?? null,
      };
    } catch (err) {
      const isTimeout = err.name === "TimeoutError" || err.code === "ABORT_ERR";
      return {
        ok: false,
        motivo: isTimeout ? "timeout" : "falha_chamada",
        detalhe: isTimeout
          ? `Timeout na inferência do OpenRouter após ${timeoutMs}ms.`
          : `Erro na chamada de inferência: ${err.message}`,
      };
    }
  }

  async _executarChamada({
    prompt,
    sistema,
    modelo,
    temperatura = 0.4,
    json = false,
    timeoutMs = 15_000,
    maxTokens = 800,
    modelosFallback = null,
  }) {
    const inicioMs = Date.now();
    const modeloFinal = modelo || this.modeloPadrao;

    if (!this.apiKey) {
      return this.montarRespostaErro({
        erro: "Chave OPENROUTER_API_KEY não configurada.",
        status: 401,
        modelo: modeloFinal,
        inicioMs,
      });
    }

    try {
      const mensagens = [];
      if (sistema) {
        mensagens.push({ role: "system", content: this._minimizarDadosSensiveis(sistema) });
      }
      mensagens.push({ role: "user", content: this._minimizarDadosSensiveis(prompt) });

      // Se especificado array de fallback para o OpenRouter gerenciar internamente
      const listaModelos = Array.isArray(modelosFallback) && modelosFallback.length > 0
        ? [modeloFinal, ...modelosFallback.filter((m) => m !== modeloFinal)]
        : this.modeloFallback && this.modeloFallback !== modeloFinal
          ? [modeloFinal, this.modeloFallback]
          : null;

      const corpo = {
        model: modeloFinal,
        ...(listaModelos ? { models: listaModelos } : {}),
        provider: {
          data_collection: "deny",
        },
        messages: mensagens,
        temperature: temperatura,
        max_tokens: maxTokens,
        ...(json ? { response_format: { type: "json_object" } } : {}),
      };

      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
          "HTTP-Referer": this.siteUrl,
          "X-Title": this.appTitle,
        },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify(corpo),
      });

      if (!res.ok) {
        let mensagemErro = `HTTP ${res.status}`;
        try {
          const dadosErro = await res.json();
          if (dadosErro?.error?.message) {
            mensagemErro = dadosErro.error.message;
          } else if (typeof dadosErro === "string") {
            mensagemErro = dadosErro;
          }
        } catch {
          const texto = await res.text().catch(() => "");
          if (texto) mensagemErro = texto.slice(0, 300);
        }

        return this.montarRespostaErro({
          erro: mensagemErro,
          status: res.status,
          modelo: modeloFinal,
          inicioMs,
        });
      }

      const jsonResposta = await res.json();
      const escolha = jsonResposta?.choices?.[0];
      const textoGerado = escolha?.message?.content || "";
      const modeloEfetivo = jsonResposta?.model || modeloFinal;

      let dadosJson = null;
      if (json && textoGerado) {
        try {
          dadosJson = JSON.parse(textoGerado);
        } catch {
          // Extrai bloco JSON se o modelo incluiu delimitadores ```json ... ```
          const matchJson = textoGerado.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
          if (matchJson) {
            try {
              dadosJson = JSON.parse(matchJson[1]);
            } catch {
              // Parse falhou
            }
          }
        }

        // Se pediu JSON mas falhou o parse estruturado
        if (!dadosJson) {
          return this.montarRespostaErro({
            erro: "Resposta do modelo não pôde ser convertida para JSON válido.",
            status: 422,
            modelo: modeloEfetivo,
            inicioMs,
          });
        }
      }

      const tokensEntrada = jsonResposta?.usage?.prompt_tokens || 0;
      const tokensSaida = jsonResposta?.usage?.completion_tokens || 0;

      return this.montarRespostaSucesso({
        texto: textoGerado,
        dadosJson,
        modelo: modeloEfetivo,
        tokensEntrada,
        tokensSaida,
        inicioMs,
      });
    } catch (err) {
      const isTimeout = err.name === "TimeoutError" || err.code === "ABORT_ERR";
      return this.montarRespostaErro({
        erro: err.message,
        status: isTimeout ? 408 : 500,
        modelo: modeloFinal,
        inicioMs,
      });
    }
  }

  async gerarTexto({
    prompt,
    sistema,
    modelo,
    temperatura = 0.4,
    timeoutMs = 15_000,
    maxTokens = 800,
    modelosFallback = null,
  }) {
    return this._executarChamada({
      prompt,
      sistema,
      modelo,
      temperatura,
      json: false,
      timeoutMs,
      maxTokens,
      modelosFallback,
    });
  }

  async gerarJson({
    prompt,
    sistema,
    modelo,
    temperatura = 0.1,
    timeoutMs = 15_000,
    maxTokens = 800,
    modelosFallback = null,
  }) {
    return this._executarChamada({
      prompt,
      sistema,
      modelo,
      temperatura,
      json: true,
      timeoutMs,
      maxTokens,
      modelosFallback,
    });
  }
}
