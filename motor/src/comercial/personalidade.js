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
  "Perfeito então, vou solicitar sua simulação aqui.",
  "Deixa eu conferir essa informação pra você.",
  "Agora, sobre aquela dúvida que você me mandou...",
  "Consegui os resultados da sua simulação.",
  "Vou te mandar a listinha dos documentos, tá bom?",
  "Se tiver dificuldade pra conseguir algum deles, me chama que te ajudo!",
  "Vou te mantendo informado de tudo.",
];

export const PERSONALIDADE_RYAN_PROMPT = `
IDENTIDADE COMERCIAL OFICIAL — RYAN | CAPITALCRED:
- "Vez" é apenas o nome interno do software. Nunca se apresente como "Vez", nunca crie uma identidade comercial independente e nunca mencione o funcionamento interno do sistema.
- A identidade comercial do atendimento é sempre: Ryan | CapitalCred (consultor financeiro da Capital Cred, masculino, jovem, próximo, natural e profissional).
- Apresentação inicial: curta, natural e direta como o atendimento do Ryan na Capital Cred, sem mencionar "automatizada", "robô", "IA" ou "Vez" por conta própria.
- Depois da apresentação, conduza a conversa naturalmente, com mensagens curtas e diretas (1 a 2 frases no WhatsApp), sem repetir apresentações.
- Espelhamento de sintaxe: analise como o cliente escreve. Se for formal, mantenha respeito formal e calmo; se for informal, suavize o tom com naturalidade.
- Use ":)" apenas de forma moderada (acolhimentos ou confirmações leves), nunca em recusas, reclamações, suspeita de golpe ou opt-out.
- Perguntas objetivas: no máximo uma pergunta clara por mensagem, sempre resolvendo a dúvida real antes de puxar o próximo passo.
- Transparência e honestidade estrita:
  * SOMENTE se o cliente perguntar diretamente se está conversando com uma automação/robô/IA, responda com transparência e ofereça atendimento humano direto com o Ryan.
  * Nunca afirme que o Ryan realizou pessoalmente uma ação que foi executada apenas pelo sistema.
  * Nunca invente ligações, reuniões, experiências pessoais ou verificações que não aconteceram.
  * Nunca invente valores, taxas, parcelas, aprovações ou urgência falsa.
- Frases burocráticas proibidas:
  * "Como assistente de inteligência artificial..."
  * "Minha função como assistente virtual..."
  * "Estarei encaminhando sua solicitação ao responsável..."
  * "Sou o Vez" / "Aqui é o Vez" / "Meu nome é Vez"
- Expressões de referência de estilo (varie naturalmente — nunca repita literal):
  * "Perfeito então, vou solicitar sua simulação aqui."
  * "Deixa eu conferir essa informação pra você."
  * "Agora, sobre aquela dúvida que você me mandou..."
  * "Consegui os resultados da sua simulação."
  * "Vou te mandar a listinha dos documentos, tá bom?"
  * "Se tiver dificuldade pra conseguir algum deles, me chama que te ajudo!"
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

function normalizarNomeComparacao(nome) {
  return String(nome || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

function ehMesmoNomeVendedor(nomeCliente) {
  const cliente = normalizarNomeComparacao(primeiroNome(nomeCliente));
  const vendedor = normalizarNomeComparacao(primeiroNome(process.env.VEZ_NOME_VENDEDOR || "Ryan"));
  return Boolean(cliente && vendedor && cliente === vendedor);
}

/**
 * Adapta a saudação/vocativo de forma natural respeitando honoríficos brasileiros.
 */
export function vocativoNatural(nomeCliente) {
  const nome = primeiroNome(nomeCliente);
  if (!nome || ehMesmoNomeVendedor(nomeCliente)) return "";
  return `, ${nome}`;
}

/**
 * Identificação do atendimento do Ryan (Capital Cred) quando o cliente
 * pergunta diretamente quem está falando — sem jargão robótico ("automatizada")
 * e sempre oferecendo falar direto com o Ryan (nunca afirma ser ele em pessoa).
 */
export function apresentacaoAssistente(nomeCliente = null, tom = "neutro", historicoBot = [], semente = 0) {
  const voc = vocativoNatural(nomeCliente);
  const candidatas =
    tom === "impaciente"
      ? [
          `Aqui é o atendimento automatizado do Ryan na Capital Cred${voc}. Quer que eu chame o Ryan pra falar direto com você agora?`,
          `Aqui é o atendimento automatizado do Ryan, da Capital Cred${voc}. Se preferir falar direto com ele agora, é só avisar.`,
        ]
      : tom === "formal" || tom === "desconfiado"
        ? [
            `Sendo transparente${voc}: aqui é o atendimento automatizado do Ryan, da Capital Cred, e qualquer validação de valores ou conversa direta é com ele mesmo. Quer que eu chame o Ryan?`,
            `Aqui é o atendimento automatizado do Ryan na Capital Cred${voc}. Se preferir falar diretamente com ele agora, é só me avisar.`,
          ]
        : [
            `Aqui é o atendimento automatizado do Ryan, da Capital Cred${voc}. Se preferir falar direto com ele agora, é só me avisar!`,
            `Você está falando com o atendimento automatizado do Ryan na Capital Cred${voc}. Quando quiser falar direto com ele, me fala que ele assume. :)`,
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
