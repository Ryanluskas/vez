/*
  ============================================================================
  INTERPRETADOR CONTEXTUAL UNIFICADO — FONTE ÚNICA DE DECISÃO

  Elimina a divergência entre abordagem.js, referencias.js, fluxo.js e
  roteiro_capitalcred.js.

  Regra inviolável:
    Um único "sim" autoriza NO MÁXIMO a finalidade exata da última pergunta
    efetivamente entregue ao cliente (ou da mensagem citada por ele).
    - "Sim" após "É você mesma?"               -> identidade_confirmada
    - "Sim" após "Posso te explicar?"           -> explicacao_permitida
    - "Sim" após "Posso solicitar simulação?"   -> autorizacao_simulacao
    - "Pode olhar" após "Posso te explicar?"    -> confirmar_finalidade_antes_de_simular
  ============================================================================
*/

import { extrairPorRegra } from "../extrair.js";
import { classificarNumeroIsoladoContextual } from "../numeros.js";

export const FINALIDADES_PERGUNTA = Object.freeze({
  CONFIRMAR_IDENTIDADE: "CONFIRMAR_IDENTIDADE",
  PERMITIR_EXPLICACAO: "PERMITIR_EXPLICACAO",
  AUTORIZAR_SIMULACAO: "AUTORIZAR_SIMULACAO",
  CONFIRMAR_ALTERNATIVA: "CONFIRMAR_ALTERNATIVA",
  CONFIRMAR_USO_MARGEM: "CONFIRMAR_USO_MARGEM",
  AUTORIZAR_LISTA_DOCUMENTAL: "AUTORIZAR_LISTA_DOCUMENTAL",
  CONFIRMAR_ENTENDIMENTO: "CONFIRMAR_ENTENDIMENTO",
  SOLICITAR_DOCUMENTO: "SOLICITAR_DOCUMENTO",
  CONFIRMAR_CONDICOES: "CONFIRMAR_CONDICOES",
});

