import type { interpretarAllana } from "./allana.mjs";
import type { montarTextoCorrentista } from "./dossie.mjs";

type Resultado = ReturnType<typeof interpretarAllana>;
export type Alternativa = Resultado["recalculadas"][number];
type ResultadoOriginal = Omit<Resultado, "recalculadas">;

export const ETAPAS: Record<string, string> = {
  aguardando_envio: "Aguardando simulação", aguardando_allana: "Aguardando Allana", validando: "Validando resposta",
  simulacao_recebida: "Simulação recebida", divergencia_comercial: "Divergência comercial", revisao: "Aguardando revisão",
  negativa: "Simulação sem oferta", proposta_aprovada: "Proposta aprovada", proposta_apresentada: "Proposta apresentada",
  aguardando_documentos: "Aguardando documentos", documentacao_incompleta: "Documentação incompleta",
  aguardando_conferencia: "Aguardando conferência", pronto_crm: "Pronto para CRM", encaminhado_crm: "Encaminhado ao CRM",
  finalizado: "Finalizado", expirada: "Expirada", cancelada: "Cancelada",
};

export const ROTULOS_DOCUMENTOS: Record<string, string> = {
  documento_foto: "Documento com foto", comprovante_endereco: "Comprovante de endereço", extrato_margem: "Extrato de margem",
  contracheque: "Contracheque", contratos: "Demonstrativo de crédito", dados_bancarios: "Comprovante de agência e conta",
};

export const STATUS_DOCUMENTOS: Record<string, string> = {
  pendente: "Pendente", recebido: "Recebido", em_conferencia: "Em conferência", validado: "Validado",
  incorreto: "Incorreto", ilegivel: "Ilegível", dispensado: "Dispensado",
};

export type Operacao = {
  request_id: string; cliente_id: string; conversa_id: string; instancia_origem: string; telefone_origem: string;
  nome: string; cpf: string; cidade: string; convenio: string; status: string; versao: number;
  data_solicitacao: string; data_resposta: string | null; crm_em: string | null; expira_em: string | null;
  req_allana: string | null; texto_pedido: string; versao_regra_financeira: string | null;
  resultado_original: (ResultadoOriginal & { transcricao?: ResultadoOriginal }) | null;
  resultado_recalculado: Alternativa[] | null;
  proposta: (Alternativa & { texto: string; margemDisponivelCentavos: number; margemUtilizadaCentavos: number }) | null;
  dossie: (ReturnType<typeof montarTextoCorrentista> & {
    dados: Record<string, string>; fontes: Record<string, string>; contratosTexto: string; observacoes?: string;
  }) | null;
};

export type DocumentoCrm = { id: string; tipo: string; nome: string | null; status: string };
export type EventoCrm = { id: number; atual: string; em: string; versao: number; motivo: string | null };
export type MensagemCrm = { id: string; direcao: string; texto: string; criado_em: string };
export type AcaoCrm = (formulario: FormData) => Promise<{ erro?: string; sucesso?: string }>;
