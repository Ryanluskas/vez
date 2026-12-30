/*
  ============================================================================
  MOTOR DE FECHAMENTO ADAPTATIVO (MISSÃO 04.2)

  Diferencia estritamente:
    nenhum -> curiosidade -> interesse -> autorizacao -> escolha_proposta
    -> aceite_informado

  REGRA INVIOLÁVEL:
    Interesse NUNCA é considerado contratação concluída (`vendaConcluida: false`).
  ============================================================================
*/

import { calcularReducaoCapitalCred } from "../comercial/calculadora.js";
import { montarTextoCorrentistaSantander } from "../dossie/montador_texto.js";
import { normalizarTextoSemantico } from "./especialista_objecoes.js";

export const DOCUMENTOS_BASICOS_ENTREVISTA_RYAN = Object.freeze([
  "documento_identidade",
  "comprovante_residencia",
  "contracheque",
  "dados_bancarios_santander",
]);

export const ESTAGIOS_SINAL_COMPRA = Object.freeze({
  NENHUM: "nenhum",
  CURIOSIDADE: "curiosidade",
  INTERESSE: "interesse",
  AUTORIZACAO: "autorizacao",
  ESCOLHA_PROPOSTA: "escolha_proposta",
  ACEITE_INFORMADO: "aceite_informado",
});

/**
 * Identifica sinais contextuais de fechamento sem nunca confundir curiosidade
 * ou interesse com venda concluída.
 */
