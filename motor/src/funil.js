/*
  ============================================================================
  O FUNIL E O FOLLOW-UP INTELIGENTE (MISSÃO 03 — FASE 3.5)

  O que mais faz o consultor perder venda não é resposta ruim: é cliente que
  some no meio e ninguém retoma com contexto. Este arquivo cuida disso.

  O follow-up inteligente considera:
    1. Autorização do cliente e pedidos de não contato (`opt_out`, `atender`, `seguir`, `so_voce`)
    2. Estágio da negociação (`conversando`, `em_negociacao`, `proposta_enviada`, `aguardando_documentos`, etc.)
    3. Histórico de contatos e limite de tentativas (`MAXIMO_DE_FOLLOWUPS = 3`)
    4. Última resposta recebida (ex: sumiu após ver simulação, pediu contato depois,
       ia conversar com cônjuge, ou recusou definitivamente)
    5. Intervalo adequado (crescente: 4h/6h -> 24h -> 72h) e janela de horário decente (8h-20h)

  Nenhuma mensagem daqui inventa número.
  ============================================================================
*/

export const ETAPAS = [
  "novo",
  "conversando",
  "em_negociacao",
  "proposta_enviada",
  "aguardando_documentos",
  "documentos_recebidos",
  "em_analise",
  "aguardando_consultor",
  "fechado",
  "perdido",
];

export const ROTULO_DA_ETAPA = {
  novo: "Novo",
  conversando: "Conversando",
  em_negociacao: "Em negociação",
  proposta_enviada: "Proposta enviada",
  aguardando_documentos: "Esperando documentos",
  documentos_recebidos: "Documentos recebidos",
  em_analise: "Em análise",
  aguardando_consultor: "Aguardando consultor",
  fechado: "Fechado",
  perdido: "Perdido",
};

/* Etapas em que a bola está com o cliente e a conversa pode esfriar. */
export const ETAPAS_QUE_ESFRIAM = [
  "conversando",
  "em_negociacao",
  "proposta_enviada",
  "simulacao_apresentada",
  "aguardando_documentos",
  "primeiro_atendimento",
  "em_qualificacao",
];

const HORA = 60 * 60 * 1000;

/*
  Intervalo crescente. A primeira cobrança é rápida porque cliente esquece
  mesmo; da segunda em diante, espaça — insistir de hora em hora não
  acelera nada e queima o consultor.
*/
const ESPERA = {
  conversando: [4 * HORA, 24 * HORA, 72 * HORA],
  em_negociacao: [4 * HORA, 24 * HORA, 72 * HORA],
  primeiro_atendimento: [4 * HORA, 24 * HORA, 72 * HORA],
  em_qualificacao: [4 * HORA, 24 * HORA, 72 * HORA],
  proposta_enviada: [4 * HORA, 24 * HORA, 72 * HORA],
  simulacao_apresentada: [4 * HORA, 24 * HORA, 72 * HORA],
  aguardando_documentos: [6 * HORA, 24 * HORA, 72 * HORA],
};

export const MAXIMO_DE_FOLLOWUPS = 3;

/*
  Nada sai antes das 8h nem depois das 20h.
*/
export function horarioDecente(agora = new Date()) {
  const h = agora.getHours();
  return h >= 8 && h < 20;
}

function primeiroNome(nome) {
  if (!nome) return null;
  return nome.trim().split(/\s+/)[0];
}

export const PADRAO_RECUSA_OU_NAO_CONTATO =
  /(?:^\s*(?:pare|para|parar|sair|stop|cancelar)\s*[.!?]*\s*$|\b(?:(?:para|pare|parar)\s+de\s+(?:me\s+)?(?:mandar|enviar|chamar|ligar|procurar|incomodar|perturbar)|(?:para|pare|parar)\s+de\s+(?:mandar|enviar)\s+(?:msg|msgs|mensagem|mensagens|zap)|descadastrar|descadastre|tire\s+meu\s+n[uú]mero|remover\s+meu\s+n[uú]mero|n[aã]o\s+quero\s+mais(?:\s+contato|\s+mensagens|\s+receber|\s+ver)?|n[aã]o\s+quero\s+ver\s+oferta|pode\s+encerrar|n[aã]o\s+tenho\s+interesse|sem\s+interesse|n[aã]o\s*,\s*obrigad[oa]|n[aã]o\s+quero\s*,?\s*obrigad[oa]|n[aã]o\s+me\s+(?:procure|procura|mande|manda|chame|chama|ligue|liga|envie|envia|contate|contata|incomode|incomoda|perturbe|perturba)(?:\s+mais)?)\b)/i;

const PADRAO_PEDIU_DEPOIS =
  /\b(me\s+chama\s+depois|fala\s+comigo\s+(?:depois|amanh[aã])|estou\s+ocupad[oa]|mais\s+tarde\s+a\s+gente\s+se\s+fala)\b/i;

