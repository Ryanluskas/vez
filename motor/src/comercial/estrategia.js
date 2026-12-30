/**
 * ============================================================================
 * MOTOR DE ESTRATÉGIA COMERCIAL — VEZ / CAPITALCRED (MISSÃO 03)
 *
 * Responsável por transformar o Vez em um consultor financeiro brasileiro
 * experiente, rápido, persuasivo, estrategista, natural e ético.
 *
 * Pipeline de inteligência comercial:
 *   1. Identificação do estágio comercial (`identificarEstagioComercial`)
 *   2. Diagnóstico contextual da negociação (`analisarContextoComercial`)
 *   3. Escolha da estratégia e finalidade comercial (`escolherEstrategiaComercial`)
 *   4. Construção de resposta consultiva ou diretriz tática (`montarRespostaConsultiva`)
 *
 * Regras inegociáveis:
 *   - Jamais inventar valores, taxas, prazos, margens ou aprovações.
 *   - Explicar com transparência o refinanciamento e o retorno a 120 meses.
 *   - Explicar com transparência a Prestação de Serviço conforme os valores conferidos.
 *   - Respeitar imediatamente opt-out LGPD, recusa definitiva e pedido de humano.
 *   - Solicitar validação humana quando faltar dado essencial (ex: custo total/CET
 *     não apurado, simulação desatualizada/expirada ou divergência cadastral).
 * ============================================================================
 */

import { valorConfiavel } from "../valores.js";
import { oQueJaSei } from "../referencias.js";
import { queFalta, montarPedido } from "../requisitos.js";
import { aceitouAAbordagem, primeiroNome } from "../abordagem.js";
import { identificarObjecao, criarObjetoAcordoFechamento, TIPOS_OBJECAO } from "./objecoes.js";
import {
  diagnosticarPrioridadesCliente,
  proximaPerguntaSpin,
  DIMENSOES_VALOR_CLIENTE,
} from "./spin.js";
import { classificarTemperaturaLead } from "./qualificador.js";
import { calcularReducaoCapitalCred } from "./calculadora.js";
import { DADOS_CAPITALCRED } from "./playbook.js";

export const ESTAGIOS_COMERCIAIS = {
  ABORDAGEM_INICIAL: "abordagem_inicial",
  DIAGNOSTICO_INTERESSE: "diagnostico_interesse",
  QUALIFICACAO_SIMULACAO: "qualificacao_simulacao",
  PROPOSTA_APRESENTADA: "proposta_apresentada",
  TRATAMENTO_OBJECAO: "tratamento_objecao",
  FECHAMENTO_DOCUMENTOS: "fechamento_documentos",
  ESCALONADO_HUMANO: "escalonado_humano",
  ENCERRADO: "encerrado",
};

export const FINALIDADES_COMERCIAIS = {
  ESCLARECER_DUVIDA: "esclarecer_duvida",
  DIAGNOSTICAR_PRIORIDADE: "diagnosticar_prioridade",
  SOLICITAR_AUTORIZACAO_SIMULAR: "solicitar_autorizacao_simular",
  APRESENTAR_BENEFICIO_COMPROVADO: "apresentar_beneficio_comprovado",
  EXPLICAR_PROPOSTA_TRANSPARENTE: "explicar_proposta_transparente",
  REMOVER_OBJECAO_LEGITIMA: "remover_objecao_legitima",
  CONVIDAR_FECHAMENTO: "convidar_fechamento",
  AGENDAR_RETORNO: "agendar_retorno",
  ENCAMINHAR_CONSULTOR: "encaminhar_consultor",
  ENCERRAR_CONTATO: "encerrar_contato",
};

function vocativoInicio(nome) {
  const p = primeiroNome(nome);
  return p ? `${p}, ` : "";
}

/**
 * Avalia o estado da simulação na memória da conversa, diferenciando:
 * - "valida": simulação de fonte confiável e dentro da validade
 * - "desatualizada": simulação expirada (`expiraEm` vencido) ou marcada como `valida: false`
 * - "nao_confiavel": número presente mas sem procedência confiável
 * - "ausente": nenhuma simulação registrada
 */
export function diagnosticarEstadoSimulacao(memoria = {}) {
  const s = memoria?.simulacao ?? {};
  const temAlgumNumero = Boolean(s.valor || s.parcela || s.taxa || s.reducao_total);

  if (!temAlgumNumero) {
    return {
      status: "ausente",
      temSimulacaoValida: false,
      expirada: false,
      fonte: null,
      simulacao: null,
      calculoReducao: null,
      motivo: "nenhuma simulação registrada",
    };
  }

  const checagem = valorConfiavel(memoria);

  if (checagem.tem) {
    const calculoReducao = s.reducao_total
      ? calcularReducaoCapitalCred(s.reducao_total)
      : null;

    return {
      status: "valida",
      temSimulacaoValida: true,
      expirada: false,
      fonte: checagem.de,
      simulacao: checagem.simulacao,
      camposAutorizados: checagem.camposAutorizados,
      calculoReducao: calculoReducao?.valido ? calculoReducao : null,
      motivo: "simulação válida e de fonte confiável",
    };
  }

  if (checagem.expirada || s.valida === false || s.desatualizada === true) {
    return {
      status: "desatualizada",
      temSimulacaoValida: false,
      expirada: true,
      fonte: s.de || null,
      simulacao: null,
      simulacaoAntiga: s,
      calculoReducao: null,
      motivo: checagem.porque || "simulação desatualizada ou expirada",
    };
  }

  if (checagem.inconsistente) {
    return {
      status: "inconsistente",
      temSimulacaoValida: false,
      expirada: false,
      inconsistente: true,
      fonte: s.de || null,
      simulacao: null,
      calculoReducao: null,
      motivo: checagem.porque || "simulação inconsistente",
    };
  }

  return {
    status: "nao_confiavel",
    temSimulacaoValida: false,
    expirada: false,
    fonte: s.de || null,
    simulacao: null,
    calculoReducao: null,
    motivo: checagem.porque || "procedência não confiável",
  };
}

