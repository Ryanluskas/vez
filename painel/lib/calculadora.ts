export { calcularReducaoCapitalCred } from "./operacao/financeiro.mjs";

export interface ResultadoCalculoCapitalCred {
  valido: boolean;
  valorTotal: number;
  total: number;
  cliente: number;
  valorCliente: number;
  empresa: number;
  valorEmpresa: number;
  percentualCliente: number;
  percCliente: number;
  percentualEmpresa: number;
  percEmpresa: number;
  clienteFormatado: string | null;
  valorClienteFormatado: string | null;
  empresaFormatado: string | null;
  valorEmpresaFormatado: string | null;
  totalFormatado: string | null;
  valorTotalFormatado: string | null;
  regra: string;
}

/**
 * Normaliza qualquer representação de valor numérico (string pt-BR, float, etc.)
 * para um número Number finito ou null se inválido.
 */
export function comoNumero(bruto: unknown): number | null {
  if (bruto === null || bruto === undefined || bruto === "") return null;
  if (typeof bruto === "number") return Number.isFinite(bruto) ? bruto : null;

  const limpo = String(bruto)
    .replace(/[^\d,.-]/g, "")
    .replace(/\.(?=\d{3}\b)/g, "")
    .replace(",", ".");

  const n = Number(limpo);
  return Number.isFinite(n) ? n : null;
}

/**
 * Formata um número para o padrão de moeda brasileiro: "R$ 1.150,94".
 */
export function comoDinheiro(n: number | null | undefined): string | null {
  if (n === null || n === undefined || typeof n !== "number" || !Number.isFinite(n)) {
    return null;
  }
  return `R$ ${n.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
