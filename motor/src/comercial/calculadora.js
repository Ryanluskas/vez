import { calcularReducaoCapitalCred as calcularReducaoVigente } from "../../../painel/lib/operacao/financeiro.mjs";

/**
 * Normaliza qualquer representação de valor numérico (string pt-BR, float, etc.)
 * para um número Number finito ou null se inválido.
 */
export function comoNumero(bruto) {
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
 * Seguro contra null, undefined, NaN ou tipos inválidos.
 */
export function comoDinheiro(n) {
  if (n === null || n === undefined || typeof n !== "number" || !Number.isFinite(n)) {
    return null;
  }
  return `R$ ${n.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function calcularReducaoCapitalCred(valorReducao) {
  return calcularReducaoVigente(valorReducao) ?? {
    valido: false, valorTotal: 0, cliente: 0, empresa: 0,
    percentualCliente: 0, percentualEmpresa: 0,
    clienteFormatado: null, empresaFormatado: null, totalFormatado: null,
    regra: "Inválido (valor deve ser maior que zero)",
  };
}

export function montarTextoPropostaCapitalCred({ nomeCliente = "", valorLiberadoFormatado, bancoAtual = "" }) {
  const primeiroNome = nomeCliente.trim().split(/\s+/)[0];
  const saudacao = primeiroNome ? primeiroNome + ", " : "";
  const bancoRef = bancoAtual ? " do seu contrato no " + bancoAtual : "";
  return saudacao + "a simulação de redução" + bancoRef + " indicou " + valorLiberadoFormatado
    + " de valor líquido. Quer conferir as condições com o consultor?";
}