export function detectarSinalFechamento({
  texto = "",
  memoria = {},
  ultimaPergunta = "",
  propostaApresentada = false,
} = {}) {
  const s = normalizarTextoSemantico(texto);
  const ult = normalizarTextoSemantico(ultimaPergunta);
  const temProposta = Boolean(
    propostaApresentada ||
      memoria?.simulacao?.status === "validada" ||
      memoria?.simulacao?.valor ||
      memoria?.simulacao?.alternativas?.length
  );

  const negado = /\b(?:nao\s+(?:quero|autorizo|vou|tenho\s+interesse|pode|aceito)|deixa\s+quieto|sem\s+interesse)\b/.test(s);
  if (!s || negado) {
    return {
      estagio: ESTAGIOS_SINAL_COMPRA.NENHUM,
      confianca: 0.9,
      vendaConcluida: false,
      escopoAutorizacao: null,
      evidencias: negado ? ["negacao_explicita"] : [],
    };
  }

  // Aceite informado: somente quando já houve proposta apresentada + confirmação clara de condições
  if (
    temProposta &&
    /\b(?:confirmo\s+(?:as\s+|essas\s+)?condicoes|li\s+e\s+(?:concordo|aceito)|de\s+acordo\s+com\s+(?:os\s+valores|a\s+ps|as\s+condicoes)|aceito\s+essa\s+proposta\s+com\s+os\s+custos)\b/.test(s)
  ) {
    return {
      estagio: ESTAGIOS_SINAL_COMPRA.ACEITE_INFORMADO,
      confianca: 0.93,
      vendaConcluida: false, // ainda requer formalização oficial no banco + conferência do Ryan!
      escopoAutorizacao: "formalizacao_pendente_conferencia",
      evidencias: ["confirmacao_explicita_pos_proposta"],
    };
  }

  // Escolha de proposta específica
  if (
    /\b(?:quero\s+essa\s+opcao|essa\s+opcao\s+ai|fecho\s+na\s+de\s+\d+|prefiro\s+a\s+(?:primeira|segunda|opcao\s+\d)|escolho\s+(?:essa|a\s+opcao))\b/.test(s)
  ) {
    return {
      estagio: ESTAGIOS_SINAL_COMPRA.ESCOLHA_PROPOSTA,
      confianca: 0.9,
      vendaConcluida: false,
      escopoAutorizacao: "escolha_alternativa",
      evidencias: ["escolha_de_alternativa"],
    };
  }

  // Autorização específica e separada para uso de MARGEM ADICIONAL
  if (/\b(?:autorizo|pode)\s+(?:usar|utilizar|consultar)\s+(?:a\s+|minha\s+)?margem\b/.test(s)) {
    return {
      estagio: ESTAGIOS_SINAL_COMPRA.AUTORIZACAO,
      confianca: 0.95,
      vendaConcluida: false,
      escopoAutorizacao: "uso_margem",
      evidencias: ["autorizacao_explicita_uso_margem"],
    };
  }

  // Autorização clara de simulação (inclui expressões naturais da Etapa 03 da entrevista com Ryan)
  if (
    /\b(?:pode\s+(?:solicitar|pedir|puxar|fazer|mandar|enviar)\s+(?:a\s+|uma\s+|minha\s+)?simulacao|autorizo\s+(?:a\s+|uma\s+)?simulacao|simula\s+ai(?:\s+pra\s+mim)?|quero\s+ver\s+os\s+valores|quanto\s+libera\??)\b/.test(s)
  ) {
    return {
      estagio: ESTAGIOS_SINAL_COMPRA.AUTORIZACAO,
      confianca: 0.94,
      vendaConcluida: false,
      escopoAutorizacao: "simulacao",
      evidencias: ["autorizacao_natural_simulacao"],
    };
  }

  if (/\b(?:pode\s+olhar|pode\s+fazer|pode\s+seguir|vamos\s+fazer|manda\s+ver)\b/.test(s)) {
    const perguntaExplicacao = /explic/.test(ult);
    const perguntaIdentidade = /e\s+voce\s+mesm|falando\s+com/.test(ult);
    if (perguntaIdentidade) {
      return {
        estagio: ESTAGIOS_SINAL_COMPRA.NENHUM,
        confianca: 0.9,
        vendaConcluida: false,
        escopoAutorizacao: null,
        evidencias: ["nao_confundir_identidade_com_simulacao"],
      };
    }
    if (perguntaExplicacao) {
      return {
        estagio: ESTAGIOS_SINAL_COMPRA.CURIOSIDADE,
        confianca: 0.82,
        vendaConcluida: false,
        escopoAutorizacao: null,
        evidencias: ["pode_fazer_pos_pergunta_explicacao"],
      };
    }
    if (/simulac|oportunidade|valores|sem\s+compromisso/.test(ult)) {
      return {
        estagio: ESTAGIOS_SINAL_COMPRA.AUTORIZACAO,
        confianca: 0.9,
        vendaConcluida: false,
        escopoAutorizacao: "simulacao",
        evidencias: ["pode_olhar_ou_fazer_pos_oferta_simulacao"],
      };
    }
    return {
      estagio: ESTAGIOS_SINAL_COMPRA.INTERESSE,
      confianca: 0.72,
      vendaConcluida: false,
      escopoAutorizacao: null,
      evidencias: ["pode_fazer_sem_escopo_explicito"],
    };
  }

  // Pergunta pura sobre documentos ou tempo ANTES de proposta apresentada é CURIOSIDADE
  // (deve responder ambas as perguntas, não pular direto para pedir autorização!)
  const ehPerguntaDocumentos = /\b(?:quais\s+documentos?|que\s+documentos?|documentos?\s+(?:precisa|necessarios?))\b/.test(s);
  const ehPerguntaTempo = /\b(?:quanto\s+tempo\s+demora|demora\s+muito|em\s+quantos\s+dias)\b/.test(s);
  if ((ehPerguntaDocumentos || ehPerguntaTempo) && !temProposta) {
    return {
      estagio: ESTAGIOS_SINAL_COMPRA.CURIOSIDADE,
      confianca: 0.9,
      vendaConcluida: false,
      escopoAutorizacao: null,
      evidencias: [
        ...(ehPerguntaTempo ? ["pergunta_tempo"] : []),
        ...(ehPerguntaDocumentos ? ["pergunta_documentos"] : []),
      ],
    };
  }

  // Sinais fortes de interesse em avançar
  if (
    /\b(?:esse\s+valor\s+me\s+interessa|me\s+interessou|quais\s+documentos?\s+(?:mando|envio)|como\s+faco\s+para\s+receber|como\s+funciona\s+agora|qual\s+(?:o\s+)?proximo\s+passo|onde\s+mando\s+(?:os\s+)?documentos?|quero\s+avancar)\b/.test(s)
  ) {
    return {
      estagio: ESTAGIOS_SINAL_COMPRA.INTERESSE,
      confianca: 0.87,
      vendaConcluida: false,
      escopoAutorizacao: null,
      evidencias: ["sinal_interesse_operacional"],
    };
  }

  // Curiosidade sobre prazo/processo (não é autorização nem aceite!)
  if (
    /\b(?:quanto\s+tempo\s+demora|demora\s+muito|em\s+quantos\s+dias|como\s+funciona|queria\s+saber\s+melhor|me\s+explica)\b/.test(s)
  ) {
    return {
      estagio: ESTAGIOS_SINAL_COMPRA.CURIOSIDADE,
      confianca: 0.82,
      vendaConcluida: false,
      escopoAutorizacao: null,
      evidencias: ["pergunta_curiosidade_processo"],
    };
  }

  return {
    estagio: ESTAGIOS_SINAL_COMPRA.NENHUM,
    confianca: 0.6,
    vendaConcluida: false,
    escopoAutorizacao: null,
    evidencias: [],
  };
}