/**
 * Determina o estágio comercial atual da conversa.
 */
export function identificarEstagioComercial({
  conversa = {},
  memoria = {},
  objecao = null,
  estadoSimulacao = null,
} = {}) {
  if (
    conversa?.opt_out ||
    conversa?.atender === false ||
    ["perdido", "fechado"].includes(conversa?.etapa)
  ) {
    return ESTAGIOS_COMERCIAIS.ENCERRADO;
  }

  if (objecao?.tipo === TIPOS_OBJECAO.ACORDO_FECHAMENTO) {
    return ESTAGIOS_COMERCIAIS.FECHAMENTO_DOCUMENTOS;
  }

  if (
    objecao &&
    objecao.tipo !== TIPOS_OBJECAO.ACORDO_FECHAMENTO
  ) {
    return ESTAGIOS_COMERCIAIS.TRATAMENTO_OBJECAO;
  }

  if (
    ["aguardando_documentos", "documentos", "fechamento", "documentos_recebidos"].includes(
      conversa?.etapa
    ) ||
    memoria?.etapa_comercial === "documentos"
  ) {
    return ESTAGIOS_COMERCIAIS.FECHAMENTO_DOCUMENTOS;
  }

  const sim = estadoSimulacao || diagnosticarEstadoSimulacao(memoria);
  if (sim.temSimulacaoValida || conversa?.etapa === "proposta_enviada") {
    return ESTAGIOS_COMERCIAIS.PROPOSTA_APRESENTADA;
  }

  if (conversa?.estagio === "aguardando_voce" || conversa?.temPendenciaAberta) {
    return ESTAGIOS_COMERCIAIS.ESCALONADO_HUMANO;
  }

  if (
    ["em_qualificacao", "qualificado", "simulacao"].includes(conversa?.etapa) ||
    memoria?.convenio ||
    memoria?.banco
  ) {
    return ESTAGIOS_COMERCIAIS.QUALIFICACAO_SIMULACAO;
  }

  if (conversa?.etapa === "primeiro_atendimento" || memoria?.objetivo) {
    return ESTAGIOS_COMERCIAIS.DIAGNOSTICO_INTERESSE;
  }

  return ESTAGIOS_COMERCIAIS.ABORDAGEM_INICIAL;
}

/**
 * Apresenta uma proposta com geração de valor real (Fase 3.2), utilizando
 * exclusivamente dados verificados e explicando com transparência o impacto
 * na parcela e o prazo de 120 meses quando aplicável.
 */
export function apresentarPropostaComValor({
  nomeCliente = "",
  memoria = {},
  prioridadeCliente = null,
} = {}) {
  const sim = diagnosticarEstadoSimulacao(memoria);
  if (!sim.temSimulacaoValida || !sim.simulacao) {
    return null;
  }

  const s = sim.simulacao;
  const voc = vocativoInicio(nomeCliente || memoria?.nome);
  const banco = s.banco || memoria?.banco || null;
  const noBanco = banco ? ` no ${banco}` : "";
  const valor = s.valor || (sim.calculoReducao ? sim.calculoReducao.clienteFormatado : null);
  const parcela = s.parcela || null;
  const taxa = s.taxa || null;
  const prazo = s.prazo || null;

  if (!valor && !parcela) return null;

  const partes = [];
  if (prioridadeCliente === DIMENSOES_VALOR_CLIENTE.VALOR_PARCELA && parcela) {
    partes.push(
      `${voc}conferi a revisão do seu contrato${noBanco}: conseguimos deixar sua parcela em ${parcela}` +
        (valor ? `, liberando também ${valor} líquido na sua conta` : "") +
        (taxa ? ` com taxa reduzida para ${taxa}` : "") +
        `.`
    );
  } else if (valor) {
    partes.push(
      `${voc}conferi aqui a revisão do seu contrato${noBanco}: libera ${valor} líquido na sua conta` +
        (parcela ? `, mantendo a parcela em ${parcela}` : "") +
        (taxa ? ` (taxa reduzida em ${taxa})` : "") +
        `.`
    );
  } else if (parcela) {
    partes.push(
      `${voc}pela revisão do seu contrato${noBanco}, a parcela fica em ${parcela}` +
        (taxa ? ` com taxa de ${taxa}` : "") +
        `.`
    );
  }

  // Transparência sobre o prazo somente quando verificado na simulação
  if (valor && prazo) {
    partes.push(
      `Como se trata do refinanciamento do contrato atual para liberar esse valor na conta${parcela ? " mantendo a prestação" : ""}, o prazo do contrato é recalculado em ${prazo}.`
    );
  }

  // Se houver detalhamento de redução CapitalCred verificado, informa com clareza
  if (sim.calculoReducao?.valido && s.mostrar_divisao_ps && sim.calculoReducao.clienteFormatado === valor) {
    partes.push(
      `A economia total apurada no contrato foi de ${sim.calculoReducao.totalFormatado}, ficando ${sim.calculoReducao.clienteFormatado} líquidos para você (${sim.calculoReducao.percentualCliente}%) e ${sim.calculoReducao.empresaFormatado} referentes à Prestação de Serviço (${sim.calculoReducao.percentualEmpresa}%).`
    );
  }

  partes.push("Faz sentido para você darmos andamento nessa condição?");
  return partes.join(" ");
}

