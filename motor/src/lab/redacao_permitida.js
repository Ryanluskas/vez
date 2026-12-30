const MODOS = new Set(["automatico", "ia", "deterministico", "comparacao"]);
const MODELO_LOCAL = "qwen2.5:1.5b";
const PRINCIPAL = "nvidia/nemotron-3.5-super-vl:free";
const CONTINGENCIA = "particle-ai/particle-1:free";
export const ORCAMENTO_TURNO_IA_MS = 5_000;
export const LIMITE_TURNO_IA_MS = 8_000;

const FINALIDADES = {
  saudacao: "Cumprimente e convide a pessoa a contar como podemos ajudar.",
  esclarecimento: "Reconheça que a explicação anterior pode ter deixado dúvidas.",
  retorno: "Acolha o pedido de retorno, sem informar a situação do atendimento.",
  objecao: "Reconheça a preocupação, sem responder à questão comercial.",
  verificacao: "Mostre que ouviu a dúvida, sem anunciar nenhuma ação nem prometer retorno.",
};
const TONS = {
  neutro: "natural e direto", informal: "informal e cordial", formal: "respeitoso e direto",
  impaciente: "especialmente conciso", desconfiado: "respeitoso, sem minimizar a preocupação",
  inseguro: "calmo e acolhedor", confuso: "claro e simples", objetivo: "breve e direto",
};
const TEMAS = {
  confianca: "cautela antes de seguir", entendimento: "entender melhor a explicação",
  refletir: "avaliar com calma", custo: "preocupação com as condições", privacidade: "cautela com a privacidade",
};
const VOCABULARIO = new Set(`a achar agora ainda ajuda ajudar algo alguma algum aqui assim atenção bom boa calma calmo caso clareza claro clara talvez
  com como compreendo compreender compreensão conversar conversa contar continuar coisas cuidado da dar de deixar depois dessa desse detalhes diga dizer disso do dúvida dúvidas e é
  essa esse esta está estamos estou estar bem eu explicar explicação explicarmos faz falar fique fica ficou foi gentileza gente gostaria haver ir isso já juntos juntas
  mais me melhor mensagem mesmo minha meu momento muito na não nas nesse nessa no nós nossa nosso novas novos o olá oi onde obrigado obrigada ouvir ouvi outra outro para parceria
  parte passo pelo pela pelas pelos pensar perceber pergunte pergunta perguntas pode podemos posso precisa precisar preferir primeiro próxima próximo por porque preocupação preocupações
  qual quais quando quero que respeito responder resposta rever retomar saber se segue seguir sem sentido seja ser seu seus sim sobre sua suas tenha tem tempo ter te tô tudo uma um vamos
  vale ver veja venha verdade vontade você vocês à ao também totalmente tranquilo tranquila ajuda ajudar entendo entender entendi faz sentido importante começar começaríamos trouxe
  tarde noite dia opa confuso confusa insegurança preocupação receio hesitação compreensível razoável tranquilidade desculpa perdão desculpe desculpas complicado difícil certeza
  agradeço agradecer acolher atenção disposição explicar explico esclarecimento esclarecer esclareço esclarecermos esclarecê claro claramente juntos resumir qual ponto pontos contar
  exatamente primeiro assunto assuntos pressa direto direta diretos objetivamente passo repassar retome repetir repetiríamos novo nova repita ouviu ouvi obrigado obrigada informada
  hoje conta ajudo ajudá lo la los las ajudá-lo ajudá-la ajudá-los ajudá-las apoio ouvir entender explicar esclareça tranquilo tranquila poxa olhe podemos vamos respeitar normal
  natural plenamente mesmo confiante pedir falar diga conta conte combinado`.split(/\s+/));

export function modoRedacaoLab(valor) {
  return MODOS.has(valor) ? valor : null;
}

