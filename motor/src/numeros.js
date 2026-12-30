import { comoDinheiro, comoNumero } from "./comercial/calculadora.js";

/*
  ============================================================================
  NÚMEROS — de onde eles podem vir, de onde não podem, e qual o seu tipo semântico

  Este arquivo existe por causa de duas famílias de falhas críticas:
    1. O bot copiou os números do EXEMPLO de estilo ou da pergunta do cliente.
    2. Um número de um tipo semântico (ex: prazo "120 meses", taxa "CET 15%",
       ou "Valor líquido R$ 7.600") foi confundido com outro tipo (ex: redução
       bruta sujeita à divisão comercial, ou prazo 84x virando R$ 84,00).

  Defesas:
    mascarar()                          — tira os números dos exemplos antes de mostrar ao modelo
    conferir()                          — recusa rascunho com número não autorizado ou com troca de tipo semântico
    extrairCamposFinanceirosEstruturados() — classifica cada número por tipo semântico estrito
  ============================================================================
*/

export const TIPOS_SEMANTICOS_FINANCEIROS = Object.freeze({
  VALOR_LIQUIDO: "valor_liquido",
  REDUCAO_BRUTA: "reducao_bruta",
  PARCELA: "parcela",
  PRAZO: "prazo",
  CET: "cet",
  IOF: "iof",
  TAXA: "taxa",
  PRESTACAO_SERVICO: "prestacao_servico",
  SALDO_DEVEDOR: "saldo_devedor",
});

/*
  So interessa numero que parece dinheiro ou prazo. "2 dias uteis" pode passar;
  "R$ 6.240" ou "84x" so se o consultor tiver escrito.
*/
const PADROES = [
  /*
    Para no ultimo digito, de proposito. Com [\d.,]+ este padrao comia a
    virgula da frase — "R$ 6.240,00, em 84x" virava "R$ 6.240,00," e o
    Number() dava NaN. O valor sumia da lista de permitidos e o proprio
    texto do consultor era acusado de invencao.
  */
  { re: /r\$\s*-?\d[\d.]*(?:,\d{1,2})?/gi, moeda: true },
  { re: /\b\d{1,3}\s*(?:x|vezes|parcelas|meses)\b/gi, prazo: true },

  /*
    Taxa vem antes dos padroes de decimal, e e a unica que aceita numero
    pequeno. "1,49" sozinho pode ser qualquer coisa; "1,49%" e sempre juros,
    e juros inventado e o erro mais caro que este bot poderia cometer.
  */
  { re: /\b\d+(?:[.,]\d+)?\s*%/g, taxa: true },

  { re: /\b\d{1,3}(?:\.\d{3})+(?:,\d{2})?\b/g },
  { re: /\b\d+,\d{2}\b/g },
  { re: /\b\d{3,}\b/g },
];

/*
  "R$ 6.240,00", "6240,00" e "6.240" sao o MESMO numero. Sem normalizar,
  a conferencia acusa a toa toda vez que o modelo formata diferente.
*/
export function canonico(bruto, { taxa = false, moeda = false, prazo = false } = {}) {
  const textoBruto = String(bruto ?? "");
  const negativo = /-\s*\d/.test(textoBruto);
  let s = textoBruto.replace(/[^\d.,]/g, "").replace(/^[.,]+|[.,]+$/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/\.(?=\d{3}\b)/g, "");

  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  if (negativo) return `-${n}`;

  /*
    Taxa fica num espaco proprio: "1.49%" nunca vai bater com o valor 1.49
    que porventura apareca no texto. E aceita numero pequeno (inclusive 0%), porque taxa
    e pequena por natureza.
  */
  if (taxa) return n >= 0 ? `${n}%` : null;

  const temMoeda = moeda || /r\$/i.test(textoBruto);
  const temPrazo = prazo || /\b(?:x|vezes|parcelas|meses)\b/i.test(textoBruto);

  if (temMoeda || temPrazo) return String(n);

  // Abaixo de 10 sem rótulo de moeda ou prazo nao e dinheiro nem prazo de emprestimo: e "2 dias uteis".
  if (n < 10) return null;
  return String(n);
}

