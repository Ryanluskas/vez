import { detectarTomCliente, ehRespostaRepetitiva, similaridadeTextual } from "../comercial/personalidade.js";

/**
 * ============================================================================
 * INTELIGÊNCIA CONVERSACIONAL — VEZ (FASE 2)
 *
 * Responsável por:
 * - Corrigir erros comuns de digitação do WhatsApp brasileiro (sem mexer em
 *   números ou nomes próprios)
 * - Agrupar mensagens consecutivas em um turno coeso
 * - Identificar múltiplas intenções em uma única mensagem
 * - Interpretar respostas citadas ou curtas ("esse", "a de 84", "uns 4 mil")
 * - Detectar perguntas abertas, dúvidas repetidas, mudanças de assunto,
 *   retomadas após horas/dias, nível de conhecimento e sinais de insegurança
 * ============================================================================
 */

const CORRECOES_DIGITACAO = [
  [/\b(?:qnt|qto|qnts|qtos|qunto|qauanto|qaundo)\b/gi, (m) => (/qaundo/i.test(m) ? "quando" : "quanto")],
  [/\b(?:pq|prq|pke)\b/gi, "porque"],
  [/\b(?:vc|vce)\b/gi, "você"],
  [/\b(?:vcs|vces)\b/gi, "vocês"],
  [/\b(?:tb|tbm|tmb)\b/gi, "também"],
  [/\b(?:pfv|pfvr|pfr|pf)\b/gi, "por favor"],
  [/\b(?:blz|bleza)\b/gi, "beleza"],
  [/\b(?:vlw|valw)\b/gi, "valeu"],
  [/\b(?:msg|mnsg|msgn)\b/gi, "mensagem"],
  [/\b(?:hj)\b/gi, "hoje"],
  [/\b(?:cmg)\b/gi, "comigo"],
  [/\b(?:ctg)\b/gi, "contigo"],
  [/\b(?:dnv)\b/gi, "de novo"],
  [/\b(?:naum|nao|ñ)\b/gi, "não"],
  [/\b(?:simulaç[aã]o|simulacao|simulaco|simulaao|simulaçao)\b/gi, "simulação"],
  [/\b(?:parssela|parsela|parcera|parcla|prc)\b/gi, "parcela"],
  [/\b(?:jurus|juroz)\b/gi, "juros"],
  [/\b(?:contracheke|contracheq|contra-cheque|contra cheque|holeriti|holerit)\b/gi, "contracheque"],
  [/\b(?:extrato d margem|estrat[o] de margem|extrto)\b/gi, "extrato de margem"],
  [/\b(?:documnto|documeto|documetno|documentos?|docs?)\b/gi, "documento"],
  [/\b(?:wuero|qeuro|qero|kero)\b/gi, "quero"],
  [/\b(?:entend|entendi?)\b/gi, (m) => m],
  [/\b(?:segurnca|seguraca|segurnaça)\b/gi, "segurança"],
  [/\b(?:golp|gopel)\b/gi, "golpe"],
  [/\b(?:obrigad[uo]|obg|obgd|obr)\b/gi, "obrigado"],
  [/\b(?:consignad[uo]|consigando|consigado)\b/gi, "consignado"],
  [/\b(?:refinanciameto|refinanciamento|refin)\b/gi, "refinanciamento"],
  [/\b(?:portabilidde|portablidade)\b/gi, "portabilidade"],
  [/\b(?:amnh|amanh)\b/gi, "amanhã"],
  [/\b(?:agpra|agr)\b/gi, "agora"],
  [/\b(?:intao|entao|entaum)\b/gi, "então"],
  [/\b(?:mto|mt)\b/gi, "muito"],
  [/\b(?:tdo|td)\b/gi, "tudo"],
];

