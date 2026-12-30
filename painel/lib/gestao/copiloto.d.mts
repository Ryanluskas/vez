import type { GrupoDesempenho } from "./desempenho.mjs";
import type { ResultadoMetas } from "./metas.mjs";

export const FERRAMENTAS_COPILOTO: string[];

export type RespostaCopiloto = {
  acaoBloqueada: boolean;
  ferramenta: string | null;
  resposta: string;
  links: Array<{ rotulo: string; href: string }>;
};

export type ContextoCopiloto = {
  aguardandoResposta?: Array<{ nome?: string | null }>;
  prontasCrm?: Array<{ nome?: string | null }>;
  faltaUmDocumento?: Array<{ nome?: string | null }>;
  simulacoesHoje?: number;
  rankingCidades?: GrupoDesempenho[];
  metas?: ResultadoMetas | null;
  problemasQualidade?: Array<Record<string, unknown>>;
  retornosHoje?: Array<Record<string, unknown>>;
  simulacoesDemorando?: Array<Record<string, unknown>>;
  rankingNumeros?: GrupoDesempenho[];
  motivosPerdas?: Array<{ motivo: string; qtd: number }>;
  resumoManha?: {
    data: string;
    clientesAtendidos: number;
    novasRespostas: number;
    simulacoesPositivas: number;
    propostasProntasCrm: number;
    clientesAguardandoRetornoHumano: number;
  } | null;
  oportunidades?: Array<{ prioridade: string }>;
  simulado?: boolean;
};

export function responderCopiloto(pergunta: string, contexto?: ContextoCopiloto): RespostaCopiloto;