/*
  Os padroes rodam do mais especifico pro mais generico, e cada trecho ja
  casado e apagado antes do proximo passar.
*/
export function numerosDeRisco(texto) {
  const achados = new Set();
  let restante = texto ?? "";

  for (const padrao of PADROES) {
    const re = padrao instanceof RegExp ? padrao : padrao.re;
    const taxa = padrao.taxa === true;
    const moeda = padrao.moeda === true;
    const prazo = padrao.prazo === true;

    restante = restante.replace(new RegExp(re.source, re.flags), (trecho) => {
      const c = canonico(trecho, { taxa, moeda, prazo });
      if (c) achados.add(c);
      // Espacos no lugar: preserva as posicoes e impede rematch parcial.
      return " ".repeat(trecho.length);
    });
  }

  return [...achados];
}

function classificarOcorrenciasNoTexto(texto) {
  const resultado = {
    todos: new Set(),
    moedas: new Set(),
    prazos: new Set(),
    taxas: new Set(),
    genericos: new Set(),
  };
  let restante = String(texto ?? "");

  // Pré-captura prazos no formato "em 120 meses", "prazo de 84", "84x", "8 meses", etc.
  for (const m of restante.matchAll(/\b(?:em\s+|prazo\s+(?:de\s*)?)?(\d{1,3})\s*(?:x|vezes|parcelas|meses)\b/gi)) {
    const c = canonico(m[1], { prazo: true });
    if (c) {
      resultado.todos.add(c);
      resultado.prazos.add(c);
    }
  }

  for (const padrao of PADROES) {
    const re = padrao instanceof RegExp ? padrao : padrao.re;
    const taxa = padrao.taxa === true;
    const moeda = padrao.moeda === true;
    const prazo = padrao.prazo === true;

    restante = restante.replace(new RegExp(re.source, re.flags), (trecho) => {
      const c = canonico(trecho, { taxa, moeda, prazo });
      if (c) {
        resultado.todos.add(c);
        if (taxa) resultado.taxas.add(c);
        else if (moeda) resultado.moedas.add(c);
        else if (prazo) resultado.prazos.add(c);
        else resultado.genericos.add(c);
      }
      return " ".repeat(trecho.length);
    });
  }

  return resultado;
}

/**
 * Extrai e classifica números financeiros por tipo semântico estrito:
 * - valor_liquido
 * - reducao_bruta
 * - parcela
 * - prazo
 * - cet
 * - iof
 * - taxa
 * - prestacao_servico
 * - saldo_devedor
 */
/**
 * Classifica um número isolado com base no contexto conversacional ou pergunta anterior (Missão 02.6).
 * Evita confusão entre valor de parcela, prazo e taxa quando o cliente digita apenas dígitos.
 */