function simplificar(texto) {
  return String(texto ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

const ACEITE_SIMPLES =
  /^(?:sim|pode|pode sim|pode explicar|manda|pode mandar|manda sim|quero|claro|com certeza|bora|vamos|isso|isso mesmo|aceito|ok|ta|tá|beleza|blz|por favor|pf|sim por favor|manda ai|pode seguir|pode continuar|pode falar|sim,? pode falar|beleza,?\s*pode\s+falar(?:\s+como\s+funciona)?|pode ver|pode olhar|confirmo|combinado|fechado|sou eu|sou eu mesm[oa]|eu mesm[oa]|[eé] sim|fala)[\s!.,?]*$/i;

const PODE_OLHAR_OU_AVANCAR =
  /^(?:pode olhar|pode ver|pode conferir|pode puxar|da uma olhada|olha ai|ve ai|verifica ai)[\s!.,?]*$/i;

const CONFIRMA_IDENTIDADE_RX =
  /^(?:sim|sou eu|sou eu mesm[oa]|isso|isso mesm[oa]|eu mesm[oa]|[eé] sim|fala|pode falar|sim,? pode falar|ta falando com (?:ela|ele)|aqui [eé] (?:ela|ele))[\s!.,?]*$/i;

const QUEM_E_COM_SIM =
  /^(?:sim|sou eu|isso|eu mesm[oa])[\s,!.;-]+(?:quem\s+[eé]|quem\s+fala|quem\s+(?:esta|ta)\s+falando|com\s+quem\s+(?:eu\s+)?falo)/i;

const QUEM_E =
  /^\s*(?:quem\s+[eé]|quem\s+fala|quem\s+(?:esta|ta)\s+falando|depende,?\s*quem\s+[eé]|oi,?\s*quem\s+[eé]|com\s+quem\s+(?:eu\s+)?falo)[\s!.,?]*$/i;

const NUMERO_ERRADO =
  /\b(?:numero\s+(?:errado|incorreto|trocado)|nao\s+sou\s+(?:essa\s+pessoa|ele|ela)|desconheco\s+essa\s+pessoa|aqui\s+nao\s+(?:tem|mora|existe|trabalha)|enganou|engano|ligou\s+errado|mandou\s+(?:errado|pra\s+pessoa\s+errada))\b/i;

const ORIGEM_NUMERO =
  /\b(?:como\s+(?:consegu\w*|achou|pegaram|pegou)|de\s+onde\s+(?:tirou|pegaram|veio)|onde\s+consegu\w*)\s+(?:o\s+)?(?:meu\s+)?(?:numero|contato|telefone|zap|whatsapp)\b/i;

const MOTIVO_CONTATO_CURTO =
  /\b(?:do\s+que\s+se\s+trata|sobre\s+o\s+que|qual\s+o\s+assunto|qual\s+o\s+motivo|o\s+que\s+(?:voce|vc)\s+quer|o\s+que\s+precisa|pode\s+dizer)\b/i;

const PEDE_FALAR_RYAN =
  /\b(?:quero\s+falar\s+com\s+(?:o\s+)?ryan|falar\s+(?:direto\s+)?com\s+(?:o\s+)?(?:ryan|humano|atendente|pessoa)|me\s+passa\s+(?:pro|para\s+o)\s+ryan|chama\s+o\s+ryan|prefiro\s+falar\s+com\s+(?:o\s+)?ryan)\b/i;

const ESCLARECIMENTO =
  /^(?:o\s*que|que|como\s*assim|nao\s*entendi|ha|ahn|oi\s*\?\s*que|explica\s*melhor|nao\s*entendi\s*direito)\??$/i;

const NAO_OUTRO_EMPRESTIMO =
  /\bnao\s+(?:quero|vou|preciso)\s+(?:fazer\s+)?(?:outro|mais\s+um|novo)\s+emprestimo\b/i;

const RECUSA_CURTA =
  /^(?:nao|nao\s+quero|nao\s+vou|nao\s+tenho|nao\s+vou\s+mandar|nao\s+quero\s+mandar|prefiro\s+nao(?:\s+mandar|\s+enviar)?|nao\s+mando|nao\s+envio|agora\s+nao|deixa\s+pra\s+la)[\s!.,?]*$/i;

const SAUDACAO_CURTA =
  /^(?:oi+|ola|bom\s+dia|boa\s+tarde|boa\s+noite|opa|e\s+ai|tudo\s+bem(?:,?\s*e\s+(?:voce|vc))?|tudo\s+otimo(?:,?\s*e\s+(?:voce|vc))?|tudo\s+certo(?:,?\s*e\s+(?:voce|vc))?|bem,?\s*e\s+(?:voce|vc))[\s!.,?]*$/i;

/**
 * Classifica deterministicamente a finalidade da última pergunta entregue pelo agente.
 */
export function classificarFinalidadePergunta(textoPergunta = "") {
  const s = simplificar(textoPergunta);
  if (!s) return null;

  // Ordem do mais específico para o mais genérico
  if (
    /\b(?:confirma\s+(?:essas?|as)\s+condic\w*|de\s+acordo\s+com\s+(?:essas?|as|todas\s+as)\s+condic\w*|confirma\s+(?:tudo|o\s+entendimento\s+e\s+a\s+escolha)|podemos\s+formalizar)\b/.test(s)
  ) {
    return FINALIDADES_PERGUNTA.CONFIRMAR_CONDICOES;
  }

  if (
    /\b(?:lista\s+(?:de\s+|dos\s+)?document\w*|listinha\s+(?:de\s+|dos\s+)?document\w*|posso\s+(?:te\s+)?(?:mandar|enviar|passar)\s+a\s+lista)\b/.test(s)
  ) {
    return FINALIDADES_PERGUNTA.AUTORIZAR_LISTA_DOCUMENTAL;
  }

  if (
    /\b(?:contracheque|holerite|rg|cnh|comprovante\s+de\s+resid\w*|extrato\s+de\s+consign\w*|me\s+(?:manda|envia|passa)\s+(?:a\s+foto|o\s+pdf|os\s+document\w*))\b/.test(s)
  ) {
    return FINALIDADES_PERGUNTA.SOLICITAR_DOCUMENTO;
  }

  if (
    /\b(?:usar\s+(?:a\s+)?(?:sua\s+)?margem|margem\s+disponivel|utilizar\s+(?:sua\s+)?margem|quer\s+usar\s+sua\s+margem)\b/.test(s)
  ) {
    return FINALIDADES_PERGUNTA.CONFIRMAR_USO_MARGEM;
  }

  if (
    /\b(?:qual\s+(?:das\s+duas|opcao|alternativa|prazo)|prefere\s+(?:a\s+primeira|a\s+segunda|\d+x)|opcao\s+1\s+ou\s+2|alternativa\s+\d)\b/.test(s)
  ) {
    return FINALIDADES_PERGUNTA.CONFIRMAR_ALTERNATIVA;
  }

  if (
    /\b(?:posso\s+(?:te\s+)?(?:solicitar|puxar|fazer|mandar|enviar|encaminhar)\s+(?:uma\s+|a\s+|sua\s+)?simulac\w*|quer\s+que\s+eu\s+(?:te\s+)?(?:solicite|puxe|faca|mande|envie)\s+(?:uma\s+|a\s+|sua\s+)?simulac\w*|autoriza\s+(?:uma\s+|a\s+)?simulac\w*|posso\s+ver\s+(?:a\s+)?simulac\w*|dar\s+uma\s+olhada\s+na\s+simulac\w*|simulacao\s+pra\s+(?:voce|vc))\b/.test(s)
  ) {
    return FINALIDADES_PERGUNTA.AUTORIZAR_SIMULACAO;
  }

  if (
    /\b(?:posso\s+te\s+explicar|quer\s+que\s+eu\s+(?:te\s+)?explique|te\s+explico\s+como\s+funciona|quer\s+entender\s+como\s+funciona|explicar\s+como\s+funciona\s+a\s+renovacao|posso\s+te\s+contar\s+como\s+funciona|explico\s+rapidinho)\b/.test(s)
  ) {
    return FINALIDADES_PERGUNTA.PERMITIR_EXPLICACAO;
  }

  if (
    /\b(?:ficou\s+claro|entendeu|deu\s+pra\s+entender|ficou\s+alguma\s+duvida|fez\s+sentido|tudo\s+certo\s+ate\s+aqui)\b/.test(s)
  ) {
    return FINALIDADES_PERGUNTA.CONFIRMAR_ENTENDIMENTO;
  }

  if (
    /\b(?:estou\s+falando\s+com|falo\s+com|e\s+(?:voce|vc)\s+mesm[oa]|e\s+(?:a|o)\s+[a-z]{2,}\s+mesm[oa]|tudo\s+bem\?|tudo\s+certinho\?|como\s+(?:voce|vc)\s+(?:esta|ta))\b/.test(s)
  ) {
    return FINALIDADES_PERGUNTA.CONFIRMAR_IDENTIDADE;
  }

  // Fallback para quebra-gelo curto (ex.: "Maria, boa tarde!")
  if (s.length <= 80 && /\b(?:bom\s+dia|boa\s+tarde|boa\s+noite|oi|ola)\b/.test(s) && s.endsWith("?")) {
    return FINALIDADES_PERGUNTA.CONFIRMAR_IDENTIDADE;
  }

  return null;
}

function resultadoBase(extra = {}) {
  return {
    intencao: "resposta_livre",
    tipo: null,
    finalidadeEsperada: null,
    finalidadeAtendida: null,
    identidadeConfirmada: false,
    autorizouExplicacao: false,
    autorizouSimulacao: false,
    autorizouUsoMargem: false,
    autorizouListaDocumental: false,
    confirmouCondicoes: false,
    precisaConfirmarFinalidade: false,
    estadoSugerido: "RESPONDEU",
    acaoPermitida: null,
    ...extra,
  };
}

/**
 * Interpreta a mensagem do cliente usando UMA única fonte de verdade contextual.
 * Considera última pergunta entregue, mensagem citada, finalidade explícita,
 * estado, histórico recente, pendências, autorizações anteriores e intervenção humana.
 */
export function interpretarIntencaoContextual({
  texto = "",
  ultimaPergunta = "",
  finalidadeUltimaPergunta = null,
  mensagemCitada = "",
  estado = {},
  memoria = null,
  historicoRecente = [],
  pendencias = [],
  autorizacoesAnteriores = [],
  intervencaoHumana = false,
} = {}) {
  const bruto = String(texto ?? "").trim();
  const s = simplificar(bruto);
  const temPendenciaAberta =
    Boolean(estado?.temPendenciaAberta) ||
    estado?.estagio === "aguardando_voce" ||
    (Array.isArray(pendencias) && pendencias.some((p) => !p || p.status === "aberta"));
  const humanoAtivo = Boolean(intervencaoHumana || estado?.so_voce === true);

  // Prioridade da pergunta-alvo: mensagem citada > finalidade explícita > última pergunta entregue
  const perguntaAlvo = String(
    mensagemCitada ||
      ultimaPergunta ||
      memoria?.ultima_pergunta_agente ||
      memoria?.perguntado?._ultima_pergunta_agente ||
      ""
  ).trim();

  const finalidade =
    (mensagemCitada ? classificarFinalidadePergunta(mensagemCitada) : null) ||
    finalidadeUltimaPergunta ||
    memoria?.ultima_pergunta_finalidade ||
    memoria?.perguntado?._ultima_pergunta_finalidade ||
    classificarFinalidadePergunta(perguntaAlvo) ||
    null;

  // Bloqueio estrito se o Ryan assumiu manualmente
  if (humanoAtivo) {
    return resultadoBase({
      intencao: "aguardando_humano",
      finalidadeEsperada: finalidade,
      estadoSugerido: "ATENDIMENTO_HUMANO",
      acaoPermitida: "aguardar_ryan",
    });
  }

  if (NUMERO_ERRADO.test(s)) {
    return resultadoBase({
      intencao: "numero_incorreto",
      finalidadeEsperada: finalidade,
      estadoSugerido: "NUMERO_INCORRETO",
      acaoPermitida: "encerrar_numero_incorreto",
    });
  }

  if (PEDE_FALAR_RYAN.test(s)) {
    return resultadoBase({
      intencao: "pedido_atendimento_humano",
      finalidadeEsperada: finalidade,
      estadoSugerido: "ATENDIMENTO_HUMANO",
      acaoPermitida: "escalar_ryan",
    });
  }

  if (ORIGEM_NUMERO.test(s)) {
    return resultadoBase({
      intencao: "origem_contato",
      finalidadeEsperada: finalidade,
      estadoSugerido: "RESPONDEU",
      acaoPermitida: "explicar_origem_contato",
    });
  }

  // "Sim, quem é?" — confirma identidade, mas pede apresentação ANTES de avançar!
  if (QUEM_E_COM_SIM.test(s)) {
    return resultadoBase({
      intencao: "identidade_confirmada_pergunta_quem_e",
      finalidadeEsperada: finalidade,
      finalidadeAtendida: FINALIDADES_PERGUNTA.CONFIRMAR_IDENTIDADE,
      identidadeConfirmada: true,
      autorizouSimulacao: false,
      estadoSugerido: "IDENTIDADE_CONFIRMADA",
      acaoPermitida: "apresentar_atendimento_e_motivo",
    });
  }

  if (QUEM_E.test(s)) {
    return resultadoBase({
      intencao: "quem_e",
      finalidadeEsperada: finalidade,
      estadoSugerido: "RESPONDEU",
      acaoPermitida: "apresentar_atendimento",
    });
  }

  if (NAO_OUTRO_EMPRESTIMO.test(s)) {
    return resultadoBase({
      intencao: "objecao_novo_emprestimo",
      finalidadeEsperada: finalidade,
      estadoSugerido: "NEGOCIACAO",
      acaoPermitida: "esclarecer_renovacao_sem_pressao",
    });
  }

  if (MOTIVO_CONTATO_CURTO.test(s)) {
    return resultadoBase({
      intencao: "motivo_contato",
      finalidadeEsperada: finalidade,
      estadoSugerido: "RESPONDEU",
      acaoPermitida: "explicar_motivo_contato",
    });
  }

  if (ESCLARECIMENTO.test(s)) {
    return resultadoBase({
      intencao: "pedido_esclarecimento",
      tipo: "pedido_esclarecimento",
      finalidadeEsperada: finalidade,
      estadoSugerido: "RESPONDEU",
      acaoPermitida: "explicar_melhor",
      ultimaPerguntaAgente: perguntaAlvo || null,
    });
  }

  // "Oi?" curto / cobrança de retorno
  if (/^(?:oi\?+|ola\?+|alguem\s*ai\??|e\s*ai\??|conseguiu\s*ver\??)\s*$/i.test(bruto.toLowerCase())) {
    return resultadoBase({
      intencao: "cobranca_ou_oi_contextual",
      tipo: "cobranca_ou_oi_contextual",
      aguardandoConsultor: temPendenciaAberta,
      finalidadeEsperada: finalidade,
      ultimaPerguntaAgente: perguntaAlvo || null,
    });
  }

  // Recusa curta vinculada à última pergunta
  if (RECUSA_CURTA.test(s) && (finalidade || perguntaAlvo)) {
    return resultadoBase({
      intencao: "recusa_contextual",
      tipo: "recusa_contextual",
      finalidadeEsperada: finalidade,
      ultimaPerguntaAgente: perguntaAlvo || null,
      estadoSugerido: "SEM_INTERESSE",
      acaoPermitida: "respeitar_recusa",
    });
  }

  // Pedido/autorização explícita e inequívoca de simulação (NUNCA quando negada!)
  if (
    !temPendenciaAberta &&
    !/\b(?:nao|nem|nunca|sem)\s+(?:autorizo|pode|quero|solicitar|pedir|puxar|fazer)\b/.test(s) &&
    /\b(?:pode\s+(?:solicitar|pedir|puxar|fazer|mandar|enviar)\s+(?:a\s+|uma\s+|minha\s+)?simulac\w*|autorizo\s+(?:a\s+|uma\s+|minha\s+)?simulac\w*|quero\s+(?:solicitar|pedir|fazer)\s+(?:a\s+|uma\s+)?simulac\w*)\b/.test(s)
  ) {
    return resultadoBase({
      intencao: "autorizacao_simulacao",
      tipo: "autorizacao_simulacao",
      finalidadeEsperada: finalidade || FINALIDADES_PERGUNTA.AUTORIZAR_SIMULACAO,
      finalidadeAtendida: FINALIDADES_PERGUNTA.AUTORIZAR_SIMULACAO,
      autorizouSimulacao: true,
      estadoSugerido: "SIMULACAO_AUTORIZADA",
      acaoPermitida: "coletar_ou_solicitar_simulacao",
    });
  }

  // Respostas afirmativas curtas ("Sim", "Pode", "Pode olhar", "Claro", "Quero")
  // Cada finalidade gera UMA ÚNICA ação estrita — nunca autoriza duas ações!
  if (ACEITE_SIMPLES.test(bruto) || CONFIRMA_IDENTIDADE_RX.test(bruto)) {
    // Pendência humana aberta impede autorização automática silenciosa
    if (temPendenciaAberta) {
      return resultadoBase({
        intencao: "aguardando_retorno_ryan",
        finalidadeEsperada: finalidade,
        estadoSugerido: "ATENDIMENTO_HUMANO",
        acaoPermitida: "aguardar_ryan",
      });
    }

    if (finalidade === FINALIDADES_PERGUNTA.AUTORIZAR_SIMULACAO) {
      return resultadoBase({
        intencao: "autorizacao_simulacao",
        tipo: "autorizacao_simulacao",
        finalidadeEsperada: finalidade,
        finalidadeAtendida: FINALIDADES_PERGUNTA.AUTORIZAR_SIMULACAO,
        autorizouSimulacao: true,
        estadoSugerido: "SIMULACAO_AUTORIZADA",
        acaoPermitida: "coletar_ou_solicitar_simulacao",
      });
    }

    if (finalidade === FINALIDADES_PERGUNTA.PERMITIR_EXPLICACAO) {
      // Se respondeu "Pode olhar" quando a pergunta era só explicar, confirma finalidade antes de simular!
      if (PODE_OLHAR_OU_AVANCAR.test(s)) {
        return resultadoBase({
          intencao: "confirmar_finalidade_antes_de_simular",
          tipo: "confirmar_finalidade_antes_de_simular",
          finalidadeEsperada: finalidade,
          finalidadeAtendida: FINALIDADES_PERGUNTA.PERMITIR_EXPLICACAO,
          autorizouExplicacao: true,
          autorizouSimulacao: false,
          precisaConfirmarFinalidade: true,
          estadoSugerido: "AGUARDANDO_AUTORIZACAO",
          acaoPermitida: "confirmar_se_autoriza_simulacao",
        });
      }
      return resultadoBase({
        intencao: "explicacao_permitida",
        tipo: "explicacao_permitida",
        finalidadeEsperada: finalidade,
        finalidadeAtendida: FINALIDADES_PERGUNTA.PERMITIR_EXPLICACAO,
        autorizouExplicacao: true,
        autorizouSimulacao: false,
        estadoSugerido: "APRESENTACAO_REALIZADA",
        acaoPermitida: "explicar_como_funciona",
      });
    }

    if (finalidade === FINALIDADES_PERGUNTA.CONFIRMAR_IDENTIDADE) {
      return resultadoBase({
        intencao: "identidade_confirmada",
        tipo: "identidade_confirmada",
        finalidadeEsperada: finalidade,
        finalidadeAtendida: FINALIDADES_PERGUNTA.CONFIRMAR_IDENTIDADE,
        identidadeConfirmada: true,
        autorizouSimulacao: false,
        estadoSugerido: "IDENTIDADE_CONFIRMADA",
        acaoPermitida: "apresentar_atendimento_e_motivo",
      });
    }

    if (finalidade === FINALIDADES_PERGUNTA.CONFIRMAR_ALTERNATIVA) {
      return resultadoBase({
        intencao: "alternativa_confirmada",
        tipo: "alternativa_confirmada",
        finalidadeEsperada: finalidade,
        finalidadeAtendida: FINALIDADES_PERGUNTA.CONFIRMAR_ALTERNATIVA,
        estadoSugerido: "INTERESSADO",
        acaoPermitida: "confirmar_alternativa_escolhida",
      });
    }

    if (finalidade === FINALIDADES_PERGUNTA.CONFIRMAR_USO_MARGEM) {
      return resultadoBase({
        intencao: "uso_margem_confirmado",
        tipo: "uso_margem_confirmado",
        finalidadeEsperada: finalidade,
        finalidadeAtendida: FINALIDADES_PERGUNTA.CONFIRMAR_USO_MARGEM,
        autorizouUsoMargem: true,
        estadoSugerido: "SIMULACAO_AUTORIZADA",
        acaoPermitida: "registrar_autorizacao_uso_margem",
      });
    }

    if (finalidade === FINALIDADES_PERGUNTA.AUTORIZAR_LISTA_DOCUMENTAL) {
      return resultadoBase({
        intencao: "lista_documental_autorizada",
        tipo: "lista_documental_autorizada",
        finalidadeEsperada: finalidade,
        finalidadeAtendida: FINALIDADES_PERGUNTA.AUTORIZAR_LISTA_DOCUMENTAL,
        autorizouListaDocumental: true,
        estadoSugerido: "AGUARDANDO_DOCUMENTOS",
        acaoPermitida: "enviar_lista_documentos",
      });
    }

    if (finalidade === FINALIDADES_PERGUNTA.CONFIRMAR_ENTENDIMENTO) {
      return resultadoBase({
        intencao: "entendimento_confirmado",
        tipo: "entendimento_confirmado",
        finalidadeEsperada: finalidade,
        finalidadeAtendida: FINALIDADES_PERGUNTA.CONFIRMAR_ENTENDIMENTO,
        acaoPermitida: "seguir_conversa_natural",
      });
    }

    if (finalidade === FINALIDADES_PERGUNTA.SOLICITAR_DOCUMENTO) {
      return resultadoBase({
        intencao: "confirmacao_envio_documento",
        tipo: "confirmacao_envio_documento",
        finalidadeEsperada: finalidade,
        finalidadeAtendida: FINALIDADES_PERGUNTA.SOLICITAR_DOCUMENTO,
        estadoSugerido: "AGUARDANDO_DOCUMENTOS",
        acaoPermitida: "aguardar_arquivo_documento",
      });
    }

    if (finalidade === FINALIDADES_PERGUNTA.CONFIRMAR_CONDICOES) {
      return resultadoBase({
        intencao: "condicoes_confirmadas",
        tipo: "condicoes_confirmadas",
        finalidadeEsperada: finalidade,
        finalidadeAtendida: FINALIDADES_PERGUNTA.CONFIRMAR_CONDICOES,
        confirmouCondicoes: true,
        estadoSugerido: "PRONTO_PARA_CONFERENCIA",
        acaoPermitida: "encaminhar_conferencia_ryan",
      });
    }

    // Sem pergunta clara anterior: NÃO assume identidade nem simulação automaticamente!
    return resultadoBase({
      intencao: "confirmacao_sem_pergunta_clara",
      tipo: "confirmacao_sem_pergunta_clara",
      precisaConfirmarFinalidade: true,
      autorizouSimulacao: false,
      identidadeConfirmada: false,
      acaoPermitida: "esclarecer_o_que_cliente_autoriza",
    });
  }

  if (SAUDACAO_CURTA.test(s)) {
    return resultadoBase({
      intencao: "saudacao_curta",
      finalidadeEsperada: finalidade,
      estadoSugerido: "RESPONDEU",
      acaoPermitida: "cumprimentar_e_perguntar_como_ajudar",
    });
  }

  // Número isolado contextual
  if (/^\s*(?:r\$\s*)?\d[\d.]*(?:,\d{1,2})?\s*%?\s*$/i.test(bruto)) {
    const classificado = classificarNumeroIsoladoContextual(bruto, {
      perguntaAnterior: perguntaAlvo,
      memoria,
    });
    if (classificado) {
      if (classificado.ambiguo && classificado.precisaEsclarecer) {
        return resultadoBase({
          intencao: "esclarecimento_numero_ambiguo",
          tipo: "esclarecimento_numero_ambiguo",
          numero: classificado.valor,
          perguntaEsclarecimento: classificado.perguntaEsclarecimento,
          ultimaPerguntaAgente: perguntaAlvo || null,
          classificado,
        });
      }
      return resultadoBase({
        intencao: "numero_declarado_contextual",
        tipo: "numero_declarado_contextual",
        tipoDado: classificado.tipo,
        valor: classificado.valor,
        formatado: classificado.formatado,
        rotulo: classificado.rotuloDeclarado,
        declaradoPeloCliente: true,
        verificado: false,
        periodicidadePendente: Boolean(classificado.periodicidadePendente),
        ultimaPerguntaAgente: perguntaAlvo || null,
        classificado,
      });
    }
  }

  return resultadoBase({
    intencao: "resposta_livre",
    finalidadeEsperada: finalidade,
    fatos: extrairPorRegra(bruto),
  });
}
