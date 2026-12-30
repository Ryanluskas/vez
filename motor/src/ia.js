import { gerar as gerarNoOllama, gerarJson as gerarJsonNoOllama } from "./ollama.js";
import { gerarNoGroq, groqConfigurado, modeloDoGroq } from "./groq.js";
import { modeloEmUso as modeloLocal } from "./ollama.js";
import { disjuntores, saudeDosServicos } from "./resiliencia.js";
import { criarGestorIA } from "./ia/gestor.js";
import { log } from "./log.js";

export const gestorMultiprovedor = criarGestorIA();
let sessaoLegado = null;
let desabilitarModeloLegado = false;
export function configurarSessaoIA({ supabase, userId, desabilitarLegado = false } = {}) {
  sessaoLegado = supabase && userId ? { supabase, userId } : null;
  desabilitarModeloLegado = desabilitarLegado;
  gestorMultiprovedor.configurarSessao?.({ supabase, userId });
}
export { criarGestorIA };

async function medirLegado(provedor, modelo, operacao, foiFallback, executar) {
  const sessao = sessaoLegado;
  const inicio = performance.now();
  let sucesso = false;
  try {
    const resposta = await executar();
    sucesso = resposta != null;
    return resposta;
  } finally {
    if (sessao) {
      try {
        await sessao.supabase.from("consumo_ia").insert({ user_id: sessao.userId, provedor, modelo, operacao,
          sucesso, foi_fallback: foiFallback, latencia_ms: Math.round(performance.now() - inicio) });
      } catch (e) { log.alerta(`[Consumo IA] Falha ao registrar chamada ${operacao}: ${e?.code ?? "indisponível"}`); }
    }
  }
}

/*
  ============================================================================
  QUEM PENSA E QUEM ESCREVE

  Dois papéis, dois modelos, e o resto do código não sabe o nome de nenhum
  dos dois — troca por variável de ambiente sem tocar na lógica.

    pensar()   — classificar, extrair fato, decidir. Rápido e barato.
                 Roda LOCAL: essas chamadas veem a mensagem crua do cliente,
                 inclusive quando ela fala de dinheiro.

    escrever() — redigir a mensagem que o cliente lê. Qualidade importa,
                 porque em modo autônomo isso sai sem ninguém ler antes.
                 Usa o modelo grande quando houver; cai no local se não.

  NENHUM DOS DOIS É FONTE DE VERDADE PARA NÚMERO. Valor, parcela, saldo,
  margem, juros e simulação vêm do consultor ou do banco de dados — a IA
  decide COMO responder, nunca QUAL é o dado. Isso é garantido fora daqui,
  em gatilhos.js (corta antes) e numeros.js (confere depois).

  SOBRE CAIR E VOLTAR

  As duas chamadas passam por disjuntor. Enquanto o serviço responde, a
  falha isolada é retentada com espera crescente — pisco de rede não pode
  virar pendência. Depois de quatro fracassos seguidos o disjuntor abre e
  a chamada nem sai: devolve null na hora.

  Isso é melhor do que insistir. Com o Ollama desligado, insistir faria
  cada mensagem esperar três tentativas antes de ir pra fila, e o cliente
  esperaria meio minuto por uma resposta que nunca vem. Com o disjuntor
  aberto, ela vai pra fila na hora e o consultor atende.

  Null aqui NUNCA vira resposta chutada. Vira pendência.
  ============================================================================
*/

export function ondeCadaCoisaRoda() {
  const provedorOpenRouter = gestorMultiprovedor.obterProvedor("openrouter");
  const provedorGemini = gestorMultiprovedor.obterProvedor("gemini");
  let escreve = `${modeloLocal} (local)`;
  let pensa = `${modeloLocal} (local)`;

  if (provedorOpenRouter?.estaConfigurado()) {
    escreve = `OpenRouter (${provedorOpenRouter.modeloPadrao})`;
    pensa = `OpenRouter (${provedorOpenRouter.modeloPadrao}) com fallback local`;
  } else if (provedorGemini?.estaConfigurado()) {
    escreve = `Gemini (${provedorGemini.modeloPadrao})`;
  } else if (groqConfigurado) {
    escreve = `${modeloDoGroq} (Groq)`;
  }

  if (!provedorOpenRouter?.estaConfigurado() && groqConfigurado) {
    pensa = `${modeloLocal} (com fallback Groq)`;
  }

  return {
    pensa,
    escreve,
    temModeloGrande: Boolean(provedorOpenRouter?.estaConfigurado()) || groqConfigurado || Boolean(provedorGemini?.estaConfigurado()),
    saude: saudeDosServicos(),
  };
}

/*
  O Ollama e o Groq devolvem null em vez de estourar — decisão deles, e
  boa. Mas retry e disjuntor precisam enxergar a falha, então aqui o null
  vira exceção por um instante e volta a ser null lá fora.
*/
function exigir(valor, oQue) {
  if (valor === null || valor === undefined) throw new Error(`${oQue} não respondeu`);
  return valor;
}

