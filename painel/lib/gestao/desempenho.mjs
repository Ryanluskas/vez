/*
  ============================================================================
  INTELIGÊNCIA SOBRE LISTAS, CIDADES E CAMPANHAS (18 MÉTRICAS)

  Inclui guarda estatística obrigatória:
  - Nunca declara uma lista/cidade "superior" com amostra < 20 abordagens.
  - Sempre diferencia correlação de causalidade.
  ============================================================================
*/

const MIN_AMOSTRA_CONFIANCA = 20;

function pct(parte, todo) {
  if (!todo || todo <= 0) return 0;
  return Number(((parte / todo) * 100).toFixed(1));
}

function media(valores) {
  if (!valores.length) return 0;
  return Number((valores.reduce((a, b) => a + b, 0) / valores.length).toFixed(2));
}

/**
 * Agrega desempenho por dimensão (cidade, estado, convenio, lista, campanha, numero, abordagem).
 */
export function agregarDesempenho(registros = [], dimensao = "cidade", { comissaoPct = 37 } = {}) {
  const grupos = new Map();

  for (const r of registros) {
    const chave = String(r[dimensao] || "Não informado");
    if (!grupos.has(chave)) {
      grupos.set(chave, {
        dimensao,
        chave,
        contatos: 0,
        abordagensConfirmadas: 0,
        respostas: 0,
        interesse: 0,
        simulacoesSolicitadas: 0,
        simulacoesPositivas: 0,
        simulacoesNegativas: 0,
        propostasApresentadas: 0,
        documentacoesRecebidas: 0,
        clientesEncaminhados: 0,
        vendasConfirmadas: 0,
        psPotencial: 0,
        psConfirmada: 0,
        comissaoConfirmada: 0,
        temposFechamentoDias: [],
      });
    }
    const g = grupos.get(chave);
    g.contatos += Number(r.contatos ?? 1);
    if (r.abordagemConfirmada) g.abordagensConfirmadas += 1;
    if (r.respondeu) g.respostas += 1;
    if (r.interessado) g.interesse += 1;
    if (r.simulacaoSolicitada) g.simulacoesSolicitadas += 1;
    if (r.simulacaoPositiva) g.simulacoesPositivas += 1;
    if (r.simulacaoNegativa) g.simulacoesNegativas += 1;
    if (r.propostaApresentada) g.propostasApresentadas += 1;
    if (r.documentacaoRecebida) g.documentacoesRecebidas += 1;
    if (r.encaminhadoCrm) g.clientesEncaminhados += 1;
    if (r.vendaConfirmada) {
      g.vendasConfirmadas += 1;
      const psVal = Number(r.psConfirmada) || 0;
      g.psConfirmada += psVal;
      g.comissaoConfirmada +=
        r.comissaoConfirmada !== undefined
          ? Number(r.comissaoConfirmada) || 0
          : (psVal * comissaoPct) / 100;
      if (Number.isFinite(Number(r.tempoFechamentoDias))) {
        g.temposFechamentoDias.push(Number(r.tempoFechamentoDias));
      }
    }
    g.psPotencial += Number(r.psPotencial) || 0;
  }

  return [...grupos.values()]
    .map((g) => {
      const amostraSuficiente = g.abordagensConfirmadas >= MIN_AMOSTRA_CONFIANCA;
      return {
        dimensao: g.dimensao,
        chave: g.chave,
        contatos: g.contatos,
        abordagensConfirmadas: g.abordagensConfirmadas,
        respostas: g.respostas,
        taxaRespostaPct: pct(g.respostas, g.abordagensConfirmadas),
        interesse: g.interesse,
        simulacoesSolicitadas: g.simulacoesSolicitadas,
        simulacoesPositivas: g.simulacoesPositivas,
        simulacoesNegativas: g.simulacoesNegativas,
        propostasApresentadas: g.propostasApresentadas,
        documentacoesRecebidas: g.documentacoesRecebidas,
        clientesEncaminhados: g.clientesEncaminhados,
        vendasConfirmadas: g.vendasConfirmadas,
        taxaConversaoPct: pct(g.vendasConfirmadas, g.abordagensConfirmadas),
        psPotencial: Number(g.psPotencial.toFixed(2)),
        psConfirmada: Number(g.psConfirmada.toFixed(2)),
        psMediaPorVenda: g.vendasConfirmadas > 0 ? Number((g.psConfirmada / g.vendasConfirmadas).toFixed(2)) : 0,
        comissaoConfirmada: Number(g.comissaoConfirmada.toFixed(2)),
        tempoMedioFechamentoDias: media(g.temposFechamentoDias),
        amostraSuficiente,
        avisoEstatistico: amostraSuficiente
          ? "Amostra adequada para comparação observacional (correlação ≠ causalidade)."
          : `Amostra insuficiente (n=${g.abordagensConfirmadas} < ${MIN_AMOSTRA_CONFIANCA}). Não declare superioridade ainda.`,
      };
    })
    .sort((a, b) => b.psConfirmada - a.psConfirmada || b.taxaRespostaPct - a.taxaRespostaPct);
}