/**
 * Monta o checklist completo de fechamento transparente (40% PS / 60% líquido)
 * preservando aprovação humana obrigatória antes do CoreSys/CRM.
 */
export function prepararPlanoFechamento({
  proposta = null,
  memoria = {},
  documentosRecebidos = [],
  documentosObrigatorios = ["documento_identidade", "contracheque_ou_extrato", "comprovante_residencia"],
  nomeCliente = "",
} = {}) {
  const brutoNum = Number(proposta?.reducaoTotal ?? proposta?.valorBruto ?? 0);
  const calculo = brutoNum > 0 ? calcularReducaoCapitalCred(brutoNum) : null;

  const recebidosSet = new Set(documentosRecebidos);
  const docsPendentes = documentosObrigatorios.filter((d) => !recebidosSet.has(d));
  const docsCompletos = docsPendentes.length === 0;

  const passos = [
    { etapa: "confirmar_proposta_escolhida", concluido: Boolean(proposta?.prazo || proposta?.id) },
    { etapa: "apresentar_condicoes_relevantes", concluido: Boolean(proposta?.parcela && proposta?.prazo) },
    { etapa: "esclarecer_custos_ps_40_liquido_60", concluido: Boolean(calculo?.valido) },
    { etapa: "confirmar_entendimento_cliente", concluido: Boolean(memoria?.memoria_comercial?.condicoes_confirmadas) },
    { etapa: "organizar_documentacao", concluido: docsCompletos },
    { etapa: "preparar_texto_correntista", concluido: Boolean(calculo?.valido && docsCompletos) },
    { etapa: "preparar_dossie_crm", concluido: Boolean(calculo?.valido && docsCompletos) },
    { etapa: "notificar_ryan_aprovacao_humana", concluido: false },
  ];

  const rascunhoTextoCorrentista =
    calculo?.valido && proposta?.banco
      ? `Cliente: ${nomeCliente || "[CONFERIR NOME]"} | Banco: ${proposta.banco} | Prazo: ${proposta.prazo || "[CONFERIR]"} | Bruto: ${calculo.totalFormatado || calculo.valorTotalFormatado} | Líquido (60%): ${calculo.clienteFormatado || calculo.valorClienteFormatado} | PS (40%): ${calculo.empresaFormatado || calculo.valorEmpresaFormatado} | Status: pendente conferência humana do Ryan.`
      : null;

  return {
    vendaConcluida: false,
    exigeAprovacaoHumanaRyan: true,
    notificarRyanPainel: true,
    calculo40_60: calculo?.valido ? calculo : null,
    documentosRecebidos: [...recebidosSet],
    documentosPendentes: docsPendentes,
    documentacaoCompleta: docsCompletos,
    passos,
    rascunhoTextoCorrentista,
    dossieCrm: {
      prontoParaRevisaoManual: Boolean(calculo?.valido && docsCompletos),
      destinoManual: "CoreSys (envio manual pelo Ryan)",
      dadosValidados: Boolean(calculo?.valido),
      docsPendentes,
    },
  };
}

/**
 * Etapas 07–10: confere os 4 documentos básicos, separa valores originais da
 * Allana dos recalculados pelo VEZ, detecta divergências, gera texto de
 * pagamento via `montarTextoCorrentistaSantander()` e prepara o estado
 * `PRONTO_PARA_CORESYS` (transferência 100% manual pelo Ryan).
 */
