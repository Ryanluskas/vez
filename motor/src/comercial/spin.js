/**
 * ============================================================================
 * DIAGNÓSTICO CONSULTIVO (SPIN SELLING) — CRÉDITO CONSIGNADO CAPITALCRED
 *
 * Descobre o que realmente importa para o cliente antes de insistir em
 * fechamento (Fase 3.1):
 *   1. dinheiro_disponivel (troco / valor na conta)
 *   2. valor_parcela (reduzir o desconto mensal)
 *   3. prazo_total (não alongar demais / entender os 120 meses)
 *   4. custo_operacao (entender juros, CET, PS e custo total)
 *   5. possibilidade_reducao (baixar a taxa do contrato atual)
 *   6. seguranca_credibilidade (confiança, CNPJ, vínculo com o banco)
 *   7. facilidade_atendimento (resolver rápido pelo WhatsApp sem burocracia)
 *
 * Também mantém compatibilidade integral com `OBJETIVOS_CLIENTE` ("troco",
 * "reduzir_parcela", "quitar_divida").
 * ============================================================================
 */

export const OBJETIVOS_CLIENTE = {
  TROCO: "troco",
  REDUZIR_PARCELA: "reduzir_parcela",
  QUITAR_DIVIDA: "quitar_divida",
  PRAZO_TOTAL: "prazo_total",
  CUSTO_OPERACAO: "custo_operacao",
  POSSIBILIDADE_REDUCAO: "possibilidade_reducao",
  SEGURANCA_CREDIBILIDADE: "seguranca_credibilidade",
  FACILIDADE_ATENDIMENTO: "facilidade_atendimento",
};

export const DIMENSOES_VALOR_CLIENTE = {
  DINHEIRO_DISPONIVEL: "dinheiro_disponivel",
  VALOR_PARCELA: "valor_parcela",
  PRAZO_TOTAL: "prazo_total",
  CUSTO_OPERACAO: "custo_operacao",
  POSSIBILIDADE_REDUCAO: "possibilidade_reducao",
  SEGURANCA_CREDIBILIDADE: "seguranca_credibilidade",
  FACILIDADE_ATENDIMENTO: "facilidade_atendimento",
};