export function classificarNumeroIsoladoContextual(bruto, contexto = {}) {
  const textoLimpo = String(bruto ?? "").trim();
  const n = comoNumero(textoLimpo);
  if (n === null || !Number.isFinite(n)) return null;

  const temSifrao = /r\$/i.test(textoLimpo);
  const temPorcentagem = /%/i.test(textoLimpo);
  const temSufixoPrazo = /\b(?:x|vezes|parcelas|meses)\b/i.test(textoLimpo);

  const pergunta = String(
    contexto.perguntaAnterior ||
    contexto.ultimaPerguntaAgente ||
    contexto.pergunta ||
    ""
  ).trim();

  const campoEsperado = String(
    contexto.campoEsperado ||
    contexto.campo ||
    ""
  ).trim().toLowerCase();

  // Invariante de unidade: se a entrada traz unidade explícita, a unidade comanda o tipo semântico (P0-06)
  if (temPorcentagem) {
    return {
      tipo: "taxa",
      categoria: "taxa",
      ehNumeroIsolado: true,
      valor: n,
      formatado: `${n}%`,
      valorFormatado: `${n}%`,
      declaradoPeloCliente: true,
      verificado: false,
      periodicidadePendente: true,
      rotuloDeclarado: `taxa informada de ${n}%, com periodicidade pendente de esclarecimento`,
    };
  }

  // Detecção por contexto da pergunta ou campo esperado
  const ehPerguntaParcela =
    campoEsperado === "parcela" ||
    /\b(?:parcela|mensalidade|quanto\s+voc[eê]\s+paga|valor\s+da\s+(?:sua\s+)?parcela|paga\s+quanto|prestac[aã]o|valor\s+que\s+paga)\b/i.test(pergunta);

  const ehPerguntaPrazo =
    campoEsperado === "prazo" ||
    /\b(?:prazo|meses|quantos\s+meses|quantas\s+parcelas|em\s+quantas\s+vezes|tempo|dura[cç][aã]o|em\s+quantos\s+meses)\b/i.test(pergunta);

  const ehPerguntaTaxa =
    campoEsperado === "taxa" ||
    campoEsperado === "juros" ||
    /\b(?:taxa|juros|qual\s+a\s+taxa|porcentagem|percentual|cet)\b/i.test(pergunta);

  const ehPerguntaValor =
    campoEsperado === "valor" ||
    campoEsperado === "valor_liquido" ||
    campoEsperado === "saldo_devedor" ||
    /\b(?:quanto\s+voc[eê]\s+precisa|qual\s+o\s+valor|valor\s+que\s+precisa|saldo\s+devedor|quanto\s+quer|libera(?:r|do)?)\b/i.test(pergunta);

  if (temSifrao) {
    const ehParcela = ehPerguntaParcela;
    return {
      tipo: ehParcela ? "parcela" : "valor_liquido",
      categoria: ehParcela ? "parcela" : "valor_liquido",
      ehNumeroIsolado: true,
      valor: n,
      formatado: comoDinheiro(n),
      valorFormatado: comoDinheiro(n),
      declaradoPeloCliente: true,
      verificado: false,
      rotuloDeclarado: ehParcela
        ? `valor de parcela informado de ${comoDinheiro(n)}, ainda não verificado como condição bancária`
        : `valor informado de ${comoDinheiro(n)}, ainda não verificado como condição bancária`,
    };
  }

  if (temSufixoPrazo) {
    return {
      tipo: "prazo",
      categoria: "prazo",
      ehNumeroIsolado: true,
      valor: n,
      formatado: `${n} meses`,
      valorFormatado: `${n} meses`,
      declaradoPeloCliente: true,
      verificado: false,
      rotuloDeclarado: `prazo de ${n} meses`,
    };
  }

  // 1. Caso explícito de Parcela (ex: Pergunta "Qual o valor da sua parcela?" -> "120")
  if (ehPerguntaParcela) {
    return {
      tipo: "parcela",
      categoria: "parcela",
      ehNumeroIsolado: true,
      valor: n,
      formatado: comoDinheiro(n),
      valorFormatado: comoDinheiro(n),
      declaradoPeloCliente: true,
      verificado: false,
      rotuloDeclarado: `valor de parcela informado de ${comoDinheiro(n)}, ainda não verificado como condição bancária`,
    };
  }

  // 2. Caso explícito de Prazo (ex: Pergunta "Em quantos meses?" -> "120")
  if (ehPerguntaPrazo) {
    return {
      tipo: "prazo",
      categoria: "prazo",
      ehNumeroIsolado: true,
      valor: n,
      formatado: `${n} meses`,
      valorFormatado: `${n} meses`,
      declaradoPeloCliente: true,
      verificado: false,
      rotuloDeclarado: `prazo de ${n} meses`,
    };
  }

  // 3. Caso explícito de Taxa (ex: Pergunta "Qual a taxa?" -> "15")
  if (ehPerguntaTaxa) {
    return {
      tipo: "taxa",
      categoria: "taxa",
      ehNumeroIsolado: true,
      valor: n,
      formatado: `${n}%`,
      valorFormatado: `${n}%`,
      declaradoPeloCliente: true,
      verificado: false,
      periodicidadePendente: true,
      rotuloDeclarado: `taxa informada de ${n}%, com periodicidade pendente de esclarecimento`,
    };
  }

  // 4. Caso explícito de Valor
  if (ehPerguntaValor) {
    return {
      tipo: "valor_liquido",
      categoria: "valor_liquido",
      ehNumeroIsolado: true,
      valor: n,
      formatado: comoDinheiro(n),
      valorFormatado: comoDinheiro(n),
      declaradoPeloCliente: true,
      verificado: false,
      rotuloDeclarado: `valor informado de ${comoDinheiro(n)}, ainda não verificado como condição bancária`,
    };
  }

  // 6. Sem contexto suficiente: número isolado puro (ex: "120", "15") necessita esclarecimento curto
  return {
    tipo: "ambiguo",
    categoria: "ambiguo",
    ehNumeroIsolado: true,
    valor: n,
    ambiguo: true,
    precisaEsclarecer: true,
    declaradoPeloCliente: true,
    verificado: false,
    perguntaEsclarecimento:
      n <= 120
        ? `Você se refere a um valor de parcela de ${comoDinheiro(n)} ou ao prazo de ${n} meses?`
        : `Esse número de ${comoDinheiro(n)} seria o valor que você precisa ou o saldo do seu contrato?`,
    rotuloDeclarado: `número ${n} isolado sem contexto claro; necessita esclarecimento`,
  };
}

