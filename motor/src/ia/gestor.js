import { GeminiAdaptador } from "./adaptadores/gemini.js";
import { OpenAIAdaptador } from "./adaptadores/openai.js";
import { ClaudeAdaptador } from "./adaptadores/claude.js";
import { GroqAdaptador } from "./adaptadores/groq.js";
import { OllamaAdaptador } from "./adaptadores/ollama.js";
import { OpenRouterAdaptador } from "./adaptadores/openrouter.js";
import { anonimizarParaIaExterna } from "./anonimizador.js";
import { log } from "../log.js";

const PROVEDORES_EXTERNOS = new Set(["openrouter", "gemini", "openai", "claude", "groq"]);
export const ORCAMENTO_GLOBAL_TURNO_MS = Number(process.env.VEZ_ORCAMENTO_IA_MS) || 8_000;
const COOLDOWN_CIRCUITO_MS = 60_000;
const LIMITE_LATENCIA_OLLAMA_MS = 4_500;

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

  // Seleção configurável de modelos por papel (interpretação, redação, contingência)
  let modeloInterpretacao = process.env.VEZ_MODELO_INTERPRETACAO || null;
  let modeloRedacao = process.env.VEZ_MODELO_REDACAO || null;
  let modeloContingencia = process.env.VEZ_MODELO_CONTINGENCIA || null;
  const ollamaNoCaminhoCritico = process.env.VEZ_OLLAMA_CAMINHO_CRITICO === "1";

  // Circuit breaker leve por provedor + controle de cancelamento por conversa/turno
  const circuitos = new Map();
  const turnosEmCurso = new Map();
  const saudeProvedores = new Map();
  let latenciaMediaOllamaMs = 0;

  function obterSaude(nome) {
    if (!saudeProvedores.has(nome)) {
      saudeProvedores.set(nome, { sucessos: 0, falhas: 0, falhas429: 0, falhas503: 0, latenciaMediaMs: 0 });
    }
    return saudeProvedores.get(nome);
  }

  function circuitoAberto(nome) {
    const c = circuitos.get(nome);
    if (!c) return false;
    if (c.abertoAte && Date.now() < c.abertoAte) return true;
    if (c.abertoAte && Date.now() >= c.abertoAte) {
      circuitos.delete(nome);
    }
    return false;
  }

  function registrarFalhaCircuito(nome, resp) {
    const status = Number(resp?.codigoStatus || 0);
    const s = obterSaude(nome);
    s.falhas += 1;
    if (status === 429) s.falhas429 += 1;
    if (status === 503) s.falhas503 += 1;

    // 401/402/403 abrem imediatamente (evita desperdício de tempo em chave inválida/sem saldo)
    if (status === 401 || status === 402 || status === 403) {
      circuitos.set(nome, { falhas: 99, abertoAte: Date.now() + 10 * 60_000, motivo: `http_${status}` });
      return;
    }
    const c = circuitos.get(nome) || { falhas: 0, abertoAte: 0, motivo: null };
    c.falhas += 1;
    // 429/503 abrem cooldown curto (20s) após 2 falhas consecutivas para evitar travar turnos
    if ((status === 429 || status === 503) && c.falhas >= 2) {
      c.abertoAte = Date.now() + 20_000;
      c.motivo = `http_${status}_cooldown`;
    } else if (c.falhas >= 3) {
      c.abertoAte = Date.now() + COOLDOWN_CIRCUITO_MS;
      c.motivo = `falhas_consecutivas_${c.falhas}`;
    }
    circuitos.set(nome, c);
  }

  function registrarSucessoCircuito(nome, latenciaMs = 0) {
    circuitos.delete(nome);
    const s = obterSaude(nome);
    s.sucessos += 1;
    if (latenciaMs > 0) {
      s.latenciaMediaMs = s.latenciaMediaMs === 0 ? latenciaMs : Math.round(s.latenciaMediaMs * 0.7 + latenciaMs * 0.3);
    }
    if (nome === "ollama" && latenciaMs > 0) {
      latenciaMediaOllamaMs =
        latenciaMediaOllamaMs === 0 ? latenciaMs : Math.round(latenciaMediaOllamaMs * 0.7 + latenciaMs * 0.3);
    }
  }

  function cancelarTurnoAnterior(chaveTurno) {
    if (!chaveTurno) return;
    const prev = turnosEmCurso.get(chaveTurno);
    if (prev) {
      try { prev.abort(); } catch {}
      turnosEmCurso.delete(chaveTurno);
    }
  }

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
    timeoutMs = ORCAMENTO_GLOBAL_TURNO_MS,
    orcamentoMs = null,
    operacao,
    idConversa = null,
    chaveTurno = null,
    provedorForcado = null,
  }) {
    const tInicioTurno = Date.now();
    const orcamentoEfetivo = Math.min(Number(orcamentoMs ?? timeoutMs) || ORCAMENTO_GLOBAL_TURNO_MS, ORCAMENTO_GLOBAL_TURNO_MS);
    const deadline = tInicioTurno + orcamentoEfetivo;

    // Cancela requisição obsoleta da mesma conversa se um novo turno chegou
    const chaveCtrl = chaveTurno || idConversa;
    if (chaveCtrl) cancelarTurnoAnterior(chaveCtrl);
    const controller = new AbortController();
    if (chaveCtrl) turnosEmCurso.set(chaveCtrl, controller);

    const restanteMs = () => Math.max(0, deadline - Date.now());

    // Define modelo por papel quando não passado explicitamente
    const modeloPapel =
      modelo ??
      (operacao === "pensar" ? modeloInterpretacao : operacao === "escrever" ? modeloRedacao : null);

    // Monta ordem de tentativa respeitando circuit breaker e guarda de Ollama lento no caminho crítico
    const ordem = provedorForcado
      ? [provedorForcado]
      : [primarioAtual, ...montarCadeiaFallback(primarioAtual)];

    const temNuvemAtiva = ordem.some((n) => n !== "ollama" && provedores[n]?.estaConfigurado?.() && !circuitoAberto(n));

    let resp = null;
    let tentouAlgum = false;

    try {
      for (const nomeProv of ordem) {
        if (controller.signal.aborted) {
          resp = { ok: false, provedor: nomeProv, modelo: null, erro: "turno_cancelado_obsoleto", latenciaMs: Date.now() - tInicioTurno };
          break;
        }
        const sobrou = restanteMs();
        if (sobrou < 350) {
          if (!resp) {
            resp = { ok: false, provedor: nomeProv, modelo: null, erro: "orcamento_latencia_esgotado", latenciaMs: Date.now() - tInicioTurno };
          }
          break;
        }

        const p = provedores[nomeProv];
        if (!p) continue;
        if (circuitoAberto(nomeProv) && !provedorForcado) {
          continue;
        }
        // Não usa Ollama no caminho crítico quando há nuvem ativa ou quando ele está lento demais na CPU
        if (
          nomeProv === "ollama" &&
          !provedorForcado &&
          !(ollamaNoCaminhoCritico || process.env.VEZ_OLLAMA_CAMINHO_CRITICO === "1") &&
          (temNuvemAtiva || latenciaMediaOllamaMs > LIMITE_LATENCIA_OLLAMA_MS)
        ) {
          continue;
        }

        const ehFallback = tentouAlgum;
        tentouAlgum = true;

        // Anonimização obrigatória antes de enviar a qualquer provedor externo
        const ehExterno = PROVEDORES_EXTERNOS.has(nomeProv);
        const promptSeguro = ehExterno ? anonimizarParaIaExterna(prompt).texto : prompt;
        const sistemaSeguro = ehExterno && sistema ? anonimizarParaIaExterna(sistema).texto : sistema;

        const modeloUsado = ehFallback ? (modeloContingencia && nomeProv === primarioAtual ? modeloContingencia : null) : (nomeProv === primarioAtual ? modeloPapel : null);

        if (ehFallback && resp) {
          log.alerta(`[IA Fallback] ${resp.provedor} falhou (${resp.erro}). Alternando para ${nomeProv} (restam ${sobrou}ms)...`);
        }

        const idxAtual = ordem.indexOf(nomeProv);
        const temProximo = idxAtual >= 0 && idxAtual < ordem.length - 1;
        // Reserva espaço dentro do orçamento global (8s) para que o fallback consiga responder
        const timeoutTentativa = temProximo
          ? Math.max(400, Math.min(sobrou, Math.floor(orcamentoEfetivo * 0.55)))
          : sobrou;

        const r = await p[metodo]({
          prompt: promptSeguro,
          sistema: sistemaSeguro,
          temperatura,
          modelo: modeloUsado,
          maxTokens,
          timeoutMs: timeoutTentativa,
          signal: controller.signal,
        });

        await gravarConsumo({ resposta: r, operacao, idConversa, foiFallback: ehFallback });
        registrarUltimo(r, ehFallback);

        if (r?.ok) {
          registrarSucessoCircuito(nomeProv, r.latenciaMs || 0);
          if (ehFallback) {
            log.info(`[IA Fallback] Resposta recuperada com sucesso via ${p.nome}.`);
          }
          return r;
        }

        registrarFalhaCircuito(nomeProv, r);
        resp = r;

        if (!podeFazerFallback(r)) {
          break;
        }
      }
    } finally {
      if (chaveCtrl && turnosEmCurso.get(chaveCtrl) === controller) {
        turnosEmCurso.delete(chaveCtrl);
      }
    }

    return resp || { ok: false, provedor: "nenhum", modelo: null, erro: "nenhum_provedor_disponivel_no_orcamento", latenciaMs: Date.now() - tInicioTurno };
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

    configurarModelos({ interpretacao, redacao, contingencia } = {}) {
      if (interpretacao !== undefined) modeloInterpretacao = interpretacao;
      if (redacao !== undefined) modeloRedacao = redacao;
      if (contingencia !== undefined) modeloContingencia = contingencia;
    },

    cancelarTurnoAnterior,

    async compararModelos({ conversas = [], candidatos = [] } = {}) {
      const resultados = [];
      for (const cand of candidatos) {
        const nomeProv = cand.provedor;
        const modeloCand = cand.modelo || null;
        const itens = [];
        for (const conv of conversas) {
          const t0 = Date.now();
          const r = await executarComFallback({
            metodo: "gerarTexto",
            prompt: conv.prompt,
            sistema: conv.sistema,
            temperatura: 0.4,
            modelo: modeloCand,
            maxTokens: 200,
            orcamentoMs: cand.orcamentoMs ?? 8_000,
            operacao: "comparacao",
            provedorForcado: nomeProv,
          });
          itens.push({
            id: conv.id,
            ok: Boolean(r?.ok),
            provedor: nomeProv,
            modelo: r?.modelo || modeloCand,
            latenciaMs: Date.now() - t0,
            resposta: r?.ok ? r.texto : null,
            erro: r?.ok ? null : r?.erro,
          });
        }
        resultados.push({ provedor: nomeProv, modelo: modeloCand, itens });
      }
      return resultados;
    },

    async pensar({ prompt, sistema, modelo = null, maxTokens = 600, timeoutMs = ORCAMENTO_GLOBAL_TURNO_MS, orcamentoMs = null, idConversa = null, chaveTurno = null }) {
      const r = await executarComFallback({
        metodo: "gerarJson",
        prompt,
        sistema,
        temperatura: 0.1,
        modelo,
        maxTokens,
        timeoutMs,
        orcamentoMs,
        operacao: "pensar",
        idConversa,
        chaveTurno,
      });

      return r.ok ? r.dadosJson || r.texto : null;
    },

    async escrever({ prompt, sistema, temperatura = 0.7, modelo = null, maxTokens = 600, timeoutMs = ORCAMENTO_GLOBAL_TURNO_MS, orcamentoMs = null, idConversa = null, chaveTurno = null }) {
      const r = await executarComFallback({
        metodo: "gerarTexto",
        prompt,
        sistema,
        temperatura,
        modelo,
        maxTokens,
        timeoutMs,
        orcamentoMs,
        operacao: "escrever",
        idConversa,
        chaveTurno,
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
        modelos: {
          interpretacao: modeloInterpretacao,
          redacao: modeloRedacao,
          contingencia: modeloContingencia,
        },
        ollamaNoCaminhoCritico,
        latenciaMediaOllamaMs,
        circuitosAbertos: Array.from(circuitos.entries())
          .filter(([, c]) => c.abertoAte > Date.now())
          .map(([nome, c]) => ({ nome, motivo: c.motivo, ate: new Date(c.abertoAte).toISOString() })),
        telemetria: Object.fromEntries(saudeProvedores.entries()),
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
