export const REGRA_REFINANCIAMENTO = Object.freeze({
  versao: "refinanciamento-60-40-v1",
  operacao: "refinanciamento",
  percentualCliente: 60,
  percentualPs: 40,
  arredondamento: "comercial",
});

/** @param {unknown} valor */
export function paraCentavos(valor) {
  if (typeof valor !== "string" && typeof valor !== "number") return null;
  let texto = String(valor).trim().replace(/^R\$\s*/i, "").replace(/^([+-])\s*/, "$1");
  if (/^[+-]?\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(texto) && typeof valor === "string") {
    texto = texto.replaceAll(".", "");
  }
  const match = /^([+-]?)(\d+)(?:[,.](\d{1,2}))?$/.exec(texto);
  if (!match) return null;
  const centavos = Number(match[2]) * 100 + Number((match[3] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(centavos) ? (match[1] === "-" ? -centavos : centavos) : null;
}

/** @param {number|null|undefined} centavos */
export function dinheiroCentavos(centavos) {
  if (centavos == null || !Number.isSafeInteger(centavos)) return null;
  const absoluto = Math.abs(centavos);
  const reais = Math.floor(absoluto / 100).toLocaleString("pt-BR");
  return `R$ ${centavos < 0 ? "-" : ""}${reais},${String(absoluto % 100).padStart(2, "0")}`;
}

/** @param {number|null} brutoCentavos */
export function calcularRefinanciamento(brutoCentavos) {
  if (brutoCentavos == null || !Number.isSafeInteger(brutoCentavos) || brutoCentavos <= 0) return null;
  const { percentualPs, versao } = REGRA_REFINANCIAMENTO;
  const psCentavos = Number((BigInt(brutoCentavos) * BigInt(percentualPs) + BigInt(50)) / BigInt(100));
  return { brutoCentavos, liquidoCentavos: brutoCentavos - psCentavos, psCentavos, versao };
}

/** @param {unknown} valor */
export function calcularReducaoCapitalCred(valor) {
  const centavos = typeof valor === "number" && Number.isFinite(valor)
    ? Math.round(valor * 100) : paraCentavos(valor);
  const calculo = calcularRefinanciamento(centavos);
  if (!calculo) return null;
  const { brutoCentavos, liquidoCentavos, psCentavos, versao } = calculo;
  const total = brutoCentavos / 100;
  const cliente = liquidoCentavos / 100;
  const empresa = psCentavos / 100;
  const totalFormatado = dinheiroCentavos(brutoCentavos);
  const clienteFormatado = dinheiroCentavos(liquidoCentavos);
  const empresaFormatado = dinheiroCentavos(psCentavos);
  const { percentualCliente, percentualPs: percentualEmpresa } = REGRA_REFINANCIAMENTO;
  return {
    valido: true, total, valorTotal: total, cliente, valorCliente: cliente,
    empresa, valorEmpresa: empresa, percentualCliente, percentualEmpresa,
    percCliente: percentualCliente, percEmpresa: percentualEmpresa,
    clienteFormatado, valorClienteFormatado: clienteFormatado,
    empresaFormatado, valorEmpresaFormatado: empresaFormatado,
    totalFormatado, valorTotalFormatado: totalFormatado,
    regra: `${percentualCliente}/${percentualEmpresa} (${versao})`,
  };
}