const PADRAO_FAMILIA_OU_PENSAR =
  /\b(vou\s+pensar|conversar\s+com\s+(?:minha\s+esposa|meu\s+marido|minha\s+fam[ií]lia)|falar\s+em\s+casa)\b/i;

export function ehMensagemRecusaOuNaoContato(texto = "") {
  const str = String(texto || "").trim();
  if (!str) return false;
  // Proteção contra falso positivo de opt-out por negação (ex: "Não quero descadastrar meu número")
  if (/\bn[aã]o\s+(?:quero|vou|posso|precisa(?:\s+de)?)\s+(?:me\s+)?descadastrar\b/i.test(str)) {
    return false;
  }
  return PADRAO_RECUSA_OU_NAO_CONTATO.test(str);
}

/*
  Os textos base por etapa e tentativa. Curtos, sem cobrança agressiva, e o
  terceiro já se despede deixando a porta aberta.
*/
const TEXTOS = {
  aguardando_documentos: [
    (n) =>
      `Oi${n ? ` ${n}` : ""}, tudo bem? Conseguiu separar os documentos? Assim que me mandar eu já dou andamento aqui.`,
    (n) =>
      `${n ? `${n}, p` : "P"}assando pra lembrar dos documentos. Qualquer dúvida pode me chamar ou me ligar!`,
    (n) =>
      `${n ? `${n}, v` : "V"}ou deixar sua proposta guardada aqui. Quando quiser retomar é só me chamar!`,
  ],
  proposta_enviada: [
    (n) =>
      `Oi${n ? ` ${n}` : ""}, tudo bem? Conseguiu avaliar a simulação que te passei? Se quiser ajustar entre liberar o valor na conta ou focar na parcela, me avisa que revisamos pra você.`,
    (n) =>
      `${n ? `${n}, p` : "P"}assando pra saber se ficou alguma dúvida sobre a condição do seu contrato. Se fizer sentido, já separo pra conferência aqui.`,
    (n) =>
      `${n ? `${n}, v` : "V"}ou deixar sua simulação guardada aqui. Quando quiser retomar ou atualizar a condição, é só me chamar!`,
  ],
  em_negociacao: [
    (n) =>
      `Oi${n ? ` ${n}` : ""}, tudo bem? Conseguiu avaliar a condição que conversamos? Se tiver ficado alguma dúvida, me avisa que te explico.`,
    (n) =>
      `${n ? `${n}, p` : "P"}assando pra saber se ficou alguma dúvida sobre a revisão do seu contrato.`,
    (n) =>
      `${n ? `${n}, v` : "V"}ou deixar guardado aqui. Quando quiser retomar é só me chamar!`,
  ],
  conversando: [
    (n) => `Oi${n ? ` ${n}` : ""}, ficou alguma dúvida sobre o que conversamos?`,
    (n) =>
      `${n ? `${n}, t` : "T"}udo bem? Qualquer dúvida sobre a proposta é só me chamar que eu te explico.`,
    (n) =>
      `${n ? `${n}, v` : "V"}ou deixar guardado aqui. Quando fizer sentido pra você, é só me chamar!`,
  ],
};

function escolherTextoContextual(conversa, tentativa, contextoExtra = {}) {
  const nome = primeiroNome(conversa.nome);
  const ultimaMsg = String(
    contextoExtra.ultimaRespostaCliente ??
      conversa.ultima_mensagem_cliente ??
      conversa.ultima_mensagem ??
      ""
  );
  const viuSimulacao = Boolean(
    contextoExtra.viuSimulacao ||
      conversa.tem_simulacao ||
      conversa.etapa === "proposta_enviada" ||
      conversa.etapa === "simulacao_apresentada" ||
      contextoExtra.memoria?.simulacao?.valor
  );

  // Na terceira tentativa sempre se despede sem insistir
  if (tentativa === 2) {
    const fnDespedida =
      TEXTOS[conversa.etapa]?.[2] ||
      (viuSimulacao ? TEXTOS.proposta_enviada[2] : TEXTOS.conversando[2]);
    return {
      texto: fnDespedida(nome),
      motivoFollowup: "despedida_porta_aberta",
    };
  }

  // Se o cliente pediu para chamar depois
  if (PADRAO_PEDIU_DEPOIS.test(ultimaMsg) || conversa.ultima_objecao === "me_chama_depois") {
    return {
      texto: `Oi${nome ? ` ${nome}` : ""}, tudo bem? Como você pediu pra eu te chamar depois, passando pra ver se agora está mais tranquilo pra gente continuar a revisão do seu contrato.`,
      motivoFollowup: "retorno_combinado_cliente",
    };
  }

  // Se o cliente disse que ia pensar ou conversar com cônjuge/família
  if (
    PADRAO_FAMILIA_OU_PENSAR.test(ultimaMsg) ||
    ["vou_pensar", "conversar_familia"].includes(conversa.ultima_objecao)
  ) {
    return {
      texto: `Oi${nome ? ` ${nome}` : ""}, tudo bem? Conseguiu conversar aí com calma sobre a condição do seu contrato? Se tiver ficado qualquer dúvida sobre a parcela ou o prazo, me fala que te explico.`,
      motivoFollowup: "retorno_pos_reflexao_ou_familia",
    };
  }

  // Cenário 14: Cliente que para de responder após ver simulação (quando não está em aguardando_documentos)
  if (viuSimulacao && conversa.etapa !== "aguardando_documentos") {
    const fnSim = TEXTOS.proposta_enviada[tentativa] || TEXTOS.proposta_enviada[0];
    return {
      texto: fnSim(nome),
      motivoFollowup: "retomada_pos_simulacao",
    };
  }

  const familiaTextos = TEXTOS[conversa.etapa] || TEXTOS.conversando;
  return {
    texto: familiaTextos[tentativa](nome),
    motivoFollowup: `followup_${conversa.etapa}`,
  };
}

