export type RegistroDesempenho = {
  cidade?: string;
  estado?: string;
  convenio?: string;
  lista?: string;
  campanha?: string;
  numero?: string;
  abordagem?: string;
  contatos?: number;
  abordagemConfirmada?: boolean;
  respondeu?: boolean;
  interessado?: boolean;
  simulacaoSolicitada?: boolean;
  simulacaoPositiva?: boolean;
  simulacaoNegativa?: boolean;
  propostaApresentada?: boolean;
  documentacaoRecebida?: boolean;
  encaminhadoCrm?: boolean;
  vendaConfirmada?: boolean;
  psPotencial?: number;
  psConfirmada?: number;
  comissaoConfirmada?: number;
  tempoFechamentoDias?: number;
};

export type GrupoDesempenho = {
  dimensao: string;
  chave: string;
  contatos: number;
  abordagensConfirmadas: number;
  respostas: number;
  taxaRespostaPct: number;
  interesse: number;
  simulacoesSolicitadas: number;
  simulacoesPositivas: number;
  simulacoesNegativas: number;
  propostasApresentadas: number;
  documentacoesRecebidas: number;
  clientesEncaminhados: number;
  vendasConfirmadas: number;
  taxaConversaoPct: number;
  psPotencial: number;
  psConfirmada: number;
  psMediaPorVenda: number;
  comissaoConfirmada: number;
  tempoMedioFechamentoDias: number;
  amostraSuficiente: boolean;
  avisoEstatistico: string;
};

export function agregarDesempenho(
  registros: RegistroDesempenho[],
  dimensao?: string,
  opcoes?: { comissaoPct?: number }
): GrupoDesempenho[];
