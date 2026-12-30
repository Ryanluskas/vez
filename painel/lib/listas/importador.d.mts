export type CampoMapeavel = {
  chave: string;
  rotulo: string;
  obrigatorio: boolean;
};

export const CAMPOS_MAPEAVEIS: CampoMapeavel[];

export type ResultadoTelefone = {
  valido: boolean;
  telefone: string | null;
  ddd: string | null;
  local: string | null;
  motivo: string | null;
};

export type ResultadoCpf = {
  cpf: string | null;
  valido: boolean;
  vazio: boolean;
};

export type LinhaAnalisada = {
  nome: string | null;
  primeiro_nome: string | null;
  cpf: string | null;
  cpf_valido: boolean;
  telefone: string;
  ddd: string;
  cidade: string | null;
  estado: string | null;
  convenio: string | null;
  banco: string | null;
  matricula: string | null;
  observacoes: string | null;
  id_origem: string | null;
  dados: Record<string, unknown>;
};

export type ResultadoAnaliseImportacao = {
  prontas: LinhaAnalisada[];
  ignoradas: Array<{ linha: number; motivo: string | null; bruto: string }>;
  duplicadas: Array<{ linha: number; telefone: string; nome: string | null; cpf: string | null }>;
  conflitosCpf: Array<{
    linha: number;
    telefone: string;
    cpfExistente: string;
    cpfNovo: string;
    origem: string;
  }>;
  semTelefone: number;
};

export function soDigitos(v: unknown): string;
export function sugerirMapeamento(cabecalhos?: string[]): Record<string, string>;
export function normalizarTelefoneCompleto(telefoneBruto: unknown, dddBruto?: unknown): ResultadoTelefone;
export function telefonesEquivalentesEstrito(a: unknown, b: unknown): boolean;
export function variantesTelefoneMesmoDdd(telefoneBruto: unknown, dddBruto?: unknown): string[];
export function normalizarCpfPreservandoZeros(cpfBruto: unknown): ResultadoCpf;
export function primeiroNomeDe(nomeCompleto: unknown): string | null;
export function parsearTextoTabular(conteudo: string): {
  cabecalhos: string[];
  linhas: Record<string, unknown>[];
  delimitador: string;
};
export function lerArquivoTabular(
  buffer: ArrayBuffer | Uint8Array,
  nomeArquivo: string,
  opcoes?: { xlsxLib?: unknown }
): {
  cabecalhos: string[];
  linhas: Record<string, unknown>[];
  delimitador: string;
};
export function analisarLinhasImportadas(
  linhas: Record<string, unknown>[],
  mapeamento: Record<string, string>,
  opcoes?: {
    metaPadrao?: Record<string, string | null | undefined>;
    cpfsConhecidosPorTelefone?: Map<string, string>;
  }
): ResultadoAnaliseImportacao;