/*
  Pensar — interpretação estruturada e classificação.
  Quando OpenRouter está configurado, ele opera como Gateway Central de IA com
  fallback automático para o Ollama local independente.
*/
export async function pensar({ prompt, sistema, modelo = null }) {
  if (desabilitarModeloLegado) return null;
  const provedorOpenRouter = gestorMultiprovedor.obterProvedor("openrouter");

  // Se OpenRouter está configurado como gateway central, o gestorMultiprovedor já executa
  // o primário (OpenRouter) e o fallback independente (Ollama). Não reexecuta em cascata.
  if (provedorOpenRouter?.estaConfigurado()) {
    try {
      const rMulti = await gestorMultiprovedor.pensar({ prompt, sistema, modelo });
      if (rMulti) {
        return typeof rMulti === "object" ? rMulti : JSON.parse(rMulti);
      }
    } catch {}
    return null;
  }

  // 1. Tenta o modelo local (Ollama) se o disjuntor estiver normal
  if (disjuntores.ollama.aberto === false) {
    try {
      const r = await disjuntores.ollama.rodar(
        async () => exigir(await medirLegado("ollama", modeloLocal, "pensar", false, () => gerarJsonNoOllama({ prompt, sistema })), "Ollama"),
        { tentativas: 1 }
      );
      if (r.ok && r.valor) return r.valor;
    } catch {}
  }

  // 2. Se o local não responder, utiliza o Gestor Multiprovedor (Groq / Gemini / Cloud)
  if (gestorMultiprovedor) {
    try {
      const rMulti = await gestorMultiprovedor.pensar({ prompt, sistema, modelo });
      if (rMulti) {
        return typeof rMulti === "object" ? rMulti : JSON.parse(rMulti);
      }
    } catch {}
  }

  // 3. Fallback no Groq direto se configurado
  if (groqConfigurado) {
    try {
      const naNuvem = await disjuntores.groq.rodar(
        async () => exigir(await medirLegado("groq", modeloDoGroq, "pensar", true, () => gerarNoGroq({ prompt, sistema, json: true, temperatura: 0.1 })), "Groq"),
        { tentativas: 1 }
      );

      if (naNuvem.ok && naNuvem.valor) {
        return typeof naNuvem.valor === "object" ? naNuvem.valor : JSON.parse(naNuvem.valor);
      }
    } catch {}
  }

  // Null vira pendência segura na fila. Nunca inventa.
  return null;
}

/*
  Redação. Tenta provedores modernos (OpenRouter/Gemini/Claude/OpenAI); se não, tenta o
  Groq; se falhar por qualquer motivo — sem chave, cota, rede, timeout,
  disjuntor aberto — cai no local em vez de deixar o cliente sem resposta.
  Degradar é melhor que travar.
*/
export async function escrever({ prompt, sistema, temperatura = 0.7, modelo = null }) {
  if (desabilitarModeloLegado) return null;
  const provedorOpenRouter = gestorMultiprovedor.obterProvedor("openrouter");
  const provedorGemini = gestorMultiprovedor.obterProvedor("gemini");
  const provedorOpenai = gestorMultiprovedor.obterProvedor("openai");
  const provedorClaude = gestorMultiprovedor.obterProvedor("claude");

  if (provedorOpenRouter?.estaConfigurado()) {
    const textoGerado = await gestorMultiprovedor.escrever({ prompt, sistema, temperatura, modelo });
    return textoGerado || null;
  }

  if (
    provedorGemini?.estaConfigurado() ||
    provedorOpenai?.estaConfigurado() ||
    provedorClaude?.estaConfigurado()
  ) {
    const textoGerado = await gestorMultiprovedor.escrever({ prompt, sistema, temperatura, modelo });
    if (textoGerado) return textoGerado;
  }

  const tentouNuvem = Boolean(provedorGemini?.estaConfigurado() || provedorOpenai?.estaConfigurado() || provedorClaude?.estaConfigurado());
  if (groqConfigurado) {
    const r = await disjuntores.groq.rodar(
      async () => exigir(await medirLegado("groq", modeloDoGroq, "escrever", tentouNuvem, () => gerarNoGroq({ prompt, sistema, temperatura })), "Groq"),
      { tentativas: 2 }
    );

    if (r.ok) return r.valor;
    log.alerta(
      r.aberto
        ? "Groq fora do ar; escrevendo com o modelo local."
        : "Escrevendo com o modelo local desta vez."
    );
  }

  const local = await disjuntores.ollama.rodar(
    async () => exigir(await medirLegado("ollama", modeloLocal, "escrever", tentouNuvem || groqConfigurado, () => gerarNoOllama({ prompt, sistema, temperatura })), "Ollama"),
    { tentativas: 1 }
  );

  // Os dois fora: quem chamou manda pra fila. Nunca inventa.
  return local.ok ? local.valor : null;
}