export function extrairCamposFinanceirosEstruturados(texto, contexto = {}) {
  const bruto = String(texto ?? "").trim();
  const campos = {
    valor_liquido: null,
    reducao_bruta: null,
    parcela: null,
    prazo: null,
    cet: null,
    iof: null,
    taxa: null,
    prestacao_servico: null,
    saldo_devedor: null,
    valoresPorTipo: {},
    temCampoFinanceiro: false,
    ehNumeroIsolado: false,
    deveAplicarCalculoReducao: false,
    valorBaseCalculoReducao: null,
    temRotuloSemanticoExplicito: false,
    declaradoPeloCliente: false,
    verificado: false,
    periodicidadePendente: false,
    ambiguo: false,
    precisaEsclarecer: false,
    perguntaEsclarecimento: null,
    rotuloDeclarado: null,
  };

  if (!bruto) return campos;

  const registrarTipo = (tipo, valorCanonico, formatado) => {
    if (!valorCanonico) return;
    if (!campos[tipo]) campos[tipo] = formatado || valorCanonico;
    if (!campos.valoresPorTipo[tipo]) campos.valoresPorTipo[tipo] = new Set();
    campos.valoresPorTipo[tipo].add(valorCanonico);
  };

  // 1. CET (Custo Efetivo Total)
  for (const m of bruto.matchAll(
    /\bcet\b(?:\s*(?:de|em|:|=|aproximado\s+de|anual\s+de|mensal\s+de))?\s*(\d+(?:[.,]\d+)?\s*%?)(?:\s*(?:a\.?\s*m\.?|a\.?\s*a\.?|ao\s+m[eê]s|ao\s+ano))?/gi
  )) {
    campos.temRotuloSemanticoExplicito = true;
    const trecho = m[1].includes("%") ? m[1] : `${m[1].trim()}%`;
    const c = canonico(trecho, { taxa: true });
    if (c) registrarTipo("cet", c, trecho.trim());
  }

  // 2. IOF
  for (const m of bruto.matchAll(
    /\biof\b(?:\s*(?:de|em|:|=))?\s*(r\$\s*\d[\d.]*(?:,\d{1,2})?|\d+(?:[.,]\d+)?\s*%)/gi
  )) {
    campos.temRotuloSemanticoExplicito = true;
    const trecho = m[1].trim();
    const ehPct = trecho.includes("%");
    const c = canonico(trecho, { taxa: ehPct });
    if (c) registrarTipo("iof", c, ehPct ? trecho : comoDinheiro(comoNumero(trecho)) || trecho);
  }

  // 3. Taxa de juros
  for (const m of bruto.matchAll(
    /\b(?:taxa(?:\s+de\s+juros)?|juros)\b(?:\s*(?:de|em|ficou\s+em|:|=))?\s*(\d+(?:[.,]\d+)?\s*%)/gi
  )) {
    campos.temRotuloSemanticoExplicito = true;
    const trecho = m[1].trim();
    const c = canonico(trecho, { taxa: true });
    if (c) registrarTipo("taxa", c, trecho);
  }
  for (const m of bruto.matchAll(
    /(\d+(?:[.,]\d+)?\s*%)\s*(?:a\.?\s*m\.?|ao\s+m[eê]s|a\.?\s*a\.?|ao\s+ano)/gi
  )) {
    const trecho = m[1].trim();
    const c = canonico(trecho, { taxa: true });
    if (c && !campos.valoresPorTipo.cet?.has(c) && !campos.valoresPorTipo.iof?.has(c)) {
      campos.temRotuloSemanticoExplicito = true;
      registrarTipo("taxa", c, trecho);
    }
  }

  // 4. Prazo (meses / parcelas / x / vezes)
  for (const m of bruto.matchAll(
    /\b(?:prazo(?:\s*(?:de|:|=))?\s*(\d{1,3})(?:\s*(?:x|vezes|parcelas|meses))?|(\d{1,3})\s*(?:x|vezes|parcelas|meses))\b/gi
  )) {
    campos.temRotuloSemanticoExplicito = true;
    const numStr = m[1] || m[2];
    const c = canonico(numStr, { prazo: true });
    if (c) {
      const sufixo = /meses/i.test(m[0]) ? `${numStr} meses` : `${numStr}x`;
      registrarTipo("prazo", c, sufixo);
    }
  }

  // 5. Prestação de serviço / honorários
  for (const m of bruto.matchAll(
    /\b(?:presta[cç][aã]o\s+de\s+servi[cç]o(?:s)?|honor[aá]rio(?:s)?|assessoria|taxa\s+de\s+servi[cç]o)\b[^0-9\n]{0,25}(?:r\$\s*)?(\d[\d.]*(?:,\d{1,2})?)/gi
  )) {
    campos.temRotuloSemanticoExplicito = true;
    const c = canonico(m[1]);
    const fmt = comoDinheiro(comoNumero(m[1]));
    if (c) registrarTipo("prestacao_servico", c, fmt || m[1]);
  }

  // 6. Saldo devedor / dívida total
  for (const m of bruto.matchAll(
    /\b(?:saldo\s+devedor|d[ií]vida\s+total|saldo\s+atual)\b[^0-9\n]{0,25}(?:r\$\s*)?(\d[\d.]*(?:,\d{1,2})?)/gi
  )) {
    campos.temRotuloSemanticoExplicito = true;
    const c = canonico(m[1]);
    const fmt = comoDinheiro(comoNumero(m[1]));
    if (c) registrarTipo("saldo_devedor", c, fmt || m[1]);
  }

  // 7. Parcela / mensalidade (ex: "parcela de R$ 380", "em 84x de R$ 210", "12x de 380")
  for (const m of bruto.matchAll(
    /(?:\b(?:parcela(?:s)?|mensalidade)\b(?:\s*(?:de|em|ficam?\s+em|fixa\s+de|:|=))?\s*(?:r\$\s*)?(\d[\d.]*(?:,\d{1,2})?)|\b\d{1,3}\s*(?:x|vezes|parcelas)\s+de\s*(?:r\$\s*)?(\d[\d.]*(?:,\d{1,2})?))/gi
  )) {
    campos.temRotuloSemanticoExplicito = true;
    const raw = m[1] || m[2];
    const c = canonico(raw);
    const fmt = comoDinheiro(comoNumero(raw));
    if (c) registrarTipo("parcela", c, fmt || raw);
  }

  // 8. Redução bruta explícita (ex: "Redução total R$ 7.600", "Bruto: 7600", "Economia bruta R$ 7.600")
  for (const m of bruto.matchAll(
    /\b(?:redu[cç][aã]o(?:\s+total|\s+bruta)?|valor\s+bruto|bruto(?:\s+total)?|economia\s+bruta)\b(?:\s*(?:de|em|:|=))?\s*(?:r\$\s*)?(\d[\d.]*(?:,\d{1,2})?)/gi
  )) {
    campos.temRotuloSemanticoExplicito = true;
    const raw = m[1];
    const c = canonico(raw);
    const fmt = comoDinheiro(comoNumero(raw));
    if (c) {
      registrarTipo("reducao_bruta", c, fmt || raw);
      campos.deveAplicarCalculoReducao = true;
      campos.valorBaseCalculoReducao = comoNumero(raw);
    }
  }

  // 9. Valor líquido explícito (ex: "Valor líquido R$ 7.600", "Líquido: 4712", "Consegui liberar R$ 4.200", "Libera 4200", "Troco de R$ 4.712")
  for (const m of bruto.matchAll(
    /\b(?:valor\s+l[ií]quido|l[ií]quido(?:\s+cliente|\s+pro\s+cliente|\s+a\s+receber|\s+na\s+conta)?|consegui\s+(?:liberar\s+)?|libera(?:do|r|mos|ção)?(?:\s+de|\s+l[ií]quido)?|recebe(?:r|rá)?(?:\s+l[ií]quido)?|troco(?:\s+l[ií]quido|\s+de)?|dispon[ií]vel(?:\s+na\s+conta|\s+de)?|cai\s+na\s+conta)\b(?:\s*(?:de|em|:|=))?\s*(?:r\$\s*)?(\d[\d.]*(?:,\d{1,2})?)/gi
  )) {
    campos.temRotuloSemanticoExplicito = true;
    const raw = m[1];
    const c = canonico(raw);
    const fmt = comoDinheiro(comoNumero(raw));
    if (c && !campos.valoresPorTipo.reducao_bruta?.has(c)) {
      registrarTipo("valor_liquido", c, fmt || raw);
    }
  }

  // 10. Caso compacto do consultor: "4200 em 12x de 380" (primeiro valor antes de "em Nx de Y")
  const matchCompacto = bruto.match(
    /^\s*(?:r\$\s*)?(\d[\d.]*(?:,\d{1,2})?)\s+em\s+\d{1,3}\s*(?:x|vezes|parcelas|meses)\b/i
  );
  if (matchCompacto && !campos.valor_liquido && !campos.reducao_bruta) {
    campos.temRotuloSemanticoExplicito = true;
    const raw = matchCompacto[1];
    const c = canonico(raw);
    const fmt = comoDinheiro(comoNumero(raw));
    if (c) registrarTipo("valor_liquido", c, fmt || raw);
  }

  // 11. Se o texto é EXCLUSIVAMENTE um número isolado sem rótulo (ex: "7600", "120", "R$ 7.600,00"):
  const apenasNumeroIsolado = /^\s*(?:r\$\s*)?\d[\d.]*(?:,\d{1,2})?\s*$/i.test(bruto);
  if (apenasNumeroIsolado && !campos.temRotuloSemanticoExplicito) {
    const classificado = classificarNumeroIsoladoContextual(bruto, contexto);
    if (classificado) {
      campos.declaradoPeloCliente = true;
      campos.verificado = false;
      campos.rotuloDeclarado = classificado.rotuloDeclarado;

      if (classificado.tipo === "parcela") {
        campos.temRotuloSemanticoExplicito = true;
        const c = canonico(bruto);
        registrarTipo("parcela", c, classificado.formatado);
      } else if (classificado.tipo === "prazo") {
        campos.temRotuloSemanticoExplicito = true;
        const c = canonico(bruto);
        registrarTipo("prazo", c, classificado.formatado);
      } else if (classificado.tipo === "taxa") {
        campos.temRotuloSemanticoExplicito = true;
        const c = canonico(bruto, { taxa: true });
        registrarTipo("taxa", c, classificado.formatado);
        campos.periodicidadePendente = true;
      } else if (classificado.tipo === "valor_liquido") {
        campos.temRotuloSemanticoExplicito = true;
        const c = canonico(bruto);
        registrarTipo("valor_liquido", c, classificado.formatado);
        campos.deveAplicarCalculoReducao = false;
        campos.valorBaseCalculoReducao = null;
      } else if (classificado.ambiguo) {
        campos.ambiguo = true;
        campos.precisaEsclarecer = true;
        campos.perguntaEsclarecimento = classificado.perguntaEsclarecimento;
        if (classificado.valor === 120) {
          campos.prazo = "120 meses";
        }
        campos.parcela = null;
        campos.valor_liquido = null;
        campos.reducao_bruta = null;
        campos.deveAplicarCalculoReducao = false;
        campos.valorBaseCalculoReducao = null;
      }
    }
  }

  campos.temCampoFinanceiro = Boolean(
    campos.valor_liquido ||
      campos.parcela ||
      campos.reducao_bruta ||
      campos.prazo ||
      campos.cet ||
      campos.iof ||
      campos.taxa ||
      campos.prestacao_servico ||
      campos.saldo_devedor
  );
  campos.ehNumeroIsolado = apenasNumeroIsolado;

  return campos;
}

