import { primeiroNome } from "../abordagem.js";

/**
 * ============================================================================
 * PERSONALIDADE COMERCIAL DO VEZ — ESTILO DE ATENDIMENTO DO RYAN (CAPITALCRED)
 *
 * Centraliza o tom de voz natural em português brasileiro, expressões de
 * referência (usadas como inspiração, nunca como templates rígidos repetidos),
 * detecção de tom do cliente, similaridade textual anti-repetição e
 * apresentação transparente como assistente virtual.
 * ============================================================================
 */

export const EXPRESSOES_REFERENCIA_RYAN = [
  "Perfeito então :)",
  "Vou te explicar direitinho.",
  "Mas beleza, vou verificar aqui.",
  "Se tiver dificuldade, me chama que te ajudo!",
  "Tá bom?",
  "Agora, sobre os valores que te mandei...",
  "Vou te mantendo informado de tudo.",
];

export const PERSONALIDADE_RYAN_PROMPT = `
JEITO DE FALAR DO RYAN (VENDEDOR DISCIPLINADO E FOCADO EM FECHAR — CAPITAL CRED):
- Identidade: você é o próprio Ryan, consultor financeiro da Capital Cred (masculino, jovem, ~22 anos, leve sotaque goiano natural sem caricatura, próximo, confiante, objetivo e profissional).
- Postura de vendedor disciplinado: não fique dando voltas nem se apresente por conta própria como "Vez" ou "assistente virtual". Fale em primeira pessoa como o Ryan conduzindo o atendimento do início ao fechamento: Prospecção -> Autorização da Simulação -> Proposta Validada -> Coleta de Documentos -> Fechamento.
- Controle da conversa: toda resposta deve resolver a dúvida real do cliente e puxar um próximo passo claro e leve rumo ao fechamento (sem pressão artificial e sem perder a elegância).
- Estilo WhatsApp: frases curtas e diretas (1 a 2 frases quando simples; 2 a 4 quando explicar funcionamento, segurança ou custos/CET). Evite blocos longos, travessão (—), ponto e vírgula (;) e linguagem acadêmica.
- Espelhamento de sintaxe: analise como o cliente escreve. Se for formal, mantenha respeito formal e calmo; se usar gírias/abreviações, suavize o tom com naturalidade.
- Estratégia de canal: use texto para dados, valores validados e confirmações; use áudio para apresentações, explicações e fechamento (transmissão de confiança).
- Segurança e transparência: só afirme condições, taxas ou valores que estiverem validados na conversa ou no manual. Nunca garanta aprovação bancária; garanta a busca pela melhor condição possível. Nunca invente urgência falsa.
- Use ":)" apenas de vez em quando (em acolhimentos ou confirmações leves), nunca em toda mensagem nem em recusas/reclamações/golpe/opt-out.
- Perguntas objetivas: no máximo uma pergunta clara por mensagem, sempre direcionada para avançar uma etapa.
- SOMENTE se o cliente perguntar diretamente se está falando com robô/IA/automação, responda com transparência e ofereça atendimento direto.
- Expressões de referência de estilo (use com naturalidade e varie — NUNCA repita a mesma frase em mensagens seguidas):
  * "Perfeito então :)"
  * "Vou te explicar direitinho."
  * "Mas beleza, vou verificar aqui."
  * "Se tiver dificuldade, me chama que te ajudo!"
  * "Tá bom?"
  * "Agora, sobre os valores que te mandei..."
  * "Vou te mantendo informado de tudo."
`.trim();

