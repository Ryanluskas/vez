/*
  ============================================================================
  COMPREENSÃO SEMÂNTICA CONTEXTUAL — ZERO DEPENDÊNCIAS EXTRAS (MISSÃO 04.2+)

  Resolve estruturalmente (sem listas infinitas de regex por frase):
    1. Contrações/gírias brasileiras de WhatsApp ("qm", "eh", "vc", "qnt", "blz").
    2. Correção ortográfica aproximada (Damerau-Levenshtein limitado) contra
       léxico comercial/consignado ("trbalha" -> "trabalha", "sntander" -> "santander").
    3. Detecção pragmática de vocativos ("Bom dia, meu filho, quem está falando?")
       antes de classificar consulta a familiares.
    4. Classificação por protótipos semânticos (TF-IDF de tokens + 3-gramas +
       sinais de conceito) com grau de confiança e evidências observáveis.
    5. Suporte opcional a fallback estruturado de IA (1 chamada) quando
       confiança < 0.72.
  ============================================================================
*/

const CONTRACOES = Object.freeze({
  qm: "quem",
  qem: "quem",
  eh: "e",
  vc: "voce",
  vcs: "voces",
  ce: "voce",
  pq: "porque",
  pke: "porque",
  qnt: "quanto",
  qto: "quanto",
  qt: "quanto",
  blz: "beleza",
  vlw: "valeu",
  obg: "obrigado",
  obgd: "obrigado",
  pfv: "por favor",
  pf: "por favor",
  nd: "nada",
  n: "nao",
  nn: "nao",
  cm: "como",
  td: "tudo",
  msg: "mensagem",
  msgs: "mensagens",
  nmr: "numero",
  num: "numero",
  tel: "telefone",
  zap: "whatsapp",
  wpp: "whatsapp",
  pra: "para",
  pro: "para o",
  ta: "esta",
  to: "estou",
  doc: "documento",
  docs: "documentos",
  ok: "certo",
});

const LEXICO_DOMINIO = Object.freeze([
  "santander", "bradesco", "caixa", "banco", "trabalha", "trabalham", "funcionario",
  "correspondente", "empresa", "capital", "parcela", "parcelas", "prestacao", "desconto",
  "prazo", "meses", "anos", "aumenta", "aumentar", "diminui", "diminuir", "reduz", "reduzir",
  "baixar", "numero", "contato", "telefone", "whatsapp", "origem", "tiraram", "conseguiram",
  "pegaram", "acharam", "golpe", "fraude", "estelionato", "seguro", "confio", "confiar",
  "garantia", "imovel", "casa", "apartamento", "veiculo", "carro", "moto", "fgts", "consorcio",
  "gratis", "gratuito", "gratuita", "cobram", "cobra", "custo", "pagar", "servico", "comissao",
  "documento", "documentos", "contracheque", "holerite", "foto", "simulacao", "simular",
  "autorizo", "solicitar", "entendi", "entender", "explica", "explicar", "simples", "devagar",
  "marido", "esposa", "conjuge", "familia", "familiares", "conversar", "consultar", "decidir",
  "filho", "filha", "pensar", "calma", "tempo", "sobra", "libera", "liquido", "troco", "valor",
  "aprovar", "aprovacao", "garante", "garantir", "hoje", "agora", "quem", "falando", "pessoa",
  "humano", "atendente", "consultor", "ryan", "robo", "automatico", "pare", "parar", "sair",
  "lista", "descadastrar", "interesse", "obrigado", "obrigada", "enganaram", "enrolaram",
  "experiencia", "ruim", "financeira", "cnpj", "senha", "pix", "adiantado", "boleto", "revisao",
  "consignado", "contrato", "juros", "taxa", "trata", "assunto", "motivo", "receber", "mando",
  "paguei", "metade", "recomecar", "comecar", "novo", "vantagem", "sozinho", "resolver",
  "devendo", "divida", "total", "fim", "demora", "dias", "quando", "quanto", "tempo", "quer",
  "quero", "pagar", "pago", "fechar", "fica", "fico", "pode", "posso", "precisa", "quais",
  "qual", "onde", "como", "sobre", "algo", "fazer", "voce", "voces", "para", "esse", "essa",
  "isso", "aqui", "mais", "menos", "muito", "melhor", "tudo", "nada", "olhar", "falar",
  "dizer", "passou", "deu", "indicou", "fala", "mesma", "mesmo", "esta", "estao", "esse",
  "ainda", "antes", "depois", "nunca", "sempre", "sobra", "dinheiro", "banco", "caixa",
  "gratis", "custo", "multa", "junto", "forma", "parte", "passo", "valor", "saber",
  "terminando", "quase", "acabando", "falta", "faltam", "pouco", "baixo", "maior", "preciso",
  "refinanciamento", "refin", "outra", "ofereceu", "ocupado", "ocupada", "correria", "deixar",
  "mes", "proximo", "cancelar", "margem", "entender", "120", "144", "concorrente", "empresa",
  "conheco", "conhece", "nunca", "ouvi", "novamente", "longo", "cobranca", "diretamente", "prefiro", "existe", "alguma",
]);