function promptDe({ finalidade, tom, tema, reiterada, fragmentada }) {
  if (!Object.hasOwn(FINALIDADES, finalidade)) return null;
  const tomSeguro = Object.hasOwn(TONS, tom) ? TONS[tom] : TONS.neutro;
  const temaSeguro = Object.hasOwn(TEMAS, tema) ? TEMAS[tema] : "dúvida geral";
  return ["Escreva apenas uma ou duas frases curtas em português brasileiro para um chat de atendimento.",
    FINALIDADES[finalidade], `Tom: ${tomSeguro}. Contexto abstrato: ${temaSeguro}.`,
    reiterada === true ? "A dúvida já apareceu antes. Reconheça isso com paciência." : "",
    fragmentada === true ? "A pessoa se expressou em fragmentos. Mantenha a resposta simples." : "",
    "Até dezoito palavras. Sem nome, números, valor, prazo, documento, pedido de dados, promessa ou afirmação sobre o serviço.",
    finalidade === "saudacao" ? "Comece com Olá, Oi, Bom dia, Boa tarde ou Boa noite. Inclua ajudar ou convide a falar." : "Reconheça a dúvida ou a preocupação diretamente. Use vocabulário simples.",
    "Use somente pontuação simples, sem aspas, listas ou formatação."].filter(Boolean).join("\n");
}

function acolhimentoSeguro(texto, finalidade) {
  const frase = typeof texto === "string" ? texto.trim().replace(/^["“](.+)["”]$/u, "$1") : "";
  if (!/^[\p{L} ,-]+[\p{L} ,.!?-]*$/u.test(frase) || frase.length > 145) return null;
  const palavras = frase.toLowerCase().match(/\p{L}+(?:-\p{L}+)?/gu) ?? [];
  if (palavras.length < 4 || palavras.length > 18 || palavras.some((p) => !VOCABULARIO.has(p))) return null;
  const normalizada = palavras.join(" ");
  if (/\b(?:não precisa|sem dúvida|verdade|diga seu|diga sua|contar seu|contar sua|seu caso|seus detalhes|suas informações|sua conta|sua senha)\b/u.test(normalizada)) return null;
  const cumprimento = /^(?:oi|olá|bom dia|boa tarde|boa noite)(?: |$)/u.test(normalizada);
  if (finalidade === "saudacao" && (!cumprimento || !palavras.some((p) => /^(?:ajud|cont|fal|dúvida)/u.test(p)))) return null;
  if (finalidade !== "saudacao" && cumprimento) return null;
  return /[.!?]$/.test(frase) ? frase : `${frase}.`;
}

function esperaIndicada(resposta) {
  const agora = Date.now();
  const retry = resposta.headers.get("retry-after")?.trim() ?? "";
  const reset = resposta.headers.get("x-ratelimit-reset")?.trim() ?? "";
  const absoluto = /^\d{10,13}$/.test(reset) ? Number(reset) * (reset.length === 10 ? 1_000 : 1) : Date.parse(reset);
  const escalas = { ms: 1, s: 1_000, m: 60_000, h: 3_600_000 };
  const duracoes = ["x-ratelimit-reset-requests", "x-ratelimit-reset-tokens"].map((nome) =>
    Array.from((resposta.headers.get(nome) ?? "").matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h)/g))
      .reduce((ms, [, valor, unidade]) => ms + Number(valor) * escalas[unidade], 0));
  const indicado = Math.max(0, (/^\d+$/.test(retry) ? Number(retry) * 1_000 : Date.parse(retry) - agora) || 0,
    absoluto - agora || 0, ...duracoes);
  return indicado > 0 ? Math.max(indicado, 1_000) : 60_000;
}