const PADROES_DIAGNOSTICO = [
  {
    objetivo: OBJETIVOS_CLIENTE.REDUZIR_PARCELA,
    dimensaoValor: DIMENSOES_VALOR_CLIENTE.VALOR_PARCELA,
    gatilho:
      /\b(parcela\s+(?:ta|est[aá])\s+(?:alta|pesada|cara)|diminuir\s+(?:a\s+)?parcela|baixar\s+(?:a\s+)?parcela|reduzir\s+(?:a\s+)?parcela|sobra\s+pouco|desconto\s+(?:alto|grande)|aliviar\s+(?:o\s+)?m[eê]s|so\s+reduzir\s+a\s+parcela|apenas\s+reduzir\s+parcela)/i,
    orientacao:
      "Foque em alívio mensal: mostre que a redução de juros ou renegociação busca diminuir o peso no benefício sem criar um novo desconto mensal.",
  },
  {
    objetivo: OBJETIVOS_CLIENTE.QUITAR_DIVIDA,
    dimensaoValor: DIMENSOES_VALOR_CLIENTE.DINHEIRO_DISPONIVEL,
    gatilho:
      /\b(pagar\s+(?:divida|d[ií]vida|conta|cart[aã]o)|quitar|juros\s+do\s+cart[aã]o|cheque\s+especial|nome\s+sujo|limpar\s+o\s+nome)/i,
    orientacao:
      "Foque em substituição inteligente de dívida cara: usar o consignado (juros baixos) para eliminar dívidas de juros altos.",
  },
  {
    objetivo: OBJETIVOS_CLIENTE.TROCO,
    dimensaoValor: DIMENSOES_VALOR_CLIENTE.DINHEIRO_DISPONIVEL,
    gatilho:
      /\b(preciso\s+de\s+(?:um\s+)?(?:dinheiro|valor|troco)|dinheiro\s+r[aá]pido|liberar\s+(?:um\s+)?(?:valor|troco|dinheiro)|pegar\s+(?:um\s+)?(?:troco|valor|dinheiro)|urg[eê]ncia|reforma|sa[uú]de|rem[eé]dio|emerg[eê]ncia|cair\s+na\s+conta\s+r[aá]pido|preciso\s+pra\s+hoje)/i,
    orientacao:
      "Foque em liquidez rápida e segura: explique como liberar o troco na conta mantendo a parcela atual, com transparência sobre o prazo.",
  },
  {
    objetivo: OBJETIVOS_CLIENTE.PRAZO_TOTAL,
    dimensaoValor: DIMENSOES_VALOR_CLIENTE.PRAZO_TOTAL,
    gatilho:
      /\b(quantos\s+meses|prazo\s+total|120\s*meses|aumentar\s+o\s+prazo|esticar\s+o\s+prazo|acabar\s+de\s+pagar|faltam\s+poucas\s+parcelas)/i,
    orientacao:
      "Foque em transparência de prazo: explique como o prazo confirmado afeta o total pago e ofereça avaliar alternativa sem alongamento caso ele prefira.",
  },
  {
    objetivo: OBJETIVOS_CLIENTE.CUSTO_OPERACAO,
    dimensaoValor: DIMENSOES_VALOR_CLIENTE.CUSTO_OPERACAO,
    gatilho:
      /\b(custo\s+total|quanto\s+vou\s+pagar\s+no\s+final|cet\b|presta[cç][aã]o\s+de\s+servi[cç]o|taxa\s+de\s+servi[cç]o|comiss[aã]o|ta\s+caro|est[aá]\s+caro|vale\s+a\s+pena\s+financeiramente)/i,
    orientacao:
      "Foque na transparência financeira: diferencie valor liberado, economia gerada, Prestação de Serviço (PS) e custo total, solicitando confirmação do consultor quando faltar dado exato do contrato.",
  },
  {
    objetivo: OBJETIVOS_CLIENTE.POSSIBILIDADE_REDUCAO,
    dimensaoValor: DIMENSOES_VALOR_CLIENTE.POSSIBILIDADE_REDUCAO,
    gatilho:
      /\b(reduzir\s+(?:a\s+)?taxa|baixar\s+(?:os\s+)?juros|redu[cç][aã]o\s+de\s+juros|taxa\s+menor|melhorar\s+meu\s+contrato)/i,
    orientacao:
      "Foque na oportunidade técnica de redução de taxa no Santander aproveitando o histórico já pago do contrato.",
  },
  {
    objetivo: OBJETIVOS_CLIENTE.SEGURANCA_CREDIBILIDADE,
    dimensaoValor: DIMENSOES_VALOR_CLIENTE.SEGURANCA_CREDIBILIDADE,
    gatilho:
      /\b(golpe|seguro\s+mesmo|confi[aá]vel|cnpj|medo\s+de\s+fazer|receio|ag[eê]ncia|fazer\s+pelo\s+whatsapp)/i,
    orientacao:
      "Foque em segurança e credibilidade institucional: cite CNPJ da CapitalCred, ausência total de cobrança antecipada e formalização apenas por biometria facial no link oficial do banco.",
  },
  {
    objetivo: OBJETIVOS_CLIENTE.FACILIDADE_ATENDIMENTO,
    dimensaoValor: DIMENSOES_VALOR_CLIENTE.FACILIDADE_ATENDIMENTO,
    gatilho:
      /\b(sem\s+sair\s+de\s+casa|pelo\s+celular|sem\s+burocracia|r[aá]pido\s+e\s+f[aá]cil|pr[aá]tico)/i,
    orientacao:
      "Foque em praticidade: mostre que todo o acompanhamento é feito pelo WhatsApp com conferência da equipe e assinatura digital simples no celular.",
  },
];

/**
 * Identifica sinais de dor/necessidade na fala do cliente (Implicação / Necessidade de Solução)
 */
