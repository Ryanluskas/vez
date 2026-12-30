import type { Lista } from "@/lib/campos-da-lista";

export type FiltrosLista = {
  cidade?: string;
  convenio?: string;
  id_conexao?: string;
  situacao?: string;
  periodo_inicio?: string;
  periodo_fim?: string;
  busca?: string;
};

export type AbordagemMetrica = {
  id_lista?: string | null;
  status: string;
  confirmada?: boolean;
  respondeu?: boolean;
};

export type ConversaMetrica = {
  id_lista_origem?: string | null;
  estado_operacional?: string | null;
  opt_out?: boolean;
};

export type MetricasListas = {
  total_importados: number;
  aguardando_abordagem: number;
  abordagens_enviadas: number;
  abordagens_confirmadas: number;
  nao_responderam: number;
  responderam: number;
  identidades_confirmadas: number;
  simulacoes_autorizadas: number;
  simulacoes_solicitadas: number;
  aguardando_allana: number;
  simulacoes_recebidas: number;
  propostas_apresentadas: number;
  documentacao_recebida: number;
  prontos_para_crm: number;
  sem_interesse_ou_bloqueados: number;
  taxa_resposta_pct: number;
  taxa_autorizacao_pct: number;
  taxa_pronto_crm_pct: number;
};

export function filtrarListas(listas: Lista[], filtros?: FiltrosLista): Lista[];
export function calcularMetricasListas(entrada?: {
  listas?: Lista[];
  abordagens?: AbordagemMetrica[];
  conversas?: ConversaMetrica[];
}): MetricasListas;