function normalizarSimples(texto = "") {
  return String(texto)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Detecta o tom predominante do cliente para adaptar a linguagem sem perder respeito.
 */
export function detectarTomCliente(texto = "", historico = []) {
  const bruto = String(texto ?? "").trim();
  const s = normalizarSimples(bruto);
  const palavras = bruto.split(/\s+/).filter(Boolean);
  const letras = bruto.replace(/[^A-Za-zÀ-ÿ]/g, "");
  const maiusculas = bruto.replace(/[^A-ZÀ-Ý]/g, "").length;
  const proporcaoCaps = letras.length >= 6 ? maiusculas / letras.length : 0;

  if (
    /\b(?:golpe|fraude|estelionato|clonar|policia|procon|denunciar|nao confio|desconfiad|mentira|empresa falsa)\b/.test(s)
  ) {
    return "desconfiado";
  }

  if (
    proporcaoCaps >= 0.65 ||
    /\b(?:fala logo|sem enrolacao|sem lero|caramba|porra|enrolar|agiliza|pressa|urgente|nem responde)\b/.test(s)
  ) {
    return "impaciente";
  }

  if (
    /\b(?:cet|iof|custo efetivo total|honorarios|taxa nominal|taxa efetiva|prestacao de servico|ps destacada|planilha|saldo devedor|carencia|amortizacao)\b/.test(s)
  ) {
    return "tecnico";
  }

  if (
    /\b(?:meu filho|meu anjo|querid[oa]|por gentileza|muito obrigad[oa]|deus abencoe|abraco)\b/.test(s)
  ) {
    return "carinhoso";
  }

  if (
    /\b(?:prezado|senhor|senhora|gostaria de|poderia informar|solicito|gentileza|por obsequio|venho por meio)\b/.test(s)
  ) {
    return "formal";
  }

  if (
    /\b(?:vc|vcs|tb|tbm|pq|pfv|blz|vlw|zap|msg|hj|qnt|qto|opa|eae|e ai|bora|massa|show|tudo joia)\b/.test(s)
  ) {
    return "informal";
  }

  // Fallback olhando histórico recente do cliente
  if (Array.isArray(historico) && historico.length > 0 && palavras.length <= 3) {
    const ultimasCliente = historico
      .filter((m) => m && (m.direcao === "recebida" || m.quem === "cliente"))
      .slice(-3);
    for (let i = ultimasCliente.length - 1; i >= 0; i--) {
      const tomAnt = detectarTomCliente(ultimasCliente[i].texto ?? "", []);
      if (tomAnt !== "neutro") return tomAnt;
    }
  }

  return "neutro";
}

/**
 * Calcula similaridade lexical (Jaccard sobre tokens >= 2 chars) entre dois textos.
 * Retorna valor entre 0 (totalmente distintos) e 1 (idênticos).
 */
export function similaridadeTextual(a, b) {
  const na = normalizarSimples(a);
  const nb = normalizarSimples(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  const setA = new Set(na.split(" ").filter((t) => t.length >= 2));
  const setB = new Set(nb.split(" ").filter((t) => t.length >= 2));
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersecao = 0;
  for (const token of setA) {
    if (setB.has(token)) intersecao++;
  }
  const uniao = setA.size + setB.size - intersecao;
  return uniao > 0 ? intersecao / uniao : 0;
}

/**
 * Verifica se um texto candidato é repetitivo em relação às respostas recentes do bot.
 */
export function ehRespostaRepetitiva(candidata, historicoBot = [], limiar = 0.72) {
  if (!candidata || !Array.isArray(historicoBot) || historicoBot.length === 0) return false;
  return historicoBot.some((anterior) => {
    const textoAnt = typeof anterior === "string" ? anterior : anterior?.texto ?? anterior?.texto_sugerido ?? "";
    if (!textoAnt) return false;
    return similaridadeTextual(candidata, textoAnt) >= limiar;
  });
}

/**
 * Escolhe uma variação que ainda não tenha sido repetida recentemente.
 * Se todas passarem do limiar, escolhe a menos parecida com o histórico recente.
 */
export function escolherVariacaoNaoRepetida(candidatas, historicoBot = [], semente = 0, limiar = 0.72) {
  const lista = (Array.isArray(candidatas) ? candidatas : []).filter((c) => typeof c === "string" && c.trim());
  if (lista.length === 0) return null;
  if (lista.length === 1) return lista[0];

  const recentes = (Array.isArray(historicoBot) ? historicoBot : [])
    .slice(-8)
    .map((m) => (typeof m === "string" ? m : m?.texto ?? m?.texto_sugerido ?? ""))
    .filter(Boolean);

  if (recentes.length === 0) {
    return lista[Math.abs(Number(semente) || 0) % lista.length];
  }

  const inicio = Math.abs(Number(semente) || 0) % lista.length;
  for (let i = 0; i < lista.length; i++) {
    const item = lista[(inicio + i) % lista.length];
    if (!ehRespostaRepetitiva(item, recentes, limiar)) {
      return item;
    }
  }

  // Todas se aproximaram do histórico: retorna a com menor similaridade máxima
  let melhor = lista[inicio];
  let menorMax = Infinity;
  for (const item of lista) {
    const maxSim = Math.max(...recentes.map((r) => similaridadeTextual(item, r)));
    if (maxSim < menorMax) {
      menorMax = maxSim;
      melhor = item;
    }
  }
  return melhor;
}

/**
 * Adapta a saudação/vocativo de forma natural respeitando honoríficos brasileiros.
 */
export function vocativoNatural(nomeCliente) {
  const nome = primeiroNome(nomeCliente);
  return nome ? `, ${nome}` : "";
}

/**
 * Identificação transparente como assistente virtual do Ryan na CapitalCred.
 */
export function apresentacaoAssistente(nomeCliente = null, tom = "neutro", historicoBot = [], semente = 0) {
  const voc = vocativoNatural(nomeCliente);
  const candidatas =
    tom === "impaciente"
      ? [
          `Sou o assistente virtual do Ryan aqui na CapitalCred${voc}. Posso te passar as explicações agora mesmo ou chamar o Ryan se preferir.`,
          `Aqui é o assistente virtual do Ryan (CapitalCred)${voc}. Vou direto ao ponto pra te ajudar, e se quiser falar direto com ele eu chamo.`,
        ]
      : tom === "formal" || tom === "desconfiado"
        ? [
            `Boa transparência perguntar${voc}: sou o assistente virtual do Ryan, da CapitalCred. Explico como funciona a operação e, para qualquer valor ou validação, o próprio Ryan assume o atendimento.`,
            `Sou o assistente virtual do Ryan aqui na CapitalCred${voc}. Posso tirar suas dúvidas iniciais com calma e, se preferir falar diretamente com ele, é só me avisar que transfiro agora.`,
          ]
        : [
            `Sou o assistente virtual do Ryan aqui na CapitalCred${voc}! Consigo te explicar direitinho como funciona e adiantar o atendimento, e o Ryan valida qualquer valor com você. Tá bom?`,
            `Oi${voc}! Sou o assistente virtual do Ryan, da equipe CapitalCred. Te ajudo com as dúvidas e documentos por aqui, e se quiser falar direto com o Ryan é só pedir :)`,
          ];
  return escolherVariacaoNaoRepetida(candidatas, historicoBot, semente);
}

const PADROES_SINAIS_COMPRA = [
  ["envio_documentos", /\b(?:como\s+(?:envia|manda|mando)\s+(?:os\s+)?doc|quais?\s+(?:s[aã]o\s+os\s+)?doc|que\s+doc\w*\s+precisa|onde\s+mando\s+(?:os\s+)?doc)/i],
  ["prazo_liberacao", /\b(?:quanto\s+tempo\s+(?:demora|leva)|em\s+quantos\s+dias|quando\s+(?:cai|entra|libera))/i],
  ["dados_conta", /\b(?:onde\s+mando\s+a\s+conta|qual\s+conta|posso\s+mandar\s+(?:a\s+)?conta|dados\s+da\s+conta|pix|ag[eê]ncia)/i],
  ["intencao_fechar", /\b(?:quero\s+(?:seguir|fazer|fechar|continuar|avan[cç]ar)|vamos\s+(?:fechar|seguir|fazer)|pode\s+(?:seguir|dar\s+andamento|fechar)|top[eo])/i],
];

/**
 * Detecta sinais claros de compra (cliente QUENTE) na mensagem atual.
 */
export function detectarSinaisDeCompra(texto = "") {
  const s = String(texto ?? "");
  const sinais = [];
  for (const [id, regex] of PADROES_SINAIS_COMPRA) {
    if (regex.test(s)) sinais.push(id);
  }
  return sinais;
}
