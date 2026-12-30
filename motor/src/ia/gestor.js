import { GeminiAdaptador } from "./adaptadores/gemini.js";
import { OpenAIAdaptador } from "./adaptadores/openai.js";
import { ClaudeAdaptador } from "./adaptadores/claude.js";
import { GroqAdaptador } from "./adaptadores/groq.js";
import { OllamaAdaptador } from "./adaptadores/ollama.js";
import { OpenRouterAdaptador } from "./adaptadores/openrouter.js";
import { log } from "../log.js";

/*
  ============================================================================
  GESTOR MULTIPROVEDOR DE IA COM FALLBACK INTELIGENTE E TELEMETRIA
  ============================================================================
*/

export function criarGestorIA({
  supabase = null,
  userId = null,
  provedorPrimarioNome = process.env.VEZ_PROVEDOR_PRIMARIO || null,
  provedorSecundarioNome = process.env.VEZ_PROVEDOR_SECUNDARIO || null,
} = {}) {
  const provedores = {
    openrouter: new OpenRouterAdaptador(),
    gemini: new GeminiAdaptador(),
    openai: new OpenAIAdaptador(),
    claude: new ClaudeAdaptador(),
    groq: new GroqAdaptador(),
    ollama: new OllamaAdaptador(),
  };

  function determinarPrimario() {
    if (provedorPrimarioNome && provedores[provedorPrimarioNome]?.estaConfigurado()) {
      return provedorPrimarioNome;
    }
    if (provedores.openrouter.estaConfigurado()) return "openrouter";
    if (provedores.gemini.estaConfigurado()) return "gemini";
    if (provedores.groq.estaConfigurado()) return "groq";
    if (provedores.openai.estaConfigurado()) return "openai";
    if (provedores.claude.estaConfigurado()) return "claude";
    return "ollama";
  }

  function determinarSecundario(primario) {
    if (provedorSecundarioNome && provedores[provedorSecundarioNome]?.estaConfigurado() && provedorSecundarioNome !== primario) {
      return provedorSecundarioNome;
    }
    // Quando OpenRouter é o primário, o Ollama local é a rota de emergência independente
    if (primario === "openrouter") return "ollama";
    if (primario !== "openrouter" && provedores.openrouter.estaConfigurado()) return "openrouter";
    if (primario !== "groq" && provedores.groq.estaConfigurado()) return "groq";
    if (primario !== "gemini" && provedores.gemini.estaConfigurado()) return "gemini";
    if (primario !== "openai" && provedores.openai.estaConfigurado()) return "openai";
    if (primario !== "claude" && provedores.claude.estaConfigurado()) return "claude";
    if (primario !== "ollama") return "ollama";
    return null;
  }

  let primarioAtual = determinarPrimario();
  let secundarioAtual = determinarSecundario(primarioAtual);
  let ultimoResultado = null;

  function registrarUltimo(resp, foiFallback = false) {
    ultimoResultado = {
      provedor: resp?.provedor ?? null,
      modelo: resp?.modelo ?? null,
      latenciaMs: resp?.latenciaMs ?? 0,
      ok: Boolean(resp?.ok),
      foiFallback,
      erro: resp?.ok ? null : resp?.erro ?? null,
    };
  }

  function podeFazerFallback(resposta) {
    if (!resposta || resposta.ok) return false;
    // Permite fallback em erro de quota, créditos (402), autenticação (401/403), JSON inválido (422), timeout ou indisponibilidade
    return (
      resposta.ehLimiteDeQuota ||
      resposta.codigoStatus === 401 ||
      resposta.codigoStatus === 402 ||
      resposta.codigoStatus === 403 ||
      resposta.codigoStatus === 404 ||
      resposta.codigoStatus === 408 ||
      resposta.codigoStatus === 422 ||
      resposta.codigoStatus === 429 ||
      resposta.codigoStatus === 500 ||
      resposta.codigoStatus === 502 ||
      resposta.codigoStatus === 503 ||
      resposta.codigoStatus === 504 ||
      /timeout|fetch failed|rate limit|exhausted|overloaded|econnrefused|credits|insufficient|unauthorized|forbidden|json|not found/i.test(
        resposta.erro
      )
    );
  }

  function montarCadeiaFallback(primario) {
    const cadeia = [];
    if (secundarioAtual && secundarioAtual !== primario && provedores[secundarioAtual]) {
      cadeia.push(secundarioAtual);
    }
    const candidatos = ["gemini", "groq", "openai", "claude", "ollama"];
    for (const nome of candidatos) {
      if (nome === primario || cadeia.includes(nome)) continue;
      if (nome === "ollama" || provedores[nome]?.estaConfigurado()) {
        cadeia.push(nome);
      }
    }
    return cadeia;
  }

  async function gravarConsumo({
    resposta,
    operacao,
    idConversa = null,
    foiFallback = false,
  }) {
    if (!supabase || !userId) return;

    try {
      await supabase.from("consumo_ia").insert({
        user_id: userId,
        id_conversa: idConversa,
        provedor: resposta.provedor,
        modelo: resposta.modelo,
        operacao,
        tokens_entrada: resposta.tokensEntrada || 0,
        tokens_saida: resposta.tokensSaida || 0,
        tokens_total: resposta.tokensTotal || 0,
        custo_estimado: resposta.custoEstimado || 0,
        latencia_ms: resposta.latenciaMs || 0,
        sucesso: resposta.ok,
        erro: resposta.ok ? null : resposta.erro?.slice(0, 300),
        foi_fallback: foiFallback,
      });
    } catch (e) {
      // Falha de log não pode derrubar a resposta
      log.alerta(`[Consumo IA] Erro ao gravar telemetria: ${e.message}`);
    }
  }

  async function executarComFallback({
    metodo, // 'gerarJson' | 'gerarTexto'
    prompt,
    sistema,
    temperatura,
    modelo = null,
    maxTokens = 800,
    timeoutMs = 15_000,
    operacao,
    idConversa = null,
  }) {
    const p1 = provedores[primarioAtual] || provedores.ollama;
    let resp = await p1[metodo]({ prompt, sistema, temperatura, modelo, maxTokens, timeoutMs });

    await gravarConsumo({ resposta: resp, operacao, idConversa, foiFallback: false });
    registrarUltimo(resp, false);

    if (resp.ok) {
      return resp;
    }

    // Avalia se o erro permite fallback inteligente (cadeia: secundário configurado -> demais ativos -> Ollama local)
    if (podeFazerFallback(resp)) {
      const cadeia = montarCadeiaFallback(primarioAtual);
      for (const nomeFallback of cadeia) {
        const p2 = provedores[nomeFallback];
        if (!p2) continue;

        log.alerta(
          `[IA Fallback] ${p1.nome} falhou (${resp.erro}). Alternando para ${nomeFallback}...`
        );

        // Se o fallback for de outro ecossistema (ex: Ollama), não envia o nome do modelo de nuvem
        const modeloFallback = p2.nome === p1.nome ? modelo : null;
        const respFallback = await p2[metodo]({
          prompt,
          sistema,
          temperatura,
          modelo: modeloFallback,
          maxTokens,
          timeoutMs,
        });
        await gravarConsumo({
          resposta: respFallback,
          operacao,
          idConversa,
          foiFallback: true,
        });

        if (respFallback.ok) {
          registrarUltimo(respFallback, true);
          log.info(`[IA Fallback] Resposta recuperada com sucesso via ${p2.nome}.`);
          return respFallback;
        }
        registrarUltimo(respFallback, true);
        resp = respFallback;
      }
    }

    return resp;
  }

  return {
    obterProvedor(nome) {
      return provedores[nome] || null;
    },

    definirProvedor(nome, adaptador) {
      if (nome && adaptador) {
        provedores[nome] = adaptador;
        primarioAtual = determinarPrimario();
        secundarioAtual = determinarSecundario(primarioAtual);
      }
    },

    conectarBanco({ supabase: sb, userId: uid }) {
      if (sb) supabase = sb;
      if (uid) userId = uid;
    },

    async sincronizarComBanco(sb = supabase, uid = userId) {
      const cliente = sb || supabase;
      const dono = uid || userId;
      if (!cliente || !dono) return;

      try {
        const { data, error } = await cliente
          .from("config_ia")
          .select("provedor_primario, modelo_primario, provedor_secundario, modelo_secundario, fallback_ativo")
          .eq("user_id", dono)
          .maybeSingle();

        if (error || !data) return;

        if (data.provedor_primario && provedores[data.provedor_primario]) {
          primarioAtual = data.provedor_primario;
          if (data.modelo_primario) {
            provedores[data.provedor_primario].modeloPadrao = data.modelo_primario;
          }
        }

        if (data.fallback_ativo === false || data.provedor_secundario === "nenhum") {
          secundarioAtual = null;
        } else if (data.provedor_secundario && provedores[data.provedor_secundario]) {
          secundarioAtual = data.provedor_secundario;
          if (data.modelo_secundario) {
            provedores[data.provedor_secundario].modeloPadrao = data.modelo_secundario;
          }
        }

        log.info(
          `[Gestor IA] Sincronizado com Painel: Primário=${primarioAtual} (${provedores[primarioAtual]?.modeloPadrao}), ` +
          `Secundário=${secundarioAtual ? `${secundarioAtual} (${provedores[secundarioAtual]?.modeloPadrao})` : "Desligado"}`
        );
      } catch (err) {
        log.alerta(`[Gestor IA] Falha ao sincronizar com banco: ${err.message}`);
      }
    },

    configurarProvedores({ primario, secundario }) {
      if (provedores[primario]) primarioAtual = primario;
      if (secundario === "nenhum") secundarioAtual = null;
      else if (provedores[secundario]) secundarioAtual = secundario;
    },

    async pensar({ prompt, sistema, modelo = null, maxTokens = 600, timeoutMs = 12_000, idConversa = null }) {
      const r = await executarComFallback({
        metodo: "gerarJson",
        prompt,
        sistema,
        temperatura: 0.1,
        modelo,
        maxTokens,
        timeoutMs,
        operacao: "pensar",
        idConversa,
      });

      return r.ok ? r.dadosJson || r.texto : null;
    },

    async escrever({ prompt, sistema, temperatura = 0.7, modelo = null, maxTokens = 600, timeoutMs = 15_000, idConversa = null }) {
      const r = await executarComFallback({
        metodo: "gerarTexto",
        prompt,
        sistema,
        temperatura,
        modelo,
        maxTokens,
        timeoutMs,
        operacao: "escrever",
        idConversa,
      });

      return r.ok ? r.texto : null;
    },

    async status() {
      const onlineStatus = {};
      for (const [nome, p] of Object.entries(provedores)) {
        onlineStatus[nome] = {
          configurado: p.estaConfigurado(),
          modeloPadrao: p.modeloPadrao,
        };
      }
      return {
        primario: primarioAtual,
        secundario: secundarioAtual,
        provedores: onlineStatus,
      };
    },

    configurarSessao({ supabase: s, userId: u } = {}) {
      if (s) supabase = s;
      if (u) userId = u;
    },

    obterUltimoResultado() {
      return ultimoResultado;
    },
  };
}