/*
  Decide se esta conversa merece uma cobrança agora.
  Devolve { seguir: false } ou { seguir: true, texto, tentativa, motivoFollowup }.
*/
export function decidirFollowup(conversa, agora = new Date(), contextoExtra = {}) {
  const naoSeguir = { seguir: false };

  if (!conversa) return naoSeguir;
  if (conversa.opt_out === true || contextoExtra.pedidoNaoContato === true) return naoSeguir;
  if (conversa.so_voce === true || conversa.soVoce === true) return naoSeguir;
  if (conversa.autorizacao_followup === false) return naoSeguir;
  if (!conversa.atender || !conversa.seguir) return naoSeguir;
  if (!ETAPAS_QUE_ESFRIAM.includes(conversa.etapa)) return naoSeguir;

  const ultimaMsg = String(
    contextoExtra.ultimaRespostaCliente ??
      conversa.ultima_mensagem_cliente ??
      conversa.ultima_mensagem ??
      ""
  );
  if (PADRAO_RECUSA_OU_NAO_CONTATO.test(ultimaMsg)) {
    return naoSeguir;
  }

  /*
    A bola esta com a gente, nao com o cliente: ou ele fez uma pergunta que
    esta na Fila esperando o consultor, ou ja existe rascunho pra aprovar.
  */
  if (conversa.estagio === "aguardando_voce") return naoSeguir;
  if (conversa.estagio === "rascunho_pronto") return naoSeguir;
  if ((conversa.followups_enviados ?? 0) >= MAXIMO_DE_FOLLOWUPS) return naoSeguir;
  if (!horarioDecente(agora)) return naoSeguir;

  // Sem nunca ter recebido nada, nao ha o que cobrar.
  const ultimaDoCliente = conversa.ultima_recebida_em
    ? new Date(conversa.ultima_recebida_em).getTime()
    : null;
  if (!ultimaDoCliente) return naoSeguir;

  // Regra Bot Master / Listas: resposta antiga de campanha anterior NÃO autoriza
  // follow-up da abordagem atual ainda sem resposta.
  const abordagemAtual = contextoExtra.abordagemAtual ?? null;
  const abordagemEnviadaMs = abordagemAtual?.enviada_em
    ? new Date(abordagemAtual.enviada_em).getTime()
    : conversa.abordagem_atual_em
      ? new Date(conversa.abordagem_atual_em).getTime()
      : 0;
  if (abordagemEnviadaMs > 0) {
    const respondeuAposAbordagem =
      Boolean(
        abordagemAtual?.respondeu &&
          (!abordagemAtual.respondida_em ||
            new Date(abordagemAtual.respondida_em).getTime() >= abordagemEnviadaMs)
      ) || ultimaDoCliente >= abordagemEnviadaMs;
    if (!respondeuAposAbordagem) return naoSeguir;
  }

  const tentativa = conversa.followups_enviados ?? 0;
  const tabelaEspera = ESPERA[conversa.etapa] || ESPERA.conversando;
  const espera = tabelaEspera[tentativa];

  const ultimoFollowup = conversa.ultimo_followup_em
    ? new Date(conversa.ultimo_followup_em).getTime()
    : 0;
  const marcoZero = Math.max(ultimaDoCliente, ultimoFollowup);

  if (agora.getTime() - marcoZero < espera) return naoSeguir;

  const { texto, motivoFollowup } = escolherTextoContextual(
    conversa,
    tentativa,
    contextoExtra
  );
  return {
    seguir: true,
    texto,
    tentativa: tentativa + 1,
    motivoFollowup,
  };
}

/* Aviso que o motor manda pro WhatsApp do proprio consultor. */
export function avisoDeDocumento(conversa) {
  const quem = conversa.nome ?? conversa.telefone;
  return `📄 ${quem} mandou documento.`;
}