async function inferir({ provedor, modelo }, prompt, chave, buscar, limite, cancelar, progresso) {
  const remoto = provedor === "openrouter";
  const inicio = performance.now();
  const tentativa = { provedor, modelo, tempoMs: 0, sucesso: false, motivo: "" };
  const prazo = AbortSignal.timeout(Math.max(1, Math.floor(limite)));
  const sinal = cancelar ? AbortSignal.any([prazo, cancelar]) : prazo;
  let aoAbortar;
  try {
    if (remoto && (!modelo.endsWith(":free") || !chave)) throw new Error("Configuração gratuita indisponível.");
    sinal.throwIfAborted();
    const abortou = new Promise((_, reject) => {
      aoAbortar = () => reject(sinal.reason);
      sinal.addEventListener("abort", aoAbortar, { once: true });
    });
    const { resposta, dados } = await Promise.race([abortou, (async () => {
      progresso?.("aguardando_provedor", { provedor, modelo });
      const resposta = await buscar(remoto ? "https://openrouter.ai/api/v1/chat/completions" : "http://127.0.0.1:11434/api/generate", {
        method: "POST", redirect: "error", signal: sinal,
        headers: { "Content-Type": "application/json", ...(remoto && { Authorization: `Bearer ${chave}` }) },
        body: JSON.stringify(remoto ? {
          model: modelo, messages: [{ role: "user", content: prompt }], max_tokens: 480, temperature: 0.45,
          ...(modelo === PRINCIPAL && { reasoning: { enabled: false, exclude: true } }),
          provider: { max_price: { prompt: 0, completion: 0, request: 0 } },
        } : { model: modelo, prompt, stream: false, options: { num_ctx: 512, num_predict: 32, temperature: 0.35 } }),
      });
      sinal.throwIfAborted();
      tentativa.status = resposta.status;
      if ([429, 503].includes(resposta.status)) tentativa.recuperacaoMs = esperaIndicada(resposta);
      return { resposta, dados: await resposta.json().catch((erro) => {
        if (resposta.ok) throw erro;
        return null;
      }) };
    })()]);
    sinal.throwIfAborted();
    if (!resposta.ok) {
      tentativa.motivo = `HTTP ${resposta.status}`;
      const detalhes = dados?.error?.metadata;
      const limiteDoModelo = Boolean(detalhes?.provider_name) ||
        ["upstream_provider_shared_pool", "openrouter_guardrail_rate_limit"].includes(detalhes?.limit_source);
      return { tentativa, limiteDoModelo };
    }
    progresso?.("gerando_resposta", { provedor, modelo });
    const relatado = typeof dados.model === "string" ? dados.model : "";
    if (relatado !== modelo) {
      tentativa.motivo = "O provedor não confirmou o modelo solicitado.";
      return { tentativa };
    }
    if (remoto && dados.choices?.[0]?.finish_reason === "length") {
      tentativa.motivo = "O modelo esgotou o orçamento antes de concluir a redação.";
      return { tentativa };
    }
    return { tentativa, texto: remoto ? dados.choices?.[0]?.message?.content : dados.response };
  } catch (erro) {
    tentativa.motivo = ["TimeoutError", "AbortError"].includes(erro?.name) ? "Tempo limite do provedor" : "Interface do provedor indisponível";
    return { tentativa };
  } finally {
    if (aoAbortar) sinal.removeEventListener("abort", aoAbortar);
    tentativa.tempoMs = Math.round(performance.now() - inicio);
  }
}