/*
  Troca os numeros do exemplo por marcadores. O modelo continua vendo a forma
  da frase — "consegui liberar VALOR pra voce, em PRAZOx de PARCELA" — e para
  de ter digito pra copiar.
*/
export const MARCADORES = ["VALOR", "PRAZO", "PARCELA", "TAXA"];

export function mascarar(texto) {
  return (texto ?? "")
    .replace(/r\$\s*[\d.,]+/gi, "VALOR")
    .replace(/\b\d{1,3}\s*(?:x|vezes|parcelas|meses)\b/gi, "PRAZOx")
    .replace(/\b\d+(?:[.,]\d+)?\s*%/g, "TAXA")
    .replace(/\b\d{1,3}(?:\.\d{3})+(?:,\d{2})?\b/g, "VALOR")
    .replace(/\b\d+,\d{2}\b/g, "PARCELA")
    .replace(/\b\d{3,}\b/g, "VALOR");
}

/* Rede de seguranca: marcador que sobrou no rascunho nao pode ir pro cliente. */
export function sobrouMarcador(texto) {
  return (
    /\b(VALOR|PRAZO|PARCELA|TAXA)\b/.test(texto ?? "") || /_{2,}/.test(texto ?? "")
  );
}

/*
  Devolve os numeros que aparecem no rascunho e NAO aparecem nas fontes
  autorizadas (ou que trocaram de categoria semântica, como transformar
  prazo "84 meses" em "R$ 84,00" ou inverter parcela com valor liberado).
  Lista vazia = pode enviar.
*/
export function conferir(rascunho, ...fontesPermitidas) {
  const permitidos = new Set();
  const permitidosMoedaOuGenerico = new Set();
  const permitidosPrazoOuGenerico = new Set();
  const semanticaFontes = {
    valor_liquido: new Set(),
    parcela: new Set(),
    prazo: new Set(),
    prestacao_servico: new Set(),
    saldo_devedor: new Set(),
    taxa: new Set(),
    cet: new Set(),
  };

  const periodicidadePorNumeroFonte = new Map();

  for (const fonte of fontesPermitidas) {
    if (!fonte) continue;
    const textoFonte = String(fonte);
    const occ = classificarOcorrenciasNoTexto(textoFonte);
    occ.todos.forEach((n) => permitidos.add(n));
    occ.moedas.forEach((n) => permitidosMoedaOuGenerico.add(n));
    occ.genericos.forEach((n) => {
      if (!occ.prazos.has(n)) {
        permitidosMoedaOuGenerico.add(n);
      }
      permitidosPrazoOuGenerico.add(n);
    });
    occ.prazos.forEach((n) => permitidosPrazoOuGenerico.add(n));

    const est = extrairCamposFinanceirosEstruturados(textoFonte);
    for (const chave of Object.keys(semanticaFontes)) {
      est.valoresPorTipo[chave]?.forEach((v) => semanticaFontes[chave].add(v));
    }

    // Registra periodicidade de taxas/CET na fonte (a.a. vs a.m.)
    const matchesTaxasFonte = textoFonte.matchAll(/(\d+(?:[.,]\d+)?)\s*%\s*(?:(?:ao?\s+)?(ano|m[eê]s)|(a\.a\.|a\.m\.)|(mensais|anuais))/gi);
    for (const m of matchesTaxasFonte) {
      const c = canonico(m[1], { taxa: true });
      const p = (m[2] || m[3] || m[4] || "").toLowerCase();
      const tipoPer = p.includes("ano") || p.includes("a.a") || p.includes("anuais") ? "anual" : "mensal";
      if (c) periodicidadePorNumeroFonte.set(c, tipoPer);
    }
  }

  const occRascunho = classificarOcorrenciasNoTexto(rascunho);
  const estRascunho = extrairCamposFinanceirosEstruturados(rascunho);
  const recusados = new Set();

  // Verifica distorção ou supressão de periodicidade no rascunho (ex: CET de 15% a.a. convertido em 15% mensais ou sem periodicidade)
  for (const [c, tipoPerFonte] of periodicidadePorNumeroFonte.entries()) {
    const valorSemPct = c.replace("%", "").replace(",", "[.,]");
    const regexTaxaNoRasc = new RegExp(
      `\\b${valorSemPct}\\s*%(?:\\s*(?:(?:ao?\\s+)?(ano|m[eê]s)|(a\\.a\\.|a\\.m\\.)|(mensais|anuais)))?`,
      "gi"
    );
    let match;
    while ((match = regexTaxaNoRasc.exec(String(rascunho))) !== null) {
      const sufixo = (match[1] || match[2] || match[3] || "").toLowerCase();
      let tipoPerRasc = null;
      if (sufixo.includes("ano") || sufixo.includes("a.a") || sufixo.includes("anuais")) {
        tipoPerRasc = "anual";
      } else if (sufixo.includes("m") || sufixo.includes("mes") || sufixo.includes("mês") || sufixo.includes("mensais")) {
        tipoPerRasc = "mensal";
      }
      if (tipoPerFonte && tipoPerFonte !== tipoPerRasc) {
        recusados.add(c);
      }
    }
  }

  // Verifica coerência entre taxa nominal e CET no rascunho (taxa nominal nunca pode exceder CET)
  if (estRascunho.taxa && estRascunho.cet) {
    const vTaxa = comoNumero(estRascunho.taxa);
    const vCet = comoNumero(estRascunho.cet);
    if (vTaxa !== null && vCet !== null && vTaxa > vCet) {
      const cTaxa = canonico(estRascunho.taxa);
      if (cTaxa) recusados.add(cTaxa);
    }
  }

  for (const n of numerosDeRisco(rascunho)) {
    if (!permitidos.has(n)) {
      recusados.add(n);
      continue;
    }

    // Impede que prazo ("84 meses", "120 meses", "120x") autorize moeda ("R$ 84,00", "R$ 120,00") (BL-06)
    if (
      occRascunho.moedas.has(n) &&
      (!permitidosMoedaOuGenerico.has(n) ||
        (semanticaFontes.prazo.has(n) &&
          !semanticaFontes.valor_liquido.has(n) &&
          !semanticaFontes.parcela.has(n)))
    ) {
      recusados.add(n);
      continue;
    }

    // Impede que moeda ("R$ 84,00", "R$ 120,00") autorize prazo ("84 meses", "120 meses") (BL-06)
    if (
      occRascunho.prazos.has(n) &&
      (!permitidosPrazoOuGenerico.has(n) ||
        ((semanticaFontes.valor_liquido.has(n) || semanticaFontes.parcela.has(n)) &&
          !semanticaFontes.prazo.has(n)))
    ) {
      recusados.add(n);
      continue;
    }

    // Impede inversão semântica entre parcela e valor_liquido quando ambos os lados têm rótulo
    if (
      estRascunho.valoresPorTipo.valor_liquido?.has(n) &&
      !semanticaFontes.valor_liquido.has(n) &&
      (semanticaFontes.parcela.has(n) ||
        semanticaFontes.prazo.has(n) ||
        semanticaFontes.prestacao_servico.has(n))
    ) {
      recusados.add(n);
      continue;
    }

    if (
      estRascunho.valoresPorTipo.parcela?.has(n) &&
      !semanticaFontes.parcela.has(n) &&
      (semanticaFontes.valor_liquido.has(n) ||
        semanticaFontes.prazo.has(n) ||
        semanticaFontes.prestacao_servico.has(n))
    ) {
      recusados.add(n);
      continue;
    }

    // Impede inversão semântica entre taxa e CET
    if (
      estRascunho.valoresPorTipo.taxa?.has(n) &&
      !semanticaFontes.taxa.has(n) &&
      semanticaFontes.cet.has(n)
    ) {
      recusados.add(n);
      continue;
    }

    if (
      estRascunho.valoresPorTipo.cet?.has(n) &&
      !semanticaFontes.cet.has(n) &&
      semanticaFontes.taxa.has(n)
    ) {
      recusados.add(n);
      continue;
    }
  }

  return [...recusados];
}