export function prepararEstadoProntoParaCoreSys({
  codigoOperacao = "VEZ-2026-000000",
  dados = {},
  contratos = [],
  propostaEscolhida = null,
  valoresOriginaisAllana = null,
  documentosRecebidos = [],
  duvidasPendentes = [],
  resumoComercial = "",
  memoria = {},
} = {}) {
  const recebidosNormalizados = new Set(
    (Array.isArray(documentosRecebidos) ? documentosRecebidos : []).map((d) =>
      d === "contracheque_ou_extrato" ? "contracheque" : d
    )
  );
  if (dados?.bancario?.agencia && dados?.bancario?.conta) {
    recebidosNormalizados.add("dados_bancarios_santander");
  }

  const docsPendentes = DOCUMENTOS_BASICOS_ENTREVISTA_RYAN.filter((d) => !recebidosNormalizados.has(d));
  const brutoRecalculadoNum = Number(propostaEscolhida?.reducaoTotal ?? propostaEscolhida?.valorBruto ?? 0);
  const calculo = brutoRecalculadoNum > 0 ? calcularReducaoCapitalCred(brutoRecalculadoNum) : null;

  const divergencias = [];
  if (!dados?.nome) divergencias.push("campo_obrigatorio_ausente:nome");
  if (!dados?.cpf) divergencias.push("campo_obrigatorio_ausente:cpf");
  if (!dados?.bancario?.agencia || !dados?.bancario?.conta) {
    divergencias.push("campo_obrigatorio_ausente:agencia_ou_conta_santander");
  }
  if (!propostaEscolhida?.prazo || !propostaEscolhida?.parcela) {
    divergencias.push("campo_obrigatorio_ausente:prazo_ou_parcela_proposta");
  }
  if (
    valoresOriginaisAllana?.valorBruto != null &&
    calculo?.valido &&
    Math.abs(Number(valoresOriginaisAllana.valorBruto) - Number(calculo.valorTotal)) > 0.05
  ) {
    divergencias.push(
      `divergencia_valor_bruto:allana=${valoresOriginaisAllana.valorBruto},vez=${calculo.valorTotal}`
    );
  }

  const completoSemDivergencia = docsPendentes.length === 0 && divergencias.length === 0 && Boolean(calculo?.valido);
  const textoPagamento = calculo?.valido
    ? montarTextoCorrentistaSantander({
        codigoOperacao,
        dados: {
          ...dados,
          banco: dados?.banco || "Santander",
          cidade: dados?.cidade || dados?.endereco?.cidade || memoria?.cidade || "",
          telefone: dados?.telefone || memoria?.telefone || "",
          matricula: dados?.matricula || memoria?.matricula || "",
        },
        contratos,
        valorReducao: brutoRecalculadoNum,
        parcelaAtual: Number(String(propostaEscolhida?.parcela || 0).replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".")) || 0,
        margemDisponivelCentavos: Number.isSafeInteger(dados?.margemDisponivelCentavos) ? dados.margemDisponivelCentavos : 0,
        margemUtilizadaCentavos: 0, // zerada por padrão até autorização específica!
        divergencias,
      })
    : null;

  return {
    estado: completoSemDivergencia ? "PRONTO_PARA_CORESYS" : "DOCUMENTACAO_INCOMPLETA",
    codigoOperacao,
    transferenciaAutomaticaCoreSys: false,
    pausarAutomacaoAposTransferencia: true,
    reativacaoManualRyanPermitida: true,
    responsavelFechamento: "gerente",
    exigeRevisaoHumanaRyan: true,
    vendaConcluida: false,
    documentosBasicos: [...DOCUMENTOS_BASICOS_ENTREVISTA_RYAN],
    documentosRecebidos: [...recebidosNormalizados],
    documentosPendentes: docsPendentes,
    divergencias,
    duvidasPendentes: [...(Array.isArray(duvidasPendentes) ? duvidasPendentes : [])],
    propostaEscolhida: propostaEscolhida ? structuredClone(propostaEscolhida) : null,
    valoresOriginaisAllana: valoresOriginaisAllana ? structuredClone(valoresOriginaisAllana) : null,
    valoresRecalculadosVez: calculo?.valido
      ? {
          valorBruto: calculo.valorTotal,
          valorLiquidoCliente60: calculo.cliente ?? calculo.valorCliente,
          repasseEmpresa40: calculo.empresa ?? calculo.valorEmpresa,
          regra: calculo.regra,
        }
      : null,
    textoPagamento,
    resumoComercial:
      resumoComercial ||
      `Operação ${codigoOperacao} | Proposta: ${propostaEscolhida?.prazo || "pendente"} | Docs pendentes: ${docsPendentes.length} | Divergências: ${divergencias.length} | Pronto para conferência manual do Ryan.`,
  };
}
