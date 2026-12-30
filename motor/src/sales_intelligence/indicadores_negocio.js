/*
  ============================================================================
  INDICADORES REAIS DE NEGÓCIO (MISSÃO 04.2)

  Separa rigorosamente resultados REAIS de operação de métricas sintéticas de
  laboratório. Rejeita explicitamente qualquer registro marcado como
  `laboratorio_sintetico`.
  ============================================================================
*/

function taxa(num, den) {
  if (!den || den <= 0) return 0;
  return Math.round((num / den) * 1000) / 10;
}

export function calcularIndicadoresReaisNegocio(
  registros = [],
  { metaVendas = 10, referenciaPeriodo = "2027-01" } = {}
) {
  const lista = Array.isArray(registros) ? registros : [];

  for (const r of lista) {
    if (
      r?.origem === "laboratorio_sintetico" ||
      r?.sintetico === true ||
      r?.ehLaboratorio === true
    ) {
      throw new Error(
        "Proibido misturar dados de laboratório sintético com indicadores reais de negócio."
      );
    }
  }

  let conversasIniciadas = 0;
  let clientesResponderam = 0;
  let conversasQualificadas = 0;
  let simulacoesAutorizadas = 0;
  let simulacoesRecebidas = 0;
  let propostasApresentadas = 0;
  let objecoesIdentificadas = 0;
  let followUpsPendentes = 0;
  let documentacoesIniciadas = 0;
  let documentacoesCompletas = 0;
  let documentacoesIncompletas = 0;
  let prontosParaCoreSys = 0;
  let vendasConfirmadas = 0;
  let desistencias = 0;
  let errosAtribuidosVez = 0;
  let sugestoesAprendizadoPendentes = 0;
  let psRealizada = 0;
  const motivosPerda = {};
  const qualidadeAtendimento = {
    excelente: 0,
    adequado: 0,
    melhoravel: 0,
    incorreto: 0,
    sem_avaliacao: 0,
  };

  for (const r of lista) {
    if (r.iniciada !== false) conversasIniciadas++;
    if (r.respondeu) clientesResponderam++;
    if (r.qualificada) conversasQualificadas++;
    if (r.simulacaoAutorizada) simulacoesAutorizadas++;
    if (r.simulacaoRecebida) simulacoesRecebidas++;
    if (r.propostaApresentada) propostasApresentadas++;
    if (r.objecoesCount) objecoesIdentificadas += Number(r.objecoesCount) || 0;
    else if (r.objecao) objecoesIdentificadas++;
    if (r.followUpPendente) followUpsPendentes++;
    if (r.documentacaoIniciada) documentacoesIniciadas++;
    if (r.documentacaoCompleta) documentacoesCompletas++;
    if (r.documentacaoIniciada && !r.documentacaoCompleta) documentacoesIncompletas++;
    if (r.estado === "PRONTO_PARA_CORESYS" || r.prontoParaCoreSys) prontosParaCoreSys++;
    if (r.vendaConfirmada === true && r.status === "finalizado") {
      vendasConfirmadas++;
      psRealizada += Number(r.psConfirmada || 0);
    }
    if (r.desistiu || r.status === "perdida") {
      desistencias++;
      const motivo = String(r.motivoPerda || "nao_informado");
      motivosPerda[motivo] = (motivosPerda[motivo] || 0) + 1;
    }
    if (r.responsabilidade === "vez" || r.resultado === "erro_atendimento_vez") {
      errosAtribuidosVez++;
    }
    if (r.qualidade && r.qualidade in qualidadeAtendimento) {
      qualidadeAtendimento[r.qualidade]++;
    }
    if (r.sugestaoPendente) sugestoesAprendizadoPendentes++;
  }

  return {
    fonte: "dados_reais_operacao",
    misturaLaboratorio: false,
    referenciaPeriodo,
    metaVendasJaneiro2027: metaVendas,
    progressoMetaPct: Math.min(100, taxa(vendasConfirmadas, metaVendas)),
    conversasIniciadas,
    clientesResponderam,
    conversasQualificadas,
    simulacoesAutorizadas,
    simulacoesRecebidas,
    propostasApresentadas,
    objecoesIdentificadas,
    followUpsPendentes,
    documentacoesIniciadas,
    documentacoesCompletas,
    documentacoesIncompletas,
    prontosParaCoreSys,
    vendasConfirmadas,
    desistencias,
    motivosPerda,
    errosAtribuidosVez,
    qualidadeAtendimento,
    sugestoesAprendizadoPendentes,
    psRealizada: Math.round(psRealizada * 100) / 100,
    conversaoPorEtapa: {
      respostaParaQualificacaoPct: taxa(conversasQualificadas, clientesResponderam),
      qualificacaoParaSimulacaoAutorizadaPct: taxa(simulacoesAutorizadas, conversasQualificadas),
      simulacaoAutorizadaParaRecebidaPct: taxa(simulacoesRecebidas, simulacoesAutorizadas),
      simulacaoRecebidaParaPropostaPct: taxa(propostasApresentadas, simulacoesRecebidas),
      propostaParaDocIniciadaPct: taxa(documentacoesIniciadas, propostasApresentadas),
      docIniciadaParaCompletaPct: taxa(documentacoesCompletas, documentacoesIniciadas),
      docCompletaParaVendaPct: taxa(vendasConfirmadas, documentacoesCompletas),
      respostaParaVendaPct: taxa(vendasConfirmadas, clientesResponderam),
    },
  };
}