function normalizar(texto = "") {
  return String(texto)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

/**
 * Corrige abreviações e erros frequentes de digitação PT-BR sem alterar dígitos.
 */
export function corrigirErrosDigitacao(texto = "") {
  let resultado = String(texto ?? "");
  for (const [padrao, troca] of CORRECOES_DIGITACAO) {
    resultado = resultado.replace(padrao, troca);
  }
  return resultado.replace(/\s+/g, " ").trim();
}

/**
 * Agrupa uma rajada de mensagens consecutivas do mesmo cliente em um turno coeso.
 */
export function agruparMensagensConsecutivas(mensagens = []) {
  const itens = (Array.isArray(mensagens) ? mensagens : [])
    .map((m) => (typeof m === "string" ? { texto: m } : m))
    .filter((m) => m && typeof m.texto === "string" && m.texto.trim());

  if (itens.length === 0) {
    return {
      textoAgrupado: "",
      mensagensOriginais: [],
      quantidade: 0,
      mensagemCitada: null,
      ehRajada: false,
    };
  }

  const ordenadas = [...itens].sort((a, b) => (a.deslocamentoMs ?? 0) - (b.deslocamentoMs ?? 0));
  const textos = ordenadas.map((m) => m.texto.trim());
  const textoAgrupado = textos.join(" ");
  const citada = ordenadas.find((m) => m.mensagemCitada)?.mensagemCitada ?? null;

  return {
    textoAgrupado,
    mensagensOriginais: textos,
    quantidade: textos.length,
    mensagemCitada: citada,
    ehRajada: textos.length > 1,
  };
}

const PADROES_INTENCOES = [
  ["opt_out", /\b(?:pare|parar|stop|sair da lista|descadastr\w*|desinscrev\w*|nao me (?:mande|chame|envie|procure)|nao quero mais (?:receber|mensagem|contato)|excluir? meu numero|tire meu numero)\b/],
  ["pedido_humano", /\b(?:falar com (?:um )?(?:humano|atendente|consultor|pessoa|gerente)|atendente de verdade|pessoa de verdade|nao quero falar com robo|me passa pro consultor)\b/],
  ["identidade_assistente", /\b(?:(?:voce|vc) e (?:robo|ia|bot|maquina|humano|gente)|quem (?:esta|ta) falando|com quem (?:eu )?falo|sou robo|e inteligencia artificial|e atendimento automatico)\b/],
  ["origem_contato", /\b(?:como (?:voce|vc|voces) consegu\w* meu (?:numero|telefone|contato|zap)|onde consegu\w* meu (?:numero|telefone)|de onde (?:tirou|pegaram|conseguiu) meu numero)\b/],
  ["suspeita_golpe", /\b(?:golpe|fraude|estelionato|golpista|empresa falsa|nao confio|isso e seguro|pode confiar|clonar)\b/],
  ["duvida_cnpj", /\b(?:cnpj|razao social|onde fica o escritorio|endereco|sede|cadastro da empresa)\b/],
  ["boleto_antecipado", /\b(?:boleto|pagamento adiantado|pagar antes|depositar antes|pix antes|cobranca antes|taxa antes|sinal antes|adiantamento)\b/],
  ["custo_cet_ps", /\b(?:cet|custo efetivo total|custo total|prestacao de servico|\bps\b|honorarios|taxa de assessoria|iof|encargos|tributos|impostos|soma de todas as parcelas|divida total|valor total da divida)\b/],
  ["duvida_assinatura", /\b(?:como funciona a assinatura|link oficial|biometria|app do banco|aplicativo do banco|link estranho)\b/],
  ["prazo_liberacao", /\b(?:cai hoje|ainda hoje|ate (?:as )?\d{1,2}h|pix hoje|quantos dias|quanto tempo demora|demora quanto|prazo (?:de|para) (?:cair|deposito|liberacao)|cai via pix|ted)\b/],
  ["como_funciona", /\b(?:como funciona|reduz\w* (?:de )?parcela|reducao de parcela|aliviar meu consignado|diminuir o desconto|melhorar a taxa|e um novo emprestimo|emprestimo de novo)\b/],
  ["parcela_diminui", /\b(?:parcela (?:pode |vai )?(?:diminuir|baixar|abaixar|reduzir|cair)|diminuir a parcela|abaixar a parcela|baixar a parcela|menor parcela)\b/],
  ["desconto_adicional", /\b(?:desconto adicional|outro desconto|mais um desconto|vai somar outra parcela|desconta duas vezes|aumenta o desconto|novo desconto na folha)\b/],
  ["onde_encontrar_doc", /\b(?:onde (?:eu )?(?:acho|encontro|pego|baixo|vejo|consigo)|como (?:eu )?(?:baixo|tiro|pego|gero)|qual aplicativo|meu inss|sougov|nao sei onde fica|nao sei tirar)\b/],
  ["print_incorreto", /\b(?:print (?:errado|incorreto)|mandei (?:a )?tela inicial|print cortado|foto borrada|ilegivel|nao era esse|mandei errado)\b/],
  ["envio_documento", /\b(?:mandei|enviei|segue o|ta ai o|acabei de mandar|ja mandei|anexei)\b.{0,30}\b(?:extrato|contracheque|holerite|rg|cnh|documento|comprovante|print|foto|pdf)\b/],
  ["autoriza_lista_docs", /\b(?:pode mandar (?:a )?lista|quais documentos|que documentos|o que preciso mandar|o que eu preciso|me passa os documentos|pode me falar os docs)\b/],
  ["confirmacao_identidade", /\b(?:sim,? sou eu|sou eu mesmo|isso,? sou eu|pode falar comigo|fala comigo|aqui e o |aqui e a |e eu mesmo)\b/],
  ["autoriza_explicacao", /\b(?:pode explicar|pode me explicar|me explica|quero entender|pode falar|manda a explicacao)\b/],
  ["interesse_simulacao", /\b(?:quero (?:ver|saber|fazer) (?:a )?simulacao|pode simular|faz a simulacao|quero simular|tenho interesse|gostaria de ver quanto|pode conferir|pode verificar)\b/],
  ["pergunta_valor", /\b(?:quanto libera|quanto fica|valor da parcela|qual (?:o )?valor|quanto sobra|troco|taxa nominal|taxa liquida)\b/],
  ["confirmacao_formalizacao", /\b(?:confirmo|de acordo|entendi e confirmo|pode dar andamento|quero fechar essa|fechado|pode seguir com essa|aceito essa condicao|confirmo a escolha)\b/],
  ["recusa_oferta", /\b(?:nao tenho interesse|nao quero|prefiro deixar como esta|nao vou mexer|nao quero agora|desisti)\b/],
  ["adiar_familia", /\b(?:vou pensar|falar com (?:a |o )?(?:minha |meu )?(?:esposa|marido|familia|filho|filha)|depois eu vejo|amanha eu falo)\b/],
  ["saudacao", /\b(?:bom dia|boa tarde|boa noite|oi+|ola|opa|tudo bem|tudo bom)\b/],
  ["agradecimento_pos_venda", /\b(?:obrigad[oa]|valeu|caiu na conta|deu tudo certo|recebi o dinheiro|otimo atendimento|muito obrigado)\b/],
];

/**
 * Identifica todas as intenções presentes na mensagem (suporta múltiplas intenções no mesmo turno).
 */
export function identificarMultiplasIntencoes(texto = "", { corrigido = null } = {}) {
  const base = corrigido ?? corrigirErrosDigitacao(texto);
  const s = normalizar(base);
  const encontradas = [];
  for (const [nome, padrao] of PADROES_INTENCOES) {
    if (padrao.test(s)) {
      encontradas.push(nome);
    }
  }
  if (encontradas.length === 0 && /\?/.test(texto)) {
    encontradas.push("pergunta_aberta");
  }
  return encontradas;
}

/**
 * Resolve uma resposta curta ou citada contra a mensagem citada ou alternativas da simulação.
 */
export function resolverRespostaCitada(texto = "", mensagemCitada = null, memoria = null) {
  const s = normalizar(corrigirErrosDigitacao(texto));
  const alternativas = Array.isArray(memoria?.simulacao?.alternativas)
    ? memoria.simulacao.alternativas
    : [];

  // Escolha de alternativa por prazo (ex.: "a de 84", "84 meses", "primeira", "segunda")
  if (alternativas.length > 0) {
    const prazoMatch = /\b(\d{2,3})\s*(?:meses|x|vezes|parcelas)?\b/.exec(s);
    if (prazoMatch) {
      const prazoNum = Number(prazoMatch[1]);
      const achada = alternativas.find((alt) => Number(String(alt.prazo ?? "").replace(/\D/g, "")) === prazoNum);
      if (achada) {
        return { tipo: "escolha_alternativa", alternativa: achada, criterio: "prazo" };
      }
    }

    // Escolha por valor aproximado (ex.: "uns 4 mil", "perto de 4.200", "a de 3800")
    const valorMil = /\b(?:uns|perto de|aproximad\w*|tipo|a de|esse de)?\s*(?:r\$\s*)?(\d+(?:[.,]\d+)?)\s*mil\b/.exec(s);
    const valorNumMatch = !valorMil
      ? /\b(?:uns|perto de|a de|opcao de|o de)?\s*(?:r\$\s*)?(\d{3,5}(?:[.,]\d{2})?)\b/.exec(s)
      : null;

    if (valorMil || valorNumMatch) {
      const alvo = valorMil
        ? Number(valorMil[1].replace(",", ".")) * 1000
        : Number(valorNumMatch[1].replace(/\./g, "").replace(",", "."));
      if (Number.isFinite(alvo) && alvo > 0) {
        let melhor = null;
        let menorDiff = Infinity;
        for (const alt of alternativas) {
          const bruto = String(alt.valor_liquido ?? alt.valor ?? alt.liquido ?? "");
          const limpo = bruto.replace(/[^\d.,]/g, "");
          const num = limpo.includes(",")
            ? Number(limpo.replace(/\./g, "").replace(",", "."))
            : Number(limpo);
          if (!Number.isFinite(num)) continue;
          const diff = Math.abs(num - alvo);
          const tolerancia = Math.max(800, num * 0.25);
          if (diff <= tolerancia && diff < menorDiff) {
            menorDiff = diff;
            melhor = alt;
          }
        }
        if (melhor) {
          return { tipo: "escolha_alternativa", alternativa: melhor, criterio: "valor_aproximado", valorMencionado: alvo };
        }
      }
    }

    if (/\b(?:primeira|opcao 1|opção 1|a 1)\b/.test(s)) {
      return { tipo: "escolha_alternativa", alternativa: alternativas[0], criterio: "ordinal" };
    }
    if (alternativas.length >= 2 && /\b(?:segunda|opcao 2|opção 2|a 2)\b/.test(s)) {
      return { tipo: "escolha_alternativa", alternativa: alternativas[1], criterio: "ordinal" };
    }
  }

  if (mensagemCitada && typeof mensagemCitada === "string" && mensagemCitada.trim()) {
    if (/^(?:sim|isso|pode|confirmo|ok|beleza|quero|esse|essa|fechado)[.!?, ]*$/.test(s)) {
      return { tipo: "confirmacao_citada", referencia: mensagemCitada.trim() };
    }
    if (/^(?:nao|prefiro nao|deixa quieto|agora nao)[.!?, ]*$/.test(s)) {
      return { tipo: "recusa_citada", referencia: mensagemCitada.trim() };
    }
    return { tipo: "comentario_sobre_citacao", referencia: mensagemCitada.trim() };
  }

  return null;
}

/**
 * Classifica o nível de conhecimento do cliente sobre consignado com base no vocabulário.
 */
function inferirNivelConhecimento(texto = "") {
  const s = normalizar(texto);
  if (/\b(?:cet|iof|taxa nominal|taxa efetiva|amortizacao|portabilidade|refinanciamento|averbacao|margem consignavel)\b/.test(s)) {
    return "avancado";
  }
  if (/\b(?:nao entendi|como funciona|o que e isso|nao sei onde|me explica simples|meu filho|meu anjo)\b/.test(s)) {
    return "iniciante";
  }
  return "intermediario";
}

/**
 * Análise completa do turno conversacional (curto + longo prazo).
 */
export function analisarEstadoConversacional({
  texto = "",
  mensagemCitada = null,
  historico = [],
  memoria = null,
  atrasoMs = 0,
} = {}) {
  const textoCorrigido = corrigirErrosDigitacao(texto);
  const intencoes = identificarMultiplasIntencoes(texto, { corrigido: textoCorrigido });
  const tomCliente = detectarTomCliente(texto, historico);
  const referenciaCitada = resolverRespostaCitada(textoCorrigido, mensagemCitada, memoria);

  const perguntasDetectadas = String(texto ?? "")
    .split(/(?<=[?!])\s+|\n+/)
    .map((p) => p.trim())
    .filter((p) => p.includes("?"));

  // Verifica se a dúvida já foi feita pelo cliente antes na conversa
  const falasAnterioresCliente = (Array.isArray(historico) ? historico : [])
    .filter((m) => m && (m.direcao === "recebida" || m.quem === "cliente"))
    .map((m) => String(m.texto ?? ""))
    .filter(Boolean);

  const duvidaRepetida = falasAnterioresCliente.some((ant) => similaridadeTextual(texto, ant) >= 0.55);

  // Detecta mudança de assunto em relação às últimas mensagens do cliente
  const ultimaFala = falasAnterioresCliente.at(-1) ?? "";
  const intencoesAnteriores = ultimaFala ? identificarMultiplasIntencoes(ultimaFala) : [];
  const mudancaAssunto =
    intencoesAnteriores.length > 0 &&
    intencoes.length > 0 &&
    !intencoes.includes("saudacao") &&
    !intencoes.some((i) => intencoesAnteriores.includes(i));

  const retomadaAposPausa = Number(atrasoMs) >= 6 * 3_600_000;
  const nivelConhecimento = inferirNivelConhecimento(textoCorrigido);
  const sinalInseguranca = intencoes.some((i) =>
    ["suspeita_golpe", "duvida_cnpj", "boleto_antecipado", "duvida_assinatura", "origem_contato"].includes(i)
  );

  // Extrai respostas anteriores do bot para anti-repetição
  const respostasBotAnteriores = (Array.isArray(historico) ? historico : [])
    .filter((m) => m && (m.direcao === "enviada" || m.quem === "Vez"))
    .map((m) => String(m.texto ?? ""))
    .filter(Boolean);

  // Perguntas abertas ainda não endereçadas pela última fala do bot
  const perguntasAbertas = perguntasDetectadas.filter((p) => {
    const ultimaBot = respostasBotAnteriores.at(-1) ?? "";
    if (!ultimaBot) return true;
    return similaridadeTextual(p, ultimaBot) < 0.25;
  });

  const PRIORIDADE_DUVIDA = [
    "opt_out",
    "pedido_humano",
    "suspeita_golpe",
    "boleto_antecipado",
    "custo_cet_ps",
    "origem_contato",
    "duvida_cnpj",
    "identidade_assistente",
    "duvida_assinatura",
    "print_incorreto",
    "onde_encontrar_doc",
    "desconto_adicional",
    "parcela_diminui",
    "prazo_liberacao",
    "como_funciona",
    "confirmacao_formalizacao",
    "autoriza_lista_docs",
    "pergunta_valor",
    "interesse_simulacao",
    "recusa_oferta",
    "adiar_familia",
  ];

  const duvidaPrincipal =
    PRIORIDADE_DUVIDA.find((p) => intencoes.includes(p)) ?? intencoes[0] ?? null;

  return {
    textoCorrigido,
    intencoes,
    perguntasDetectadas,
    perguntasAbertas,
    duvidaPrincipal,
    duvidaRepetida,
    mudancaAssunto,
    retomadaAposPausa,
    nivelConhecimento,
    sinalInseguranca,
    tomCliente,
    referenciaCitada,
    respostasBotAnteriores,
    respostaBotRepetitiva: (candidata) => ehRespostaRepetitiva(candidata, respostasBotAnteriores),
  };
}

/**
 * Consolida mensagens consecutivas do cliente (ex.: "Mas desconta mais?" /
 * "Continua a mesma parcela?" / "Não entendi") em UMA única resposta clara,
 * contextual e sem enviar múltiplas mensagens independentes.
 */
export function sintetizarRespostaRajada({ mensagens = [], nomeCliente = "" } = {}) {
  const agrupado = agruparMensagensConsecutivas(mensagens);
  if (agrupado.quantidade === 0) return null;

  const corrigido = corrigirErrosDigitacao(agrupado.textoAgrupado);
  const intencoes = identificarMultiplasIntencoes(agrupado.textoAgrupado, { corrigido });
  const textoNorm = normalizar(corrigido);
  const partes = [];

  if (/\b(?:desconta mais|outro desconto|mais um desconto|desconta duas vezes|aumenta o desconto)\b/.test(textoNorm) || intencoes.includes("desconto_adicional")) {
    partes.push("não é um novo desconto somando outra parcela por cima do que você já paga");
  }
  if (/\b(?:mesma parcela|continua a mesma parcela|parcela (?:pode |vai )?(?:diminuir|baixar|mudar)|valor da parcela)\b/.test(textoNorm) || intencoes.includes("parcela_diminui")) {
    partes.push("na revisão a gente confere se dá pra manter ou até melhorar a parcela, mas só dá pra confirmar valor e prazo depois da simulação");
  }
  if (/\b(?:nao entendi|explica melhor|como assim|que significa)\b/.test(textoNorm)) {
    partes.push("resumindo bem simples: comparamos o contrato atual com as opções do banco pra ver se vale a pena antes de você decidir qualquer coisa");
  }
  if (intencoes.includes("suspeita_golpe") || intencoes.includes("boleto_antecipado")) {
    partes.push("não pedimos senha nem pagamento adiantado pra simular");
  }
  if (intencoes.includes("custo_cet_ps")) {
    partes.push("antes de qualquer decisão você recebe todas as condições por escrito, incluindo prazo, parcela e remuneração do serviço");
  }
  if (intencoes.includes("prazo_liberacao")) {
    partes.push("o prazo só é confirmado depois da análise e da formalização no banco");
  }
  if (intencoes.includes("pergunta_valor")) {
    partes.push("valores exatos só podem ser informados depois que a simulação retornar do banco");
  }

  if (partes.length === 0) return null;

  const primeiro = partes[0].charAt(0).toUpperCase() + partes[0].slice(1);
  const corpo = partes.length === 1
    ? `${primeiro}.`
    : `${primeiro}; ${partes.slice(1).join("; e ")}.`;
  const saud = nomeCliente && !/cliente|teste/i.test(nomeCliente) ? `${String(nomeCliente).split(" ")[0]}, ` : "";
  const texto = `${saud}respondendo tudo junto: ${corpo.charAt(0).toLowerCase() + corpo.slice(1)} Ficou mais claro assim?`.replace(/^./, (c) => c.toUpperCase());

  return {
    texto,
    intencoesAtendidas: intencoes,
    quantidadeMensagensAgrupadas: agrupado.quantidade,
    respostaUnica: true,
  };
}