function limparBasico(texto = "") {
  return String(texto ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/["""'']/g, "")
    .trim();
}

function damerauLevenshtein(a, b, maxDist = 2) {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;

  const dp = Array.from({ length: la + 1 }, () => new Uint8Array(lb + 1));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;

  for (let i = 1; i <= la; i++) {
    let minRow = maxDist + 1;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < minRow) minRow = val;
    }
    if (minRow > maxDist) return maxDist + 1;
  }
  return dp[la][lb];
}

function corrigirTokenAproximado(tok) {
  if (tok.length < 4 || /^\d+$/.test(tok)) return { out: tok, corrigido: false };
  if (LEXICO_DOMINIO.includes(tok)) return { out: tok, corrigido: false };

  const maxDist = tok.length >= 6 ? 2 : 1;
  let melhor = tok;
  let melhorDist = maxDist + 1;

  for (const alvo of LEXICO_DOMINIO) {
    if (Math.abs(alvo.length - tok.length) > maxDist) continue;
    // Garante afinidade de primeira letra para palavras curtas (evita trocas espúrias)
    if (tok.length <= 5 && alvo[0] !== tok[0]) continue;
    const d = damerauLevenshtein(tok, alvo, maxDist);
    if (d < melhorDist) {
      melhorDist = d;
      melhor = alvo;
    }
  }
  return { out: melhor, corrigido: melhor !== tok };
}

/**
 * Normaliza texto aplicando contrações BR + correção Damerau-Levenshtein
 * limitada sobre o léxico comercial.
 */
export function normalizarSemanticamente(texto = "") {
  const bruto = limparBasico(texto).replace(/[^a-z0-9\s,?!.]/g, " ");
  const semPont = bruto.replace(/[,?!.]+/g, " ").replace(/\s+/g, " ").trim();
  const palavras = semPont ? semPont.split(" ") : [];
  const resolvidas = [];
  const correcoes = [];

  for (const p of palavras) {
    if (CONTRACOES[p]) {
      const rep = CONTRACOES[p];
      resolvidas.push(...rep.split(" "));
      if (rep !== p) correcoes.push(`${p}->${rep}`);
      continue;
    }
    const { out, corrigido } = corrigirTokenAproximado(p);
    resolvidas.push(out);
    if (corrigido) correcoes.push(`${p}->${out}`);
  }

  return {
    brutoComPontuacao: bruto.replace(/\s+/g, " ").trim(),
    textoNormalizado: resolvidas.join(" ").trim(),
    tokens: resolvidas,
    correcoes,
  };
}

/**
 * Remove vocativos afetuosos/cotidianos de abertura ("Bom dia, meu filho, ...")
 * sem remover consulta explícita ("vou conversar com meu filho").
 */
export function analisarERemoverVocativo(textoComPontuacao = "") {
  const s = limparBasico(textoComPontuacao);
  const temAcaoConsultaFamilia =
    /\b(?:convers\w*|fal\w*|consult\w*|mostr\w*|decid\w*|pergunt\w*|ver|olh\w*)\s+(?:com\s+)?(?:o\s+|a\s+)?(?:meu\s+|minha\s+)?(?:filh[oa]|marido|esposa|conjuge|familia|parente)\b/.test(s);

  if (temAcaoConsultaFamilia) {
    return { textoSemVocativo: s, vocativoIgnorado: null };
  }

  const rxVocativo =
    /\b(?:meu\s+filho|minha\s+filha|filho|filha|querid[oa]|meu\s+bem|meu\s+amigo|minha\s+amiga|rapaz|moca)\b/g;

  // Só trata como vocativo se aparece próximo de saudação, vírgula ou início de frase
  const pareceVocativo =
    /(?:^|,|\b(?:oi|ola|bom dia|boa tarde|boa noite|opa)\b)\s*,?\s*(?:meu\s+filho|minha\s+filha|filho|filha|querid[oa]|meu\s+bem|meu\s+amigo|minha\s+amiga|rapaz|moca)\s*(?:,|\.|!|\?|$)/.test(s);

  if (!pareceVocativo) {
    return { textoSemVocativo: s, vocativoIgnorado: null };
  }

  const match = s.match(rxVocativo);
  const limpo = s.replace(rxVocativo, " ").replace(/[,]+/g, " ").replace(/\s+/g, " ").trim();
  return { textoSemVocativo: limpo, vocativoIgnorado: match?.[0] || null };
}

function trigramasSet(str = "") {
  const s = String(str || "").replace(/\s+/g, " ").trim();
  const out = new Set();
  for (let i = 0; i <= s.length - 3; i++) out.add(s.slice(i, i + 3));
  return out;
}

function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

const PROTOTIPOS_SEMANTICOS = Object.freeze([
  {
    intencao: "opt_out",
    objecao: "opt_out",
    exemplos: [
      "pare de mandar mensagem",
      "nao quero mais receber contato",
      "descadastrar meu numero da lista",
      "me tira da lista stop",
      "nao me chame mais",
    ],
    chaves: [["pare", "mensagem"], ["tira", "lista"], ["descadastrar"], ["stop"], ["nao", "receber"], ["nao", "chame"]],
    pesoBase: 1.0,
  },
  {
    intencao: "pedido_humano",
    objecao: "pedido_humano",
    exemplos: [
      "quero falar direto com o ryan",
      "chama uma pessoa de verdade",
      "quero atendente humano",
      "passa para o ryan",
    ],
    chaves: [["falar", "ryan"], ["chama", "ryan"], ["humano"], ["pessoa", "verdade"], ["falar", "pessoa"], ["atendente"]],
    pesoBase: 0.96,
  },
  {
    intencao: "recusa_encerramento",
    objecao: "recusa_encerramento",
    exemplos: [
      "nao tenho interesse obrigado",
      "deixa quieto nao vou fazer",
      "pode encerrar nao quero",
      "valeu mas nao quero",
    ],
    chaves: [["nao", "interesse"], ["deixa", "quieto"], ["encerrar"], ["nao", "vou", "fazer"]],
    pesoBase: 0.9,
  },
  {
    intencao: "produto_nao_autorizado",
    objecao: "produto_nao_autorizado",
    exemplos: [
      "voces fazem credito com garantia de imovel ou veiculo",
      "posso colocar meu carro ou imovel como garantia",
      "financiamento de carro ou casa",
      "antecipacao de fgts ou consorcio",
    ],
    chaves: [["imovel"], ["veiculo"], ["carro"], ["moto"], ["fgts"], ["consorcio"], ["hipoteca"], ["casa", "garantia"]],
    pesoBase: 0.95,
  },
  {
    intencao: "garantia_aprovacao",
    objecao: "garantia_aprovacao",
    exemplos: [
      "me garante que vai aprovar hoje",
      "cai o dinheiro na conta na hora",
      "e aprovacao garantida mesmo",
    ],
    chaves: [["garante", "aprovar"], ["aprovacao", "garantida"], ["dinheiro", "hora"], ["aprovar", "hoje"]],
    pesoBase: 0.92,
  },
  {
    intencao: "receio_documentos",
    objecao: "receio_documentos",
    exemplos: [
      "nao quero mandar foto de documento pelo whatsapp",
      "nao passo documento cpf rg cnh",
      "medo de enviar contracheque",
    ],
    chaves: [["nao", "documento"], ["nao", "passo", "documento"], ["medo", "documento"], ["nao", "foto"], ["nao", "contracheque"]],
    pesoBase: 0.93,
  },
  {
    intencao: "experiencia_negativa_anterior",
    objecao: "experiencia_negativa_anterior",
    exemplos: [
      "ja me enganaram em outra financeira",
      "ja me enrolaram antes tive experiencia ruim",
      "outra empresa me prometeu e nao cumpriu",
    ],
    chaves: [["enganaram"], ["enrolaram"], ["experiencia", "ruim"], ["prejuizo"], ["golpearam"]],
    pesoBase: 0.9,
  },
  {
    intencao: "medo_golpe",
    objecao: "medo_golpe",
    exemplos: [
      "isso e golpe fraude estelionato",
      "voces pedem senha ou pix adiantado",
      "isso e seguro mesmo",
      "aham confia vai baixar sim",
    ],
    chaves: [["golpe"], ["fraude"], ["estelionato"], ["senha"], ["pix", "adiantado"], ["seguro"]],
    pesoBase: 0.9,
  },
  {
    intencao: "origem_numero",
    objecao: "desconfianca_empresa",
    exemplos: [
      "de onde voces tiraram meu numero",
      "como conseguiram meu contato telefone whatsapp",
      "onde pegaram meu numero",
      "como acharam meu contato",
    ],
    chaves: [["tiraram", "numero"], ["conseguiram", "numero"], ["pegaram", "numero"], ["acharam", "contato"], ["onde", "numero"], ["origem", "contato"]],
    pesoBase: 0.94,
  },
  {
    intencao: "trabalha_santander",
    objecao: "desconfianca_empresa",
    exemplos: [
      "voce trabalha no santander",
      "voces sao do banco santander",
      "e agencia do santander",
    ],
    chaves: [["trabalha", "santander"], ["trabalham", "santander"], ["banco", "santander"], ["do", "santander"], ["trabalha", "banco"]],
    pesoBase: 0.93,
  },
  {
    intencao: "identidade_quem_e",
    objecao: "desconfianca_empresa",
    exemplos: [
      "quem e voce",
      "quem esta falando",
      "voce e robo ou pessoa",
      "qual seu nome e empresa",
    ],
    chaves: [["quem", "voce"], ["quem", "falando"], ["quem", "fala"], ["robo"], ["cnpj"], ["nao", "conheco", "empresa"], ["nunca", "ouvi", "falar"]],
    pesoBase: 0.91,
  },
  {
    intencao: "gratuidade_ou_ps",
    objecao: "questionamento_remuneracao",
    exemplos: [
      "essa simulacao e totalmente gratuita",
      "e tudo de graca mesmo fechando",
      "por que voces cobram prestacao de servico 40%",
      "vou pagar alguma coisa antes boleto",
    ],
    chaves: [["gratis"], ["gratuito"], ["gratuita"], ["cobram"], ["cobranca"], ["prestacao", "servico"], ["pagar", "antes"], ["custo"], ["boleto"], ["comissao"], ["40%"]],
    pesoBase: 0.92,
  },
  {
    intencao: "preocupacao_prazo",
    objecao: "preocupacao_prazo",
    exemplos: [
      "e o prazo aumenta",
      "vai aumentar meu prazo de pagamento",
      "nao quero ficar mais anos pagando divida",
      "volta para 120 meses",
    ],
    chaves: [["prazo", "aumenta"], ["prazo", "aumentar"], ["prazo", "longo"], ["muito", "longo"], ["mais", "anos"], ["mais", "tempo"], ["120"], ["aumentar", "divida"], ["estender", "prazo"]],
    pesoBase: 0.94,
  },
  {
    intencao: "duvida_aumento_parcela",
    objecao: "duvida_aumento_parcela",
    exemplos: [
      "vai aumentar minha parcela mensal",
      "desconta mais todo mes",
      "continua a mesma parcela ou entra desconto adicional",
      "nao quero outro emprestimo com segunda parcela",
    ],
    chaves: [["parcela", "aumenta"], ["parcela", "aumentar"], ["desconta", "mais"], ["desconto", "adicional"], ["segunda", "parcela"], ["mesma", "parcela"], ["outro", "emprestimo"]],
    pesoBase: 0.93,
  },
  {
    intencao: "comparacao_proposta_banco",
    objecao: "comparacao_proposta_banco",
    exemplos: [
      "vou verificar direto no banco primeiro",
      "meu banco me ofereceu uma taxa",
      "outra financeira mandou proposta",
    ],
    chaves: [["verificar", "banco"], ["olhar", "banco"], ["conferir", "banco"], ["banco", "ofereceu"], ["gerente", "banco"], ["outra", "financeira"]],
    pesoBase: 0.91,
  },
  {
    intencao: "consultar_familiares",
    objecao: "consultar_familiares",
    exemplos: [
      "preciso conversar com meu marido antes",
      "vou falar com minha esposa e familia",
      "quero consultar meu filho antes de decidir",
    ],
    chaves: [["marido"], ["esposa"], ["conjuge"], ["familia"], ["familiares"], ["conversar", "filho"], ["conversar", "filha"], ["falar", "filho"]],
    pesoBase: 0.9,
  },
  {
    intencao: "tempo_para_pensar",
    objecao: "tempo_para_pensar",
    exemplos: [
      "quero pensar melhor com calma",
      "depois eu vejo me da um tempo",
      "estou ocupado agora falamos depois",
    ],
    chaves: [["pensar"], ["depois", "vejo"], ["com", "calma"], ["tempo"], ["ocupado"]],
    pesoBase: 0.88,
  },
  {
    intencao: "dificuldade_entender",
    objecao: "dificuldade_entender",
    exemplos: [
      "nao entendi nada explica mais simples",
      "como assim explica melhor devagar",
      "esta confuso nao compreendi",
    ],
    chaves: [["nao", "entendi"], ["explica", "simples"], ["explica", "melhor"], ["como", "assim"], ["confuso"], ["devagar"]],
    pesoBase: 0.91,
  },
  {
    intencao: "interesse_reduzir_parcela",
    objecao: "interesse_reduzir_parcela",
    exemplos: [
      "quero baixar diminuir reduzir minha parcela mensal",
      "aliviar o desconto na folha",
    ],
    chaves: [["baixar", "parcela"], ["diminuir", "parcela"], ["reduzir", "parcela"], ["aliviar", "desconto"]],
    pesoBase: 0.89,
  },
  {
    intencao: "interesse_obter_valor",
    objecao: "interesse_obter_valor",
    exemplos: [
      "quanto realmente sobra para mim",
      "quanto libera de troco",
      "preciso de um valor liquido",
    ],
    chaves: [["quanto", "sobra"], ["quanto", "libera"], ["troco"], ["valor", "liquido"], ["quanto", "fica"]],
    pesoBase: 0.89,
  },
  {
    intencao: "motivo_contato",
    objecao: "motivo_contato",
    exemplos: [
      "do que se trata",
      "qual o assunto ou motivo do contato",
      "sobre o que voce esta falando",
      "o que voce quer",
    ],
    chaves: [["trata"], ["assunto"], ["motivo", "contato"], ["sobre", "o", "que"], ["voce", "quer"]],
    pesoBase: 0.9,
  },
  {
    intencao: "ja_paguei_metade_recomecar",
    objecao: "ja_paguei_metade_recomecar",
    exemplos: [
      "se eu ja paguei metade por que comecaria tudo de novo",
      "ja paguei varias parcelas nao quero recomecar do zero",
      "porque voltar para o comeco do contrato",
    ],
    chaves: [["paguei", "metade"], ["comecaria", "novo"], ["comecar", "novo"], ["comecar", "novamente"], ["recomecar"], ["voltar", "comeco"], ["varias", "parcelas"]],
    pesoBase: 0.96,
  },
  {
    intencao: "vantagem_com_ps_40",
    objecao: "vantagem_com_ps_40",
    exemplos: [
      "se voces ganham 40 qual e a vantagem pra mim",
      "qual minha vantagem pagando 40 de prestacao de servico",
      "se fica 40 pra voces o que sobra pra mim",
    ],
    chaves: [["ganham", "40"], ["40", "vantagem"], ["vantagem", "40"], ["40%", "vantagem"], ["pagando", "40"]],
    pesoBase: 0.97,
  },
  {
    intencao: "resolver_sozinho_banco",
    objecao: "resolver_sozinho_banco",
    exemplos: [
      "por que eu nao resolveria isso sozinho no banco",
      "posso fazer direto no banco sem voces",
      "qual diferenca de fazer sozinho no aplicativo do banco",
    ],
    chaves: [["sozinho", "banco"], ["resolveria", "sozinho"], ["direto", "banco", "sem"], ["diretamente", "banco"], ["prefiro", "banco"], ["fazer", "sozinho"]],
    pesoBase: 0.97,
  },
  {
    intencao: "quero_diminuir_parcela_nao_dinheiro",
    objecao: "quero_diminuir_parcela_nao_dinheiro",
    exemplos: [
      "eu quero diminuir a parcela nao quero dinheiro",
      "so quero baixar a prestacao sem pegar troco",
      "nao preciso de dinheiro novo so parcela menor",
    ],
    chaves: [["diminuir", "parcela", "nao", "dinheiro"], ["baixar", "parcela", "sem"], ["parcela", "nao", "quero", "dinheiro"], ["so", "parcela", "menor"]],
    pesoBase: 0.98,
  },
  {
    intencao: "taxa_diminui_prazo_aumenta",
    objecao: "taxa_diminui_prazo_aumenta",
    exemplos: [
      "se a taxa diminui por que o prazo aumenta",
      "juros menor mas prazo maior por que",
      "nao entendo porque a taxa cai e o prazo sobe",
    ],
    chaves: [["taxa", "diminui", "prazo"], ["taxa", "cai", "prazo"], ["juros", "menor", "prazo", "maior"], ["prazo", "aumenta", "taxa"]],
    pesoBase: 0.98,
  },
  {
    intencao: "nao_fechar_fico_devendo",
    objecao: "nao_fechar_fico_devendo",
    exemplos: [
      "se eu nao fechar fico devendo alguma coisa",
      "tem multa ou cobranca se eu desistir da simulacao",
      "se eu cancelar antes de assinar pago algo",
    ],
    chaves: [["nao", "fechar", "devendo"], ["fico", "devendo"], ["desistir", "pago"], ["multa", "desistir"], ["se", "nao", "fechar"]],
    pesoBase: 0.98,
  },
  {
    intencao: "quanto_pago_total_fim",
    objecao: "quanto_pago_total_fim",
    exemplos: [
      "quanto vou pagar no total no fim disso tudo",
      "qual o custo total somando todas as parcelas",
      "no final das contas vou pagar quanto ao todo",
    ],
    chaves: [["pagar", "total"], ["total", "fim"], ["custo", "total"], ["final", "pagar", "quanto"], ["somando", "parcelas"]],
    pesoBase: 0.97,
  },
  {
    intencao: "oferecendo_dinheiro_ou_aumentando_divida",
    objecao: "oferecendo_dinheiro_ou_aumentando_divida",
    exemplos: [
      "voces estao oferecendo dinheiro ou aumentando minha divida",
      "isso e dinheiro gratis ou estou aumentando o que devo",
      "estao me vendendo mais divida",
    ],
    chaves: [["dinheiro", "aumentando", "divida"], ["oferecendo", "dinheiro", "divida"], ["aumentando", "minha", "divida"], ["mais", "divida"]],
    pesoBase: 0.98,
  },
  // 11 novas objeções para completar as 25 da entrevista com Ryan
  {
    intencao: "quase_terminando_pagar",
    objecao: "quase_terminando_pagar",
    exemplos: [
      "estou quase terminando de pagar meu contrato",
      "faltam poucas parcelas para quitar tudo",
      "ja esta acabando de pagar falta pouco",
    ],
    chaves: [["quase", "terminando"], ["terminando", "pagar"], ["acabando", "pagar"], ["faltam", "poucas", "parcelas"], ["quase", "quitado"]],
    pesoBase: 0.98,
  },
  {
    intencao: "valor_muito_baixo",
    objecao: "valor_muito_baixo",
    exemplos: [
      "achei o valor muito baixo",
      "muito pouco dinheiro nao vale a pena",
      "valor liberado veio baixo demais",
    ],
    chaves: [["valor", "muito", "baixo"], ["muito", "baixo"], ["valor", "baixo"], ["pouco", "dinheiro"]],
    pesoBase: 0.97,
  },
  {
    intencao: "preciso_valor_maior",
    objecao: "preciso_valor_maior",
    exemplos: [
      "preciso de um valor maior",
      "tem como liberar mais dinheiro",
      "quero um valor maior na simulacao",
    ],
    chaves: [["valor", "maior"], ["preciso", "maior"], ["liberar", "mais"], ["mais", "dinheiro"]],
    pesoBase: 0.97,
  },
  {
    intencao: "isso_e_refinanciamento",
    objecao: "isso_e_refinanciamento",
    exemplos: [
      "isso e refinanciamento",
      "voce esta falando de refinanciar meu contrato",
      "e um refin do consignado",
    ],
    chaves: [["refinanciamento"], ["refinanciar"], ["refin"]],
    pesoBase: 0.96,
  },
  {
    intencao: "outra_empresa_ofereceu_mais",
    objecao: "outra_empresa_ofereceu_mais",
    exemplos: [
      "outra empresa ofereceu mais",
      "um concorrente me passou valor maior",
      "outra financeira liberou mais dinheiro",
    ],
    chaves: [["outra", "empresa", "ofereceu"], ["concorrente"], ["ofereceu", "mais"], ["outra", "financeira", "mais"]],
    pesoBase: 0.98,
  },
  {
    intencao: "ocupado_agora",
    objecao: "ocupado_agora",
    exemplos: [
      "estou ocupado agora",
      "nao consigo falar agora estou na correria",
      "estou trabalhando me chama depois",
    ],
    chaves: [["ocupado", "agora"], ["ocupada", "agora"], ["correria"], ["nao", "consigo", "agora"], ["estou", "ocupado"]],
    pesoBase: 0.96,
  },
  {
    intencao: "deixar_outro_mes",
    objecao: "deixar_outro_mes",
    exemplos: [
      "vou deixar para outro mes",
      "so no proximo mes posso ver isso",
      "deixa para o mes que vem",
    ],
    chaves: [["outro", "mes"], ["proximo", "mes"], ["mes", "que", "vem"], ["deixar", "mes"]],
    pesoBase: 0.98,
  },
  {
    intencao: "quero_cancelar",
    objecao: "quero_cancelar",
    exemplos: [
      "quero cancelar",
      "pode cancelar tudo nao quero continuar",
      "cancela minha solicitacao",
    ],
    chaves: [["quero", "cancelar"], ["pode", "cancelar"], ["cancela"]],
    pesoBase: 0.98,
  },
  {
    intencao: "nao_quero_usar_margem",
    objecao: "nao_quero_usar_margem",
    exemplos: [
      "nao quero utilizar minha margem",
      "nao mexer na minha margem livre",
      "nao autorizo usar margem adicional",
    ],
    chaves: [["nao", "margem"], ["nao", "usar", "margem"], ["nao", "utilizar", "margem"], ["nao", "mexer", "margem"]],
    pesoBase: 0.99,
  },
  {
    intencao: "quero_entender_contrato",
    objecao: "quero_entender_contrato",
    exemplos: [
      "quero entender o contrato",
      "me explica os detalhes do contrato antes",
      "como funciona o contrato atual",
    ],
    chaves: [["entender", "contrato"], ["detalhes", "contrato"], ["explica", "contrato"]],
    pesoBase: 0.97,
  },
  {
    intencao: "por_que_120_e_144",
    objecao: "por_que_120_e_144",
    exemplos: [
      "por que existem 120 e 144 parcelas",
      "qual a diferenca entre 120 e 144 meses",
      "por que tem prazo de 120 e 144",
    ],
    chaves: [["120", "144"], ["diferenca", "120"], ["existem", "144"]],
    pesoBase: 0.99,
  },
]);

function detectarIronia(norm) {
  return /\b(?:aham|sei|confia|vai\s+baixar\s+sim|claro\s+que\s+e\s+(?:de\s+)?graca|papai\s+noel|conto\s+de\s+fadas|so\s+acredito\s+vendo)\b/.test(norm);
}

/**
 * Compreensão semântica contextual (zero dependência externa) com suporte
 * opcional a fallback estruturado de IA quando confiança < 0.72.
 */
export function compreenderMensagemSemantica(entrada = "") {
  const bruto = Array.isArray(entrada) ? entrada.join(" | ") : String(entrada ?? "");
  const { textoSemVocativo, vocativoIgnorado } = analisarERemoverVocativo(bruto);
  const { textoNormalizado, tokens, correcoes } = normalizarSemanticamente(textoSemVocativo);

  if (!textoNormalizado) {
    return {
      intencaoSemantica: "indefinida",
      objecaoCategoria: null,
      perguntaOriginalTipo: null,
      confianca: 0,
      vocativoIgnorado,
      correcoes,
      ironiaDetectada: false,
      textoNormalizado: "",
      tokens: [],
      candidatos: [],
    };
  }

  const tokenSet = new Set(tokens);
  const qTri = trigramasSet(textoNormalizado);
  const ironiaDetectada = detectarIronia(textoNormalizado);

  // Guarda explícita para "não quero aumentar/mandar/outro empréstimo" não virar recusa
  const negacaoEscopada = /\bnao\s+(?:quero|vou)\s+(?:aumentar|passar|mandar|enviar|outro|mais\s+divida)\b/.test(textoNormalizado);

  const pontuados = PROTOTIPOS_SEMANTICOS.map((p) => {
    if (p.intencao === "recusa_encerramento" && negacaoEscopada) {
      return { p, score: 0 };
    }
    // Verifica se algum grupo de conceitos-chave está presente (ordem livre!)
    let hitChave = 0;
    for (const grupo of p.chaves) {
      if (grupo.every((g) => tokenSet.has(g) || textoNormalizado.includes(g))) {
        hitChave = Math.max(hitChave, 0.52 + grupo.length * 0.08);
      }
    }
    let simMax = 0;
    for (const ex of p.exemplos) {
      const sTri = jaccard(qTri, trigramasSet(ex));
      const exTok = new Set(ex.split(" "));
      const sTok = jaccard(tokenSet, exTok);
      simMax = Math.max(simMax, sTok * 0.6 + sTri * 0.4);
    }
    let ironiaBoost = ironiaDetectada && p.intencao === "medo_golpe" ? 0.55 : 0;
    // Prioridade pragmática quando há combinação (ex.: "vc trbalha no sntander?" > "quem e voce")
    const score = (hitChave + simMax * 0.45 + ironiaBoost) * p.pesoBase;
    return { p, score: Math.round(score * 1000) / 1000 };
  })
    .filter((x) => x.score >= 0.38)
    .sort((a, b) => b.score - a.score);

  const melhor = pontuados[0];
  if (!melhor) {
    return {
      intencaoSemantica: "indefinida",
      objecaoCategoria: null,
      perguntaOriginalTipo: null,
      confianca: 0.35,
      vocativoIgnorado,
      correcoes,
      ironiaDetectada,
      textoNormalizado,
      tokens,
      candidatos: [],
    };
  }

  return {
    intencaoSemantica: melhor.p.intencao,
    objecaoCategoria: melhor.p.objecao,
    perguntaOriginalTipo: melhor.p.intencao,
    confianca: Math.min(0.98, Math.round(melhor.score * 100) / 100),
    vocativoIgnorado,
    correcoes,
    ironiaDetectada,
    textoNormalizado,
    tokens,
    candidatos: pontuados.slice(0, 3).map((x) => ({ intencao: x.p.intencao, score: x.score })),
  };
}

/**
 * Diferencia semanticamente as 10 aberturas comerciais (Missão 04.3 Seção 3).
 * REGRA: em `motivo_contato`, `pode_falar`, `sou_eu_mesma`, `o_que_voce_quer`
 * e `bom_dia_tudo_bem`, JAMAIS classifica como medo_golpe (zero Pix/senha!).
 */
export function classificarAberturaComercial(
  texto = "",
  { jaSeApresentou = false, identidadeConfirmada = false } = {}
) {
  const { textoSemVocativo, vocativoIgnorado } = analisarERemoverVocativo(texto);
  const { textoNormalizado, correcoes } = normalizarSemanticamente(textoSemVocativo);
  const s = textoNormalizado;

  if (!s) {
    return { tipo: null, ehAbertura: false, confirmaIdentidade: false, podeDivulgarContrato: false, permiteMencaoSeguranca: false, vocativoIgnorado, correcoes };
  }

  // Não trata como abertura se já há comando avançado (autorização/recusa/opt-out/proposta)
  if (/\b(?:autorizo|pode\s+solicitar|pode\s+puxar|pode\s+simular|pare\s+de\s+mandar|nao\s+tenho\s+interesse|tira\s+da\s+lista|opcao\s+\d|documentos?\s+precisa|quanto\s+tempo\s+demora)\b/.test(s)) {
    return { tipo: null, ehAbertura: false, confirmaIdentidade: false, podeDivulgarContrato: identidadeConfirmada, permiteMencaoSeguranca: false, vocativoIgnorado, correcoes };
  }

  const testa = (rx) => rx.test(s);

  if (testa(/\b(?:golpe|fraude|estelionato|picareta|furada|clonar|pedem\s+senha|pix\s+adiantado)\b/)) {
    return { tipo: "medo_golpe", ehAbertura: true, confirmaIdentidade: false, podeDivulgarContrato: identidadeConfirmada, permiteMencaoSeguranca: true, vocativoIgnorado, correcoes };
  }
  if (testa(/\b(?:quem\s+(?:te\s+)?passou|quem\s+(?:te\s+)?deu|quem\s+indicou).{0,20}(?:contato|numero|telefone|whatsapp)?\b/)) {
    return { tipo: "quem_passou_contato", ehAbertura: true, confirmaIdentidade: false, podeDivulgarContrato: identidadeConfirmada, permiteMencaoSeguranca: false, vocativoIgnorado, correcoes };
  }
  if (testa(/\b(?:como|de\s+onde|onde).{0,20}(?:conseguiram|conseguiu|tiraram|tirou|pegaram|pegou|acharam|achou).{0,18}(?:numero|contato|telefone|whatsapp)\b/)) {
    return { tipo: "origem_numero", ehAbertura: true, confirmaIdentidade: false, podeDivulgarContrato: identidadeConfirmada, permiteMencaoSeguranca: false, vocativoIgnorado, correcoes };
  }
  if (testa(/\b(?:trabalha|trabalham|funcionario|agencia|e\s+do|sao\s+do).{0,18}(?:banco|santander|bradesco|caixa)\b/)) {
    return { tipo: "trabalha_santander", ehAbertura: true, confirmaIdentidade: false, podeDivulgarContrato: identidadeConfirmada, permiteMencaoSeguranca: false, vocativoIgnorado, correcoes };
  }
  if (testa(/\b(?:quem\s+e\s*(?:voce)?|quem\s+esta\s+falando|quem\s+fala|qual\s+seu\s+nome|voce\s+e\s+robo)\b/)) {
    const confirma = /\b(?:sou\s+eu|sim|e\s+eu|pode\s+falar)\b/.test(s);
    return { tipo: "quem_e", ehAbertura: true, confirmaIdentidade: confirma, podeDivulgarContrato: identidadeConfirmada || confirma, permiteMencaoSeguranca: false, vocativoIgnorado, correcoes };
  }
  if (testa(/\b(?:do\s+que\s+se\s+trata|qual\s+(?:o\s+)?assunto|sobre\s+o\s+que|motivo\s+do\s+contato|que\s+assunto)\b/)) {
    const confirma = /\b(?:sou\s+eu|sim|e\s+ela|e\s+ele)\b/.test(s);
    return { tipo: "motivo_contato", ehAbertura: true, confirmaIdentidade: confirma, podeDivulgarContrato: identidadeConfirmada || confirma, permiteMencaoSeguranca: false, vocativoIgnorado, correcoes };
  }
  if (testa(/\b(?:o\s+que\s+voce\s+quer|fala\s+logo|o\s+que\s+e\s+isso|que\s+voce\s+precisa)\b/)) {
    return { tipo: "o_que_voce_quer", ehAbertura: true, confirmaIdentidade: false, podeDivulgarContrato: identidadeConfirmada, permiteMencaoSeguranca: false, vocativoIgnorado, correcoes };
  }
  if (testa(/\b(?:sou\s+eu(?:\s+mesm[oa])?|e\s+eu(?:\s+mesm[oa])?|e\s+ela|e\s+ele|sim\s+sou\s+eu|falando\s+com\s+ela|falando\s+com\s+ele|^sim$|^isso$)\b/)) {
    return { tipo: "sou_eu_mesma", ehAbertura: true, confirmaIdentidade: true, podeDivulgarContrato: true, permiteMencaoSeguranca: false, vocativoIgnorado, correcoes };
  }
  if (testa(/\b(?:pode\s+falar|pode\s+dizer|diga|fala\s+ai|estou\s+ouvindo|pode\s+mandar)\b/) && !jaSeApresentou) {
    return { tipo: "pode_falar", ehAbertura: true, confirmaIdentidade: false, podeDivulgarContrato: identidadeConfirmada, permiteMencaoSeguranca: false, vocativoIgnorado, correcoes };
  }
  if (testa(/\b(?:bom\s+dia|boa\s+tarde|boa\s+noite|oi|ola|opa|tudo\s+bem|tudo\s+certo|e\s+voce)\b/) && s.split(" ").length <= 7 && !jaSeApresentou) {
    return { tipo: "bom_dia_tudo_bem", ehAbertura: true, confirmaIdentidade: false, podeDivulgarContrato: identidadeConfirmada, permiteMencaoSeguranca: false, vocativoIgnorado, correcoes };
  }

  return { tipo: null, ehAbertura: false, confirmaIdentidade: false, podeDivulgarContrato: identidadeConfirmada, permiteMencaoSeguranca: false, vocativoIgnorado, correcoes };
}

const PADROES_PERGUNTAS_MULTIPLAS = Object.freeze([
  { id: "tempo_processo", rx: /\b(?:quanto\s+tempo\s+(?:demora|leva)|tempo\s+(?:que\s+)?demora|demora\s+muito|em\s+quantos\s+dias|prazo\s+(?:para|de)\s+(?:retorno|simulacao|liberacao|cair)|quando\s+(?:sai|cai|recebo))\b/ },
  { id: "documentos_necessarios", rx: /\b(?:quais\s+documentos?|que\s+documentos?|documentos?\s+(?:precisa|necessarios?|mando|envio)|precisa\s+de\s+(?:qual|quais|algum)?\s*(?:documento|foto|rg|cnh|contracheque))\b/ },
  { id: "quem_e", rx: /\b(?:quem\s+e\s*(?:voce)?|quem\s+esta\s+falando|quem\s+fala|qual\s+seu\s+nome|voce\s+e\s+robo)\b/ },
  { id: "motivo_contato", rx: /\b(?:do\s+que\s+se\s+trata|qual\s+(?:o\s+)?assunto|sobre\s+o\s+que|o\s+que\s+voce\s+quer|motivo\s+do\s+contato)\b/ },
  { id: "origem_numero", rx: /\b(?:como|de\s+onde|onde|quem).{0,22}(?:conseguiram|conseguiu|tiraram|tirou|pegaram|pegou|acharam|passou|deu).{0,18}(?:numero|contato|telefone|whatsapp)\b/ },
  { id: "trabalha_banco", rx: /\b(?:trabalha|trabalham|funcionario|agencia|sao\s+do|e\s+do).{0,18}(?:banco|santander|bradesco|caixa)\b/ },
  { id: "medo_golpe", rx: /\b(?:golpe|fraude|estelionato|seguro\s+mesmo|pedem\s+senha|pix\s+adiantado)\b/ },
  { id: "aumenta_parcela", rx: /\b(?:parcela.{0,16}aumenta|aumenta.{0,16}parcela|desconta\s+mais|desconto\s+adicional|segunda\s+parcela|mesma\s+parcela)\b/ },
  { id: "taxa_vs_prazo", rx: /\b(?:taxa.{0,22}(?:diminui|cai|menor).{0,24}prazo.{0,18}(?:aumenta|maior|sobe)|prazo.{0,20}aumenta.{0,20}taxa)\b/ },
  { id: "aumenta_prazo", rx: /\b(?:prazo.{0,16}aumenta|aumenta.{0,16}prazo|mais\s+meses|mais\s+anos|120\s+meses|esticar\s+prazo|alongar\s+prazo)\b/ },
  { id: "vantagem_com_ps_40", rx: /\b(?:ganham\s+40|40%.{0,22}vantagem|vantagem.{0,22}40|se\s+voces\s+ganham\s+40)\b/ },
  { id: "custo_ps", rx: /\b(?:por\s*que.{0,16}cobram|prestacao\s+de\s+servico|tem\s+custo|quanto\s+voces\s+ganham|gratis|gratuito|gratuitamente|de\s+graca|pago\s+alguma|cobra\s+40)\b/ },
  { id: "quanto_libera", rx: /\b(?:quanto\s+(?:realmente\s+)?(?:sobra|libera|fica|recebo|da\s+pra\s+tirar)|valor\s+de\s+troco)\b/ },
  { id: "resolver_sozinho_banco", rx: /\b(?:resolveria|resolver|fazer).{0,20}sozinho.{0,18}banco|direto\s+no\s+banco\s+sem\s+voces\b/ },
  { id: "comparacao_banco", rx: /\b(?:comparar|conferir|verificar|ver|olhar).{0,18}(?:no\s+)?banco|proposta\s+do\s+banco\b/ },
  { id: "por_que_recomecar", rx: /\b(?:paguei\s+metade|comecaria\s+(?:tudo\s+)?de\s+novo|comecar\s+(?:tudo\s+)?de\s+novo|recomecar)\b/ },
  { id: "diminuir_parcela_sem_troco", rx: /\b(?:diminuir|baixar|reduzir).{0,16}parcela.{0,24}(?:nao\s+quero\s+dinheiro|sem\s+troco|sem\s+pegar|nao\s+preciso\s+de\s+dinheiro)\b/ },
  { id: "sem_compromisso_divida", rx: /\b(?:nao\s+fechar|desistir|cancelar).{0,22}(?:devendo|pago|cobranca|multa)|fico\s+devendo\b/ },
  { id: "custo_total", rx: /\b(?:quanto\s+vou\s+pagar\s+no\s+total|custo\s+total|no\s+fim\s+disso\s+tudo|total\s+pago)\b/ },
  { id: "dinheiro_ou_mais_divida", rx: /\b(?:oferecendo\s+dinheiro|aumentando\s+(?:a\s+|minha\s+)?divida|mais\s+divida)\b/ },
  { id: "como_funciona", rx: /\b(?:como\s+funciona|como\s+assim|nao\s+entendi|explica\s+melhor|explica\s+mais\s+simples)\b/ },
]);

/**
 * Extrai TODAS as perguntas distintas numa mensagem (ou rajada), acumulando
 * com `pendentesAnteriores` sem perder nenhuma dúvida até que seja respondida.
 */
export function extrairPerguntasPendentes(texto = "", pendentesAnteriores = []) {
  const bruto = Array.isArray(texto) ? texto.join(" | ") : String(texto ?? "");
  const { textoNormalizado } = normalizarSemanticamente(bruto);
  const encontradas = new Set(Array.isArray(pendentesAnteriores) ? pendentesAnteriores.filter(Boolean) : []);
  const novasNoTurno = [];

  for (const item of PADROES_PERGUNTAS_MULTIPLAS) {
    if (item.rx.test(textoNormalizado)) {
      if (item.id === "taxa_vs_prazo") {
        // Mais específico substitui o genérico "aumenta_prazo" se ambos casaram
        if (!novasNoTurno.includes("taxa_vs_prazo")) novasNoTurno.push("taxa_vs_prazo");
        encontradas.add("taxa_vs_prazo");
        continue;
      }
      if (item.id === "aumenta_prazo" && novasNoTurno.includes("taxa_vs_prazo")) continue;
      if (item.id === "custo_ps" && novasNoTurno.includes("vantagem_com_ps_40")) continue;
      if (item.id === "comparacao_banco" && novasNoTurno.includes("resolver_sozinho_banco")) continue;
      novasNoTurno.push(item.id);
      encontradas.add(item.id);
    }
  }

  return {
    novasNoTurno,
    todasPendentes: [...encontradas],
    ehMultipla: novasNoTurno.length >= 2 || encontradas.size >= 2,
  };
}