/**
 * Fase 2 — Diagnóstico completo do contexto comercial da conversa.
 */
export function analisarContextoComercial({
  texto = "",
  conversa = {},
  memoria = {},
  classificacao = null,
  objecao = null,
  referencia = null,
  ultimasMensagens = [],
} = {}) {
  const textoLimpo = String(texto ?? "").trim();
  const estadoSimulacao = diagnosticarEstadoSimulacao(memoria);
  let objecaoAtiva = objecao || identificarObjecao(textoLimpo);
  if (
    !objecaoAtiva &&
    aceitouAAbordagem(textoLimpo) &&
    (estadoSimulacao.status !== "ausente" ||
      ["proposta_enviada", "simulacao_apresentada", "em_negociacao", "proposta_apresentada"].includes(
        conversa?.etapa
      ))
  ) {
    objecaoAtiva = criarObjetoAcordoFechamento();
  }
  const prioridades = diagnosticarPrioridadesCliente(textoLimpo, memoria);
  const informacoesConhecidas = oQueJaSei(memoria);
  const informacoesPendentes = queFalta(memoria);
  const temperatura = classificarTemperaturaLead({
    conversa,
    memoria,
    ultimaClassificacao: classificacao,
    objecaoAtual: objecaoAtiva,
  });

  // Detecta pedido explícito de atendimento humano (com guarda estrita de negação)
  const ehNegacaoHumano =
    /\b(?:n[aã]o\s+(?:quero|vou|posso|preciso(?:\s+de)?)\s+(?:falar\s+com(?:\s+(?:uma?\s+|algum[a]?\s+)?)?(?:humano|atendente|consultor|gerente|pessoa|ningu[eé]m)|atendimento(?!\s+com\s+rob[oô])|atendente(?:\s+agora)?)|sem\s+(?:atendente|humano|consultor)|n[aã]o\s+precisa\s+de\s+(?:atendente|humano|pessoa)|n[aã]o\s+quero\s+falar\s+com\s+ningu[eé]m)\b/i.test(
      textoLimpo
    );

  const pedeAtendimentoHumano =
    !ehNegacaoHumano &&
    (classificacao?.motivo === "pediu atendimento humano" ||
      /\b(?:falar\s+com\s+(?:uma?\s+|algum[a]?\s+)?(?:atendente|humano|pessoa|gerente|consultor(?:\s+de\s+verdade)?)|atendente\s+humano|(?:pessoa|alguem|humano|atendente|consultor)\s+de\s+verdade|atendimento\s+humano|(?:passa|passar|transfere|transferir|chama|chamar|encaminhe|encaminhar)\s+(?:pra|para|pro|ao?)?\s*(?:uma?\s+)?(?:alguem|humano|atendente|consultor|pessoa)|quero\s+(?:uma?\s+)?(?:pessoa|humano|atendente|consultor)(?:\s+de\s+verdade)?|tem\s+(?:algu[eé]m|uma?\s+pessoa)\s+humano|(?:n[aã]o\s+quero|sem)\s+(?:rob[oô]|m[aá]quina|bot)[,\s]+(?:quero|me\s+passa|passa)\s+(?:uma?\s+)?(?:pessoa|humano|atendente|consultor))\b/i.test(
        textoLimpo
      ));

  // Detecta se é recusa reiterada (segunda negativa seguida após já ter dito que não tinha interesse)
  const historicoTexto = Array.isArray(ultimasMensagens)
    ? ultimasMensagens.map((m) => String(m?.texto || m?.conteudo || "")).join("\n")
    : "";
  const recusaReiterada =
    /\b(n[aã]o\s+quero\s+mesmo|j[aá]\s+disse\s+que\s+n[aã]o|n[aã]o\s+insista|n[aã]o\s+tenho\s+interesse\s+mesmo)\b/i.test(
      textoLimpo
    ) ||
    (objecaoAtiva?.tipo === TIPOS_OBJECAO.NAO_TEM_INTERESSE &&
      /\b(revis[aã]o\s+para\s+reduzir\s+os\s+juros|deixe\s+o\s+canal\s+aberto|qualquer\s+d[uú]vida\s+futura|n[aã]o\s+vou\s+insistir)\b/i.test(
        historicoTexto
      ));

  const pedidoEncerramento = Boolean(
    objecaoAtiva?.tipo === TIPOS_OBJECAO.OPT_OUT_EXPLICITO ||
      objecaoAtiva?.tipo === TIPOS_OBJECAO.ENCERRAR_CONVERSA ||
      recusaReiterada
  );

  const tipoEncerramento =
    objecaoAtiva?.tipo === TIPOS_OBJECAO.OPT_OUT_EXPLICITO
      ? "opt_out_lgpd"
      : objecaoAtiva?.tipo === TIPOS_OBJECAO.ENCERRAR_CONVERSA || recusaReiterada
        ? "recusa_definitiva"
        : null;

  // Detecta pergunta ou tentativa de usar simulação que está desatualizada/expirada
  const cobrandoSimulacaoOuFechamento =
    estadoSimulacao.status === "desatualizada" &&
    (referencia?.alvo === "simulacao" ||
      referencia?.alvo === "valor_ja_dito" ||
      objecaoAtiva?.tipo === TIPOS_OBJECAO.ACORDO_FECHAMENTO ||
      /\b(aquele\s+valor|aquela\s+simula[cç][aã]o|ainda\s+vale|quero\s+fechar|quanto\s+ficou|valor\s+que\s+voc[eê]\s+falou)\b/i.test(
        textoLimpo
      ));

  const fechamentoInconsistente =
    estadoSimulacao.status === "inconsistente" &&
    objecaoAtiva?.tipo === TIPOS_OBJECAO.ACORDO_FECHAMENTO;

  const fechamentoSemSimulacao =
    !estadoSimulacao.temSimulacaoValida &&
    estadoSimulacao.status !== "desatualizada" &&
    estadoSimulacao.status !== "inconsistente" &&
    objecaoAtiva?.tipo === TIPOS_OBJECAO.ACORDO_FECHAMENTO;

  // Determina a intenção principal do cliente (pedido de humano tem prioridade sobre recusa/encerramento)
  let intencaoCliente = "conversa_geral";
  if (pedeAtendimentoHumano) {
    intencaoCliente = "solicita_humano";
  } else if (pedidoEncerramento) {
    intencaoCliente = "encerramento";
  } else if (cobrandoSimulacaoOuFechamento) {
    intencaoCliente = "simulacao_desatualizada";
  } else if (fechamentoInconsistente) {
    intencaoCliente = "simulacao_inconsistente";
  } else if (fechamentoSemSimulacao) {
    intencaoCliente = "fechamento_sem_simulacao";
  } else if (objecaoAtiva?.tipo === TIPOS_OBJECAO.ACORDO_FECHAMENTO) {
    intencaoCliente = "pronto_para_fechar";
  } else if (objecaoAtiva) {
    intencaoCliente = objecaoAtiva.tipo;
  } else if (prioridades.principal?.objetivo === "reduzir_parcela") {
    intencaoCliente = "interesse_reduzir_parcela";
  } else if (prioridades.principal?.objetivo === "troco") {
    intencaoCliente = "interesse_dinheiro_rapido";
  } else if (
    aceitouAAbordagem(textoLimpo) ||
    /\b(quero\s+saber|como\s+fa[cç]o|me\s+manda\s+a\s+simula[cç][aã]o|quanto\s+libera|simula\s+pra\s+mim)\b/i.test(
      textoLimpo
    )
  ) {
    intencaoCliente = "interesse_simulacao";
  }

  // Determina o nível de interesse demonstrado
  let interesseDemonstrado = "medio";
  if (pedidoEncerramento || objecaoAtiva?.tipo === TIPOS_OBJECAO.NAO_TEM_INTERESSE) {
    interesseDemonstrado = "recusa";
  } else if (
    objecaoAtiva?.tipo === TIPOS_OBJECAO.ACORDO_FECHAMENTO ||
    intencaoCliente === "interesse_dinheiro_rapido" ||
    intencaoCliente === "interesse_reduzir_parcela" ||
    intencaoCliente === "interesse_simulacao"
  ) {
    interesseDemonstrado = "alto";
  } else if (
    objecaoAtiva &&
    [
      TIPOS_OBJECAO.DUVIDA_REFINANCIAMENTO,
      TIPOS_OBJECAO.QUESTIONA_120_MESES,
      TIPOS_OBJECAO.QUESTIONA_PS,
      TIPOS_OBJECAO.COMPARANDO_PROPOSTAS,
      TIPOS_OBJECAO.CUSTO_TOTAL,
    ].includes(objecaoAtiva.tipo)
  ) {
    interesseDemonstrado = "medio";
  } else if (objecaoAtiva) {
    interesseDemonstrado = "baixo";
  }

  const precisaSimulacaoDoConsultor =
    !estadoSimulacao.temSimulacaoValida &&
    !objecaoAtiva &&
    (intencaoCliente === "interesse_dinheiro_rapido" ||
      intencaoCliente === "interesse_reduzir_parcela" ||
      intencaoCliente === "interesse_simulacao" ||
      Boolean(classificacao?.precisaDoRyan)) &&
    informacoesPendentes.length === 0;

  const precisaEncaminhamentoHumano = Boolean(
    pedeAtendimentoHumano ||
      cobrandoSimulacaoOuFechamento ||
      fechamentoInconsistente ||
      fechamentoSemSimulacao ||
      objecaoAtiva?.exigeValidacaoHumana ||
      precisaSimulacaoDoConsultor
  );

  let motivoEncaminhamento = null;
  if (pedeAtendimentoHumano) {
    motivoEncaminhamento = "cliente_pediu_humano";
  } else if (cobrandoSimulacaoOuFechamento) {
    motivoEncaminhamento = "simulacao_desatualizada_requer_recalculo";
  } else if (fechamentoInconsistente) {
    motivoEncaminhamento = "simulacao_inconsistente_requer_revisao";
  } else if (fechamentoSemSimulacao) {
    motivoEncaminhamento = "fechamento_sem_simulacao_valida";
  } else if (objecaoAtiva?.exigeValidacaoHumana) {
    motivoEncaminhamento = `validacao_humana_${objecaoAtiva.tipo}`;
  } else if (precisaSimulacaoDoConsultor) {
    motivoEncaminhamento = "apurar_simulacao_real";
  }

  const estagioComercial = identificarEstagioComercial({
    conversa,
    memoria,
    objecao: objecaoAtiva,
    estadoSimulacao,
  });

  const possibilidadeRealAvanco =
    !pedidoEncerramento &&
    conversa?.atender !== false &&
    conversa?.opt_out !== true &&
    objecaoAtiva?.tipo !== TIPOS_OBJECAO.INSATISFEITO_ATENDIMENTO;

  return {
    conversa,
    estagioComercial,
    intencaoCliente,
    interesseDemonstrado,
    prioridadeCliente:
      prioridades.principal?.dimensaoValor || DIMENSOES_VALOR_CLIENTE.POSSIBILIDADE_REDUCAO,
    diagnosticoPrioridades: prioridades,
    objecaoPrincipal: objecaoAtiva,
    informacoesConhecidas,
    informacoesPendentes,
    presencaSimulacaoValida: estadoSimulacao.temSimulacaoValida,
    estadoSimulacao,
    possibilidadeRealAvanco,
    necessidadeEncaminhamentoHumano: precisaEncaminhamentoHumano,
    motivoEncaminhamento,
    pedidoEncerramento,
    tipoEncerramento,
    temperaturaLead: temperatura,
  };
}

