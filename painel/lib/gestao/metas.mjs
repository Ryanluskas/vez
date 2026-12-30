/*
  ============================================================================
  SIMULADOR DE METAS COMERCIAIS (Pessoal — Ryan / CapitalCred)

  Padrão editável:
    - Meta mensal PS bruta: R$ 50.000,00
    - Comissão de referência (separada da PS): 37%
    - Divisão da operação: 60% cliente / 40% PS

  Regra estrita: documentos recebidos NUNCA contam como venda confirmada.
  ============================================================================
*/

export const CONFIG_METAS_PADRAO = Object.freeze({
  metaPsMensal: 50_000,
  comissaoReferenciaPct: 37,
  divisaoClientePct: 60,
  divisaoPsPct: 40,
});

export function contarDiasUteisRestantes(agora = new Date()) {
  const data = agora instanceof Date ? agora : new Date(agora);
  const ano = data.getFullYear();
  const mes = data.getMonth();
  const hoje = data.getDate();
  const ultimoDia = new Date(ano, mes + 1, 0).getDate();

  let restantes = 0;
  let decorridos = 0;
  for (let d = 1; d <= ultimoDia; d++) {
    const sem = new Date(ano, mes, d).getDay();
    if (sem === 0 || sem === 6) continue;
    if (d < hoje) decorridos++;
    else restantes++;
  }
  return { decorridos, restantes: Math.max(1, restantes), total: Math.max(1, decorridos + restantes) };
}

export function calcularPainelMetas({
  config = CONFIG_METAS_PADRAO,
  vendasConfirmadas = [],
  propostasPotenciais = [],
  simulacoesRealizadas = 0,
  agora = new Date(),
} = {}) {
  const metaPs = Math.max(1, Number(config.metaPsMensal) || 50_000);
  const comissaoPct = Math.max(0, Math.min(100, Number(config.comissaoReferenciaPct) ?? 37));
  const { decorridos, restantes, total } = contarDiasUteisRestantes(agora);

  // Apenas vendas efetivamente confirmadas entram no resultado!
  const psConfirmada = vendasConfirmadas.reduce((acc, v) => acc + (Number(v.psBruta) || 0), 0);
  const psPotencial = propostasPotenciais.reduce((acc, p) => acc + (Number(p.psEstimada) || 0), 0);
  const percentualAtingido = Number(((psConfirmada / metaPs) * 100).toFixed(1));
  const valorRestante = Math.max(0, Number((metaPs - psConfirmada).toFixed(2)));
  const metaDiariaAtualizada = Number((valorRestante / restantes).toFixed(2));

  const psMediaPorVenda =
    vendasConfirmadas.length > 0
      ? Number((psConfirmada / vendasConfirmadas.length).toFixed(2))
      : 4_000; // Referência histórica editável caso não haja vendas no mês (rotulada como estimativa)

  const vendasNecessarias = Math.ceil(valorRestante / Math.max(1, psMediaPorVenda));
  const taxaConversaoSimVenda =
    vendasConfirmadas.length > 0 && simulacoesRealizadas > 0
      ? Math.max(0.05, vendasConfirmadas.length / simulacoesRealizadas)
      : 0.2;
  const simulacoesNecessarias = Math.ceil(vendasNecessarias / taxaConversaoSimVenda);

  const ritmoDiarioAtual = decorridos > 0 ? psConfirmada / decorridos : psConfirmada;
  const projecaoRitmoAtual = Number((psConfirmada + ritmoDiarioAtual * restantes).toFixed(2));
  const projecaoConservadora = Number((psConfirmada + ritmoDiarioAtual * restantes * 0.75).toFixed(2));
  const projecaoOtimista = Number((psConfirmada + ritmoDiarioAtual * restantes * 1.25 + psPotencial * 0.35).toFixed(2));

  return {
    config: {
      metaPsMensal: metaPs,
      comissaoReferenciaPct: comissaoPct,
      divisaoClientePct: Number(config.divisaoClientePct ?? 60),
      divisaoPsPct: Number(config.divisaoPsPct ?? 40),
    },
    confirmado: {
      vendas: vendasConfirmadas.length,
      psConfirmada: Number(psConfirmada.toFixed(2)),
      comissaoConfirmada: Number(((psConfirmada * comissaoPct) / 100).toFixed(2)),
      percentualAtingido,
    },
    estimado: {
      psPotencial: Number(psPotencial.toFixed(2)),
      comissaoPotencial: Number((((psConfirmada + psPotencial) * comissaoPct) / 100).toFixed(2)),
      valorRestante,
      diasUteisDecorridos: decorridos,
      diasUteisRestantes: restantes,
      diasUteisTotal: total,
      metaDiariaAtualizada,
      psMediaPorVenda,
      psMediaEhEstimativa: vendasConfirmadas.length === 0,
      vendasEstimadasNecessarias: vendasNecessarias,
      simulacoesEstimadasNecessarias: simulacoesNecessarias,
    },
    projecoes: {
      conservadora: projecaoConservadora,
      ritmoAtual: projecaoRitmoAtual,
      otimista: projecaoOtimista,
    },
  };
}
