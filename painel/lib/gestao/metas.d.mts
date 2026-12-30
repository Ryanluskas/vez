export type ConfigMetas = {
  metaPsMensal: number;
  comissaoReferenciaPct: number;
  divisaoClientePct: number;
  divisaoPsPct: number;
};

export const CONFIG_METAS_PADRAO: ConfigMetas;

export type ResultadoMetas = {
  config: ConfigMetas;
  confirmado: {
    vendas: number;
    psConfirmada: number;
    comissaoConfirmada: number;
    percentualAtingido: number;
  };
  estimado: {
    psPotencial: number;
    comissaoPotencial: number;
    valorRestante: number;
    diasUteisDecorridos: number;
    diasUteisRestantes: number;
    diasUteisTotal: number;
    metaDiariaAtualizada: number;
    psMediaPorVenda: number;
    psMediaEhEstimativa: boolean;
    vendasEstimadasNecessarias: number;
    simulacoesEstimadasNecessarias: number;
  };
  projecoes: {
    conservadora: number;
    ritmoAtual: number;
    otimista: number;
  };
};

export function contarDiasUteisRestantes(agora?: Date): {
  decorridos: number;
  restantes: number;
  total: number;
};

export function calcularPainelMetas(entrada?: {
  config?: Partial<ConfigMetas>;
  vendasConfirmadas?: Array<{ psBruta: number }>;
  propostasPotenciais?: Array<{ psEstimada: number }>;
  simulacoesRealizadas?: number;
  agora?: Date;
}): ResultadoMetas;