/**
 * Fase 2, 3, 4 e 5 — Escolhe a estratégia comercial contextualizada e monta
 * a resposta consultiva natural + diretrizes para o redator.
 */
export function escolherEstrategiaComercial(contexto, { nomeCliente = "", memoria = {} } = {}) {
  const ctx = contexto || analisarContextoComercial({ memoria });
  const nome = nomeCliente || memoria?.nome || "";
  const voc = vocativoInicio(nome);
  const banco = memoria?.banco || "Santander";
  const obj = ctx.objecaoPrincipal;

  // 1. Cliente pediu explicitamente para falar com uma pessoa / atendente humano
  if (ctx.intencaoCliente === "solicita_humano" || ctx.pedeAtendimentoHumano) {
    return {
      finalidade: FINALIDADES_COMERCIAIS.ENCAMINHAR_CONSULTOR,
      estagioComercial: ESTAGIOS_COMERCIAIS.ESCALONADO_HUMANO,
      acaoRecomendada: "PEDIR_AO_CONSULTOR",
      encaminharParaConsultor: true,
      motivoEncaminhamento: "cliente_pediu_humano",
      fontesConceituaisPermitidas: [],
      respostaConsultiva:
        `${voc}com certeza! Já estou passando seu atendimento diretamente para o nosso consultor falar com você por aqui.`,
      diretrizPrompt:
        "FINALIDADE COMERCIAL: Transferir imediatamente a conversa para atendimento humano, conforme solicitado pelo cliente.",
    };
  }

  // 1b. Encerramento ou Opt-out explícito
  if (ctx.pedidoEncerramento) {
    const textoEncerramento =
      ctx.tipoEncerramento === "opt_out_lgpd"
        ? `${voc}compreendo perfeitamente. Seu número foi descadastrado da nossa lista e você não receberá novas mensagens. Tenha um ótimo dia.`
        : `${voc}compreendo perfeitamente e respeito sua decisão. Encerro nosso contato por aqui sem qualquer insistência. Se precisar de alguma revisão no futuro, fico à disposição. Tenha um ótimo dia!`;

    return {
      finalidade: FINALIDADES_COMERCIAIS.ENCERRAR_CONTATO,
      estagioComercial: ESTAGIOS_COMERCIAIS.ENCERRADO,
      acaoRecomendada: "RESPONDER",
      encerrarAtendimento: true,
      optOutLegal: ctx.tipoEncerramento === "opt_out_lgpd",
      encaminharParaConsultor: false,
      fontesConceituaisPermitidas: [],
      respostaConsultiva: textoEncerramento,
      diretrizPrompt:
        "FINALIDADE COMERCIAL: Encerrar o contato com respeito imediato, sem tentar contornar uma recusa definitiva.",
    };
  }

  // 1c. Conversa já sob atendimento humano ou aguardando consultor na fila
  if (
    ctx.conversa?.so_voce === true ||
    ctx.conversa?.soVoce === true ||
    ctx.conversa?.estagio === "aguardando_voce" ||
    ctx.conversa?.estagio === "aguardando_consultor" ||
    ctx.conversa?.temPendenciaAberta === true
  ) {
    return {
      finalidade: FINALIDADES_COMERCIAIS.ENCAMINHAR_CONSULTOR,
      estagioComercial: ESTAGIOS_COMERCIAIS.ESCALONADO_HUMANO,
      acaoRecomendada: "AGUARDAR",
      encaminharParaConsultor: false,
      fontesConceituaisPermitidas: [],
      respostaConsultiva: null,
      diretrizPrompt:
        "FINALIDADE COMERCIAL: Conversa sob controle humano ou com pendência aberta; aguardar resposta do consultor sem intervenção do bot.",
    };
  }

  // 2. Simulação desatualizada, inconsistente ou ausente ao tentar fechar
  if (
    ctx.intencaoCliente === "simulacao_desatualizada" ||
    ctx.estadoSimulacao?.status === "desatualizada"
  ) {
    const respostaDesatualizada =
      `${voc}como aquela simulação anterior já passou do prazo de validade da tabela do ${banco}, não vou te confirmar o número antigo para não te passar nada desatualizado. ` +
      `Já acionei o consultor agora mesmo para atualizar o cálculo do seu contrato no sistema e te passar o valor vigente certinho.`;

    return {
      finalidade: FINALIDADES_COMERCIAIS.ENCAMINHAR_CONSULTOR,
      estagioComercial: ESTAGIOS_COMERCIAIS.ESCALONADO_HUMANO,
      acaoRecomendada: "PEDIR_AO_CONSULTOR",
      encaminharParaConsultor: true,
      motivoEncaminhamento: "simulacao_desatualizada",
      fontesConceituaisPermitidas: [],
      respostaConsultiva: respostaDesatualizada,
      diretrizPrompt:
        "FINALIDADE COMERCIAL: Informar com transparência que a simulação anterior expirou/desatualizou na tabela do banco, sem prometer o número vencido, e encaminhar para o consultor atualizar os valores.",
    };
  }

  if (
    ctx.intencaoCliente === "simulacao_inconsistente" ||
    ctx.estadoSimulacao?.status === "inconsistente" ||
    ctx.intencaoCliente === "fechamento_sem_simulacao"
  ) {
    const motivo =
      ctx.estadoSimulacao?.status === "inconsistente"
        ? "simulacao_inconsistente"
        : "fechamento_sem_simulacao";
    return {
      finalidade: FINALIDADES_COMERCIAIS.ENCAMINHAR_CONSULTOR,
      estagioComercial: ESTAGIOS_COMERCIAIS.ESCALONADO_HUMANO,
      acaoRecomendada: "PEDIR_AO_CONSULTOR",
      encaminharParaConsultor: true,
      motivoEncaminhamento: motivo,
      fontesConceituaisPermitidas: [],
      respostaConsultiva:
        `${voc}antes de avançarmos para a documentação ou link de formalização, preciso que o consultor confirme a simulação válida do seu contrato no ${banco}. Já acionei ele aqui e te retorno em seguida.`,
      diretrizPrompt:
        "FINALIDADE COMERCIAL: Não solicitar documentos nem prometer link sem simulação consistente e válida; acionar o consultor para validar os números primeiro.",
    };
  }

  // 3. Cliente pronto para fechar / Acordo de fechamento (Cenário 15) — exige simulação válida!
  if (obj?.tipo === TIPOS_OBJECAO.ACORDO_FECHAMENTO) {
    if (!ctx.presencaSimulacaoValida) {
      return {
        finalidade: FINALIDADES_COMERCIAIS.ENCAMINHAR_CONSULTOR,
        estagioComercial: ESTAGIOS_COMERCIAIS.ESCALONADO_HUMANO,
        acaoRecomendada: "PEDIR_AO_CONSULTOR",
        encaminharParaConsultor: true,
        motivoEncaminhamento: "fechamento_sem_simulacao_valida",
        fontesConceituaisPermitidas: [],
        respostaConsultiva:
          `${voc}vou confirmar os valores atualizados da sua simulação com o consultor primeiro para seguirmos com toda segurança.`,
        diretrizPrompt:
          "FINALIDADE COMERCIAL: Encaminhar ao consultor para validar a simulação antes de iniciar coleta documental.",
      };
    }

    const pedidoDoc = montarPedido(memoria);
    if (pedidoDoc && pedidoDoc.chaves?.length > 0) {
      return {
        finalidade: FINALIDADES_COMERCIAIS.CONVIDAR_FECHAMENTO,
        estagioComercial: ESTAGIOS_COMERCIAIS.FECHAMENTO_DOCUMENTOS,
        acaoRecomendada: "PERGUNTAR_CLIENTE",
        pedido: pedidoDoc,
        encaminharParaConsultor: false,
        fontesConceituaisPermitidas: [],
        respostaConsultiva:
          `${voc}excelente, vamos dar andamento com toda segurança! Para o consultor e o gerente fazerem a conferência do seu contrato no ${banco}, ${pedidoDoc.texto.charAt(0).toLowerCase()}${pedidoDoc.texto.slice(1)}`,
        diretrizPrompt:
          "FINALIDADE COMERCIAL: Convidar naturalmente para o fechamento solicitando apenas 1 documento pendente por vez, sem escolhas forçadas nem pressão artificial.",
      };
    }

    return {
      finalidade: FINALIDADES_COMERCIAIS.CONVIDAR_FECHAMENTO,
      estagioComercial: ESTAGIOS_COMERCIAIS.FECHAMENTO_DOCUMENTOS,
      acaoRecomendada: "PEDIR_AO_CONSULTOR",
      encaminharParaConsultor: true,
      motivoEncaminhamento: "cliente_pronto_para_fechar",
      fontesConceituaisPermitidas: [],
      respostaConsultiva:
        `${voc}perfeito! Já temos os dados aqui e acionei o consultor junto com a conferência do gerente para preparar o seu link oficial do ${banco} com biometria facial.`,
      diretrizPrompt:
        "FINALIDADE COMERCIAL: Confirmar o avanço para a conferência do consultor e do gerente para emissão do link oficial de fechamento.",
    };
  }

  // 4. Tratamento de objeções e dúvidas específicas (Cenários 3 a 13, 16, 17, 19, 20)
  if (obj) {
    const fontesConceituais = [];
    if (obj.permitirRegra120Meses) {
      fontesConceituais.push("120 meses");
    }

    const partes = [
      `${voc}${obj.reconhecimento.charAt(0).toLowerCase()}${obj.reconhecimento.slice(1)}`,
      obj.explicacao,
    ];
    if (obj.proximoPassoOpcional) {
      partes.push(obj.proximoPassoOpcional);
    }

    const respostaObjecao = partes.filter(Boolean).join(" ");

    let finalidade = FINALIDADES_COMERCIAIS.REMOVER_OBJECAO_LEGITIMA;
    if (obj.tipo === TIPOS_OBJECAO.DUVIDA_REFINANCIAMENTO || obj.tipo === TIPOS_OBJECAO.NAO_ENTENDEU) {
      finalidade = FINALIDADES_COMERCIAIS.ESCLARECER_DUVIDA;
    } else if (obj.tipo === TIPOS_OBJECAO.ME_CHAMA_DEPOIS || obj.tipo === TIPOS_OBJECAO.VOU_PENSAR) {
      finalidade = FINALIDADES_COMERCIAIS.AGENDAR_RETORNO;
    } else if (
      obj.exigeValidacaoHumana &&
      obj.tipo !== TIPOS_OBJECAO.NAO_QUERO_AUMENTAR_DIVIDA
    ) {
      finalidade = FINALIDADES_COMERCIAIS.ENCAMINHAR_CONSULTOR;
    }

    return {
      finalidade,
      estagioComercial: obj.exigeValidacaoHumana
        ? ESTAGIOS_COMERCIAIS.ESCALONADO_HUMANO
        : ESTAGIOS_COMERCIAIS.TRATAMENTO_OBJECAO,
      acaoRecomendada: obj.exigeValidacaoHumana ? "PEDIR_AO_CONSULTOR" : "RESPONDER",
      encaminharParaConsultor: Boolean(obj.exigeValidacaoHumana),
      motivoEncaminhamento: obj.exigeValidacaoHumana ? `objecao_${obj.tipo}` : null,
      fontesConceituaisPermitidas: fontesConceituais,
      respostaConsultiva: respostaObjecao,
      diretrizPrompt: [
        `FINALIDADE COMERCIAL: ${finalidade}`,
        `IDENTIFICAÇÃO CONTEXTUAL: ${obj.identificacaoContextual}`,
        `RECONHECIMENTO EMPÁTICO: ${obj.reconhecimento}`,
        `EXPLICAÇÃO VERDADEIRA: ${obj.explicacao}`,
        obj.proximoPassoOpcional ? `PRÓXIMO PASSO OPCIONAL: ${obj.proximoPassoOpcional}` : null,
        `CRITÉRIO DE ENCERRAMENTO: ${obj.criterioEncerramento}`,
        obj.diretriz,
      ]
        .filter(Boolean)
        .join("\n"),
    };
  }

  // 5. Se já existe simulação válida na memória e o cliente demonstra interesse em dinheiro rápido ou reduzir parcela
  if (ctx.presencaSimulacaoValida) {
    const proposta = apresentarPropostaComValor({
      nomeCliente: nome,
      memoria,
      prioridadeCliente: ctx.prioridadeCliente,
    });

    return {
      finalidade: FINALIDADES_COMERCIAIS.APRESENTAR_BENEFICIO_COMPROVADO,
      estagioComercial: ESTAGIOS_COMERCIAIS.PROPOSTA_APRESENTADA,
      acaoRecomendada: "RESPONDER",
      encaminharParaConsultor: false,
      fontesConceituaisPermitidas: [],
      respostaConsultiva: proposta,
      diretrizPrompt:
        `FINALIDADE COMERCIAL: Apresentar a proposta verificada conectando ao que importa para o cliente (${ctx.prioridadeCliente}), com transparência sobre a parcela e o prazo verificados.`,
    };
  }

  // 6. Cenário 1: Cliente interessado em dinheiro rápido (sem simulação calculada ainda)
  if (ctx.intencaoCliente === "interesse_dinheiro_rapido") {
    const perguntaDiagnostico = proximaPerguntaSpin({ memoria });
    if (perguntaDiagnostico && ctx.informacoesPendentes.includes(perguntaDiagnostico.campoFaltante)) {
      return {
        finalidade: FINALIDADES_COMERCIAIS.DIAGNOSTICAR_PRIORIDADE,
        estagioComercial: ESTAGIOS_COMERCIAIS.QUALIFICACAO_SIMULACAO,
        acaoRecomendada: "PERGUNTAR_CLIENTE",
        encaminharParaConsultor: false,
        fontesConceituaisPermitidas: [],
        respostaConsultiva:
          `${voc}consigo verificar agora mesmo quanto libera de troco na sua conta mantendo a sua parcela atual sem aumento. ${perguntaDiagnostico.pergunta}`,
        diretrizPrompt:
          "FINALIDADE COMERCIAL: Atender com agilidade o cliente que busca dinheiro rápido na conta, coletando apenas o dado essencial que falta para liberar a simulação.",
      };
    }

    return {
      finalidade: FINALIDADES_COMERCIAIS.ENCAMINHAR_CONSULTOR,
      estagioComercial: ESTAGIOS_COMERCIAIS.QUALIFICACAO_SIMULACAO,
      acaoRecomendada: "PEDIR_AO_CONSULTOR",
      encaminharParaConsultor: true,
      motivoEncaminhamento: "apurar_troco_rapido",
      fontesConceituaisPermitidas: [],
      respostaConsultiva:
        `${voc}perfeito! Como o seu foco é liberar o valor na conta com rapidez mantendo a parcela do seu contrato no ${banco}, já acionei o consultor para puxar o valor exato disponível pra você agora.`,
      diretrizPrompt:
        "FINALIDADE COMERCIAL: Confirmar agilidade na apuração do valor líquido (troco) junto ao consultor, sem inventar números antes do cálculo.",
    };
  }

  // 7. Cenário 2: Cliente interessado apenas em reduzir parcela (sem querer troco / alongamento desnecessário)
  if (ctx.intencaoCliente === "interesse_reduzir_parcela") {
    const perguntaDiagnostico = proximaPerguntaSpin({ memoria });
    if (perguntaDiagnostico && ctx.informacoesPendentes.includes(perguntaDiagnostico.campoFaltante)) {
      return {
        finalidade: FINALIDADES_COMERCIAIS.DIAGNOSTICAR_PRIORIDADE,
        estagioComercial: ESTAGIOS_COMERCIAIS.QUALIFICACAO_SIMULACAO,
        acaoRecomendada: "PERGUNTAR_CLIENTE",
        encaminharParaConsultor: false,
        fontesConceituaisPermitidas: [],
        respostaConsultiva:
          `${voc}perfeito, se a sua prioridade é aliviar o desconto mensal, focamos a revisão especificamente em reduzir a parcela do contrato, sem precisar liberar troco se você não quiser. ${perguntaDiagnostico.pergunta}`,
        diretrizPrompt:
          "FINALIDADE COMERCIAL: Alinhar a estratégia ao objetivo exclusivo de reduzir a parcela mensal, sem empurrar novo empréstimo ou troco.",
      };
    }

    return {
      finalidade: FINALIDADES_COMERCIAIS.ENCAMINHAR_CONSULTOR,
      estagioComercial: ESTAGIOS_COMERCIAIS.QUALIFICACAO_SIMULACAO,
      acaoRecomendada: "PEDIR_AO_CONSULTOR",
      encaminharParaConsultor: true,
      motivoEncaminhamento: "apurar_reducao_parcela",
      fontesConceituaisPermitidas: [],
      respostaConsultiva:
        `${voc}combinado! Já deixei registrado que sua prioridade é exclusivamente reduzir o valor da parcela mensal no ${banco} e acionei o consultor para calcular quanto conseguimos abater na sua prestação.`,
      diretrizPrompt:
        "FINALIDADE COMERCIAL: Confirmar foco exclusivo na redução do desconto mensal e encaminhar ao consultor para cálculo exato.",
    };
  }

  // 8. Cliente aceitou abordagem ou pediu simulação
  if (ctx.intencaoCliente === "interesse_simulacao") {
    return {
      finalidade: FINALIDADES_COMERCIAIS.SOLICITAR_AUTORIZACAO_SIMULAR,
      estagioComercial: ESTAGIOS_COMERCIAIS.QUALIFICACAO_SIMULACAO,
      acaoRecomendada: "PEDIR_AO_CONSULTOR",
      encaminharParaConsultor: true,
      motivoEncaminhamento: "cliente_autorizou_simulacao",
      fontesConceituaisPermitidas: [],
      respostaConsultiva:
        `${voc}ótimo! Já estou conferindo aqui no sistema a condição atualizada do seu contrato no ${banco} e já te passo os números certinhos.`,
      diretrizPrompt:
        "FINALIDADE COMERCIAL: Confirmar que a simulação autorizada está sendo apurada com precisão.",
    };
  }

  // 9. Diagnóstico consultivo inicial
  const proxSpin = proximaPerguntaSpin({ memoria });
  return {
    finalidade: FINALIDADES_COMERCIAIS.DIAGNOSTICAR_PRIORIDADE,
    estagioComercial: ctx.estagioComercial,
    acaoRecomendada: "RESPONDER",
    encaminharParaConsultor: false,
    fontesConceituaisPermitidas: [],
    respostaConsultiva: proxSpin
      ? `${voc}${proxSpin.pergunta}`
      : `${voc}para eu direcionar a revisão do seu contrato no ${banco} do jeito mais vantajoso pra você: hoje você prefere liberar um valor na conta mantendo a parcela ou focar em reduzir o desconto mensal?`,
    diretrizPrompt:
      "FINALIDADE COMERCIAL: Diagnosticar com naturalidade o que mais importa para o cliente (liberar troco na conta ou reduzir a parcela mensal) antes de propor fechamento.",
  };
}