export function diagnosticarNecessidade(texto) {
  if (!texto || typeof texto !== "string") return null;

  for (const item of PADROES_DIAGNOSTICO) {
    if (item.gatilho.test(texto)) {
      return {
        objetivo: item.objetivo,
        dimensaoValor: item.dimensaoValor,
        orientacao: item.orientacao,
      };
    }
  }

  return null;
}

/**
 * Diagnostica todas as prioridades demonstradas pelo cliente na mensagem atual
 * combinadas com o histórico da memória.
 */
export function diagnosticarPrioridadesCliente(texto, memoria = {}) {
  const detectadas = [];
  const textoStr = String(texto ?? "");

  for (const item of PADROES_DIAGNOSTICO) {
    if (item.gatilho.test(textoStr)) {
      detectadas.push({
        objetivo: item.objetivo,
        dimensaoValor: item.dimensaoValor,
        orientacao: item.orientacao,
      });
    }
  }

  if (detectadas.length === 0 && memoria?.objetivo) {
    const mapaMemoria = {
      troco: DIMENSOES_VALOR_CLIENTE.DINHEIRO_DISPONIVEL,
      reduzir_parcela: DIMENSOES_VALOR_CLIENTE.VALOR_PARCELA,
      reducao_taxa: DIMENSOES_VALOR_CLIENTE.POSSIBILIDADE_REDUCAO,
      quitar_divida: DIMENSOES_VALOR_CLIENTE.DINHEIRO_DISPONIVEL,
      prazo_total: DIMENSOES_VALOR_CLIENTE.PRAZO_TOTAL,
      custo_operacao: DIMENSOES_VALOR_CLIENTE.CUSTO_OPERACAO,
      seguranca_credibilidade: DIMENSOES_VALOR_CLIENTE.SEGURANCA_CREDIBILIDADE,
      facilidade_atendimento: DIMENSOES_VALOR_CLIENTE.FACILIDADE_ATENDIMENTO,
    };
    const dim = mapaMemoria[memoria.objetivo] || DIMENSOES_VALOR_CLIENTE.POSSIBILIDADE_REDUCAO;
    detectadas.push({
      objetivo: memoria.objetivo,
      dimensaoValor: dim,
      orientacao:
        "Prioridade recuperada do histórico do cliente: mantenha a proposta conectada ao objetivo já demonstrado.",
    });
  }

  return {
    principal: detectadas[0] || null,
    todas: detectadas,
  };
}

/**
 * Sugere a próxima pergunta diagnóstica (Situação/Problema) sem parecer interrogatório.
 * Regra de ouro: nunca fazer mais de 1 pergunta por mensagem.
 */
export function proximaPerguntaSpin({ memoria = {} } = {}) {
  const temConvenio = Boolean(memoria?.convenio || memoria?.coletado?.convenio);
  const temBanco = Boolean(memoria?.banco || memoria?.simulacao?.banco || memoria?.coletado?.banco);
  const temObjetivo = Boolean(memoria?.objetivo);

  if (!temConvenio) {
    return {
      etapaSpin: "situacao",
      campoFaltante: "convenio",
      pergunta: "Hoje você é aposentado do INSS ou servidor público?",
      instrucao:
        "Descubra o convênio do cliente com naturalidade (1 pergunta curta) para saber qual tabela de juros se aplica.",
    };
  }

  if (!temBanco) {
    return {
      etapaSpin: "situacao",
      campoFaltante: "banco",
      pergunta: "Em qual banco está o contrato que você gostaria de revisar ou reduzir?",
      instrucao:
        "Descubra o banco atual do contrato de forma consultiva para avaliar portabilidade ou refinanciamento.",
    };
  }

  if (!temObjetivo) {
    return {
      etapaSpin: "problema_implicacao",
      campoFaltante: "objetivo",
      pergunta: "O que fica melhor pra você hoje: liberar um valor na conta mantendo a parcela ou focar em reduzir o desconto mensal?",
      instrucao:
        "Descubra a prioridade principal do cliente (troco na conta vs redução de parcela) para direcionar a proposta.",
    };
  }

  return null;
}