export function criarRedatorPermitido({ chave, buscar = globalThis.fetch, tempoReal = false, tempoMaxMs = ORCAMENTO_TURNO_IA_MS, pausaOpenRouterAte } = {}) {
  const modelos = [
    ...(chave ? [{ provedor: "openrouter", modelo: PRINCIPAL }, { provedor: "openrouter", modelo: CONTINGENCIA }] : []),
    ...(!tempoReal ? [{ provedor: "ollama", modelo: MODELO_LOCAL }] : []),
  ];
  const circuitos = new Map();
  const pausaInicialMs = Date.parse(pausaOpenRouterAte ?? "") - Date.now();
  if (tempoReal && pausaInicialMs > 0) circuitos.set("openrouter", {
    ate: performance.now() + pausaInicialMs, motivo: "Provedor em pausa até a recuperação informada pelo OpenRouter.",
  });
  const sondagens = new Set();
  return async function redigir({ plano, textoOriginal = "", modo, restanteMs, cancelar, progresso }) {
    if (!modoRedacaoLab(modo) || !plano) return null;
    const base = { fonte: "template", provedor: null, modelo: null, tempoIaMs: 0, tentativas: [] };
    if (modo === "deterministico") return { ...base, motivo: "Modo somente determinístico." };
    if (modo === "automatico" && plano.finalidade === "retorno") return { ...base, motivo: "Confirmação breve com template do motor." };
    const prompt = promptDe(plano);
    if (!prompt) return null;
    const inicio = performance.now();
    const orcamento = Math.max(0, Math.min(LIMITE_TURNO_IA_MS, tempoMaxMs, restanteMs ?? Infinity));
    const comparar = modo === "comparacao";
    const executar = async (alvo, ordem) => {
      const agora = performance.now();
      const disponivel = orcamento - (agora - inicio);
      const bloqueado = [circuitos.get(alvo.provedor), circuitos.get(alvo.modelo)].find((c) => c?.ate > agora);
      const ignorar = (motivo) => ({ tentativa: { ...alvo, tempoMs: 0, sucesso: false, ignorada: true, motivo } });
      if (bloqueado) return ignorar(bloqueado.motivo);
      if (disponivel < 25 || cancelar?.aborted) return ignorar("Orçamento de IA do turno esgotado.");
      const sondar = [alvo.provedor, alvo.modelo].filter((chave) => circuitos.has(chave));
      if (sondar.some((chave) => sondagens.has(chave))) return ignorar("Recuperação do provedor em verificação.");
      for (const chave of sondar) sondagens.add(chave);
      if (ordem > 0 && !comparar) progresso?.("contingencia", alvo);
      progresso?.("consultando_modelo", alvo);
      let conclusao;
      try {
        conclusao = await inferir(alvo, prompt, chave, buscar, Math.min(disponivel, tempoReal && !comparar ? 2_750 : disponivel), cancelar, progresso);
      } finally {
        for (const chave of sondar) sondagens.delete(chave);
      }
      const { tentativa, texto, limiteDoModelo } = conclusao;
      const abrir = (chave, tempoMs, motivo) => {
        const ate = performance.now() + tempoMs;
        if ((circuitos.get(chave)?.ate ?? 0) < ate) circuitos.set(chave, { ate, motivo });
      };
      if ([401, 403].includes(tentativa.status)) abrir(alvo.provedor, Infinity, "Autenticação rejeitada. Provedor suspenso até corrigir a configuração.");
      else if (tentativa.status === 429) abrir(tempoReal && !limiteDoModelo ? alvo.provedor : alvo.modelo,
        tentativa.recuperacaoMs, "Provedor em pausa após HTTP 429.");
      else if (tentativa.status >= 500 || (!tentativa.status && !cancelar?.aborted)) {
        abrir(alvo.modelo, tentativa.recuperacaoMs ?? 20_000, "Provedor em pausa após falha ou tempo limite.");
      } else if (tentativa.status && tentativa.status < 400) {
        for (const chave of sondar) if (circuitos.get(chave)?.ate <= performance.now()) circuitos.delete(chave);
      }
      const frase = acolhimentoSeguro(texto, plano.finalidade);
      const redacao = frase && (plano.finalidade === "saudacao" || !textoOriginal ? frase : `${frase}\n\n${textoOriginal}`);
      if (!cancelar?.aborted && performance.now() - inicio < orcamento && redacao && redacao.trim() !== textoOriginal.trim()) {
        tentativa.sucesso = true;
        tentativa.motivo = "Redação validada para o plano autorizado.";
        return { tentativa, redacao };
      }
      tentativa.motivo ||= "Sem redação distinta que passasse pela validação.";
      return { tentativa };
    };

    const resultados = comparar ? await Promise.all(modelos.slice(0, 2).map(executar)) : [];
    if (!comparar) {
      for (const [ordem, alvo] of modelos.entries()) {
        const resultado = await executar(alvo, ordem);
        resultados.push(resultado);
        if (resultado.redacao) break;
      }
    }
    const escolhida = resultados.find((item) => item.redacao);
    const usouContingencia = resultados.indexOf(escolhida) > 0;
    if (!escolhida) progresso?.("contingencia");
    return {
      ...base,
      fonte: escolhida ? "ia_real" : "fallback",
      provedor: escolhida?.tentativa.provedor ?? null,
      modelo: escolhida?.tentativa.modelo ?? null,
      texto: escolhida?.redacao,
      contingencia: usouContingencia,
      tempoIaMs: Math.round(performance.now() - inicio),
      tentativas: resultados.map((r) => r.tentativa),
      comparacao: comparar ? resultados.map((r) => ({ ...r.tentativa, texto: r.redacao, selecionada: r === escolhida })) : undefined,
      motivo: escolhida ? (usouContingencia ? "Redação validada pelo modelo de contingência." : escolhida.tentativa.motivo)
        : resultados.length ? "Sem redação válida dentro do orçamento do turno. Foi usado o texto aprovado pelo motor."
          : "Sem provedor de tempo real configurado. Foi usado o texto aprovado pelo motor.",
    };
  };
}
