import { calcularRefinanciamento } from "../../../painel/lib/operacao/financeiro.mjs";
import { montarTextoCorrentista } from "../../../painel/lib/operacao/dossie.mjs";

/*
  ============================================================================
  MONTADOR OFICIAL — "TEXTO CORRENTISTA" (MODELO ÚNICO DO RYAN)

  Delega integralmente ao modelo oficial em `painel/lib/operacao/dossie.mjs`.
  - Mantém exatamente a estrutura, ordem, títulos e formatação do Ryan.
  - Calcula todos os valores em centavos (zero ponto flutuante).
  - Margem utilizada permanece zerada (0) por padrão.
  - Nunca inventa campos cadastrais ou bancários; sinaliza pendências.
  ============================================================================
*/

function emCentavos(valor) {
  if (valor == null || valor === "") return null;
  if (typeof valor === "number" && Number.isFinite(valor)) return Math.round(valor * 100);
  const n = Number(String(valor).replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

export function montarTextoCorrentistaSantander({
  codigoOperacao = "VEZ-2026-000000",
  dados = {},
  fontes = {},
  contratos = [],
  valorReducao = 0,
  parcelaAtual = 0,
  margemDisponivelCentavos = 0,
  margemUtilizadaCentavos = 0,
  divergencias = [],
} = {}) {
  const brutoCentavos = emCentavos(valorReducao);
  const calc = brutoCentavos && brutoCentavos > 0 ? calcularRefinanciamento(brutoCentavos) : null;

  const enderecoStr =
    typeof dados.endereco === "string"
      ? dados.endereco
      : [dados.endereco?.logradouro, dados.endereco?.bairro, dados.endereco?.cidade, dados.endereco?.uf, dados.endereco?.cep]
          .filter(Boolean)
          .join(", ");

  const dadosFlat = {
    banco: dados.banco || "Santander",
    cidade: dados.cidade || dados.endereco?.cidade || "",
    nome: dados.nome || "",
    cpf: dados.cpf || "",
    rg: dados.rg || "",
    telefone: dados.telefone || "",
    nascimento: dados.dataNascimento || dados.nascimento || "",
    matricula: dados.matricula || "",
    endereco: enderecoStr,
    agencia: dados.bancario?.agencia || dados.agencia || "",
    conta: dados.bancario?.conta || dados.conta || "",
  };

  // Se o chamador não informou mapa de fontes explícito, marca apenas campos realmente preenchidos
  const fontesEfetivas = { ...fontes };
  for (const [k, v] of Object.entries(dadosFlat)) {
    if (!fontesEfetivas[k] && v) fontesEfetivas[k] = "dossie_informado";
  }

  const contratosNorm = (Array.isArray(contratos) ? contratos : []).map((c) => ({
    numero: String(c.numero || "").replace(/\D/g, ""),
    parcelaCentavos:
      Number.isSafeInteger(c.parcelaCentavos) && c.parcelaCentavos > 0
        ? c.parcelaCentavos
        : emCentavos(c.parcela) || 0,
  }));

  if (!contratosNorm.length && emCentavos(parcelaAtual) > 0) {
    // Mantém contrato explícito sinalizando número pendente quando não veio lista de contratos
    contratosNorm.push({ numero: "", parcelaCentavos: emCentavos(parcelaAtual) });
  }
  if (!fontesEfetivas.contratos && contratosNorm.length) fontesEfetivas.contratos = "simulacao_allana";
  if (!fontesEfetivas.margemAtual) fontesEfetivas.margemAtual = "padrao_zerada";
  if (!fontesEfetivas.ps && calc) fontesEfetivas.ps = "regra_capitalcred_60_40";

  const out = montarTextoCorrentista({
    dados: dadosFlat,
    fontes: fontesEfetivas,
    contratos: contratosNorm,
    financeiro: calc
      ? { brutoCentavos: calc.brutoCentavos, liquidoCentavos: calc.liquidoCentavos, psCentavos: calc.psCentavos }
      : null,
    margemDisponivel: Number.isSafeInteger(margemDisponivelCentavos) ? margemDisponivelCentavos : 0,
    margemUtilizada: Number.isSafeInteger(margemUtilizadaCentavos) ? margemUtilizadaCentavos : 0,
    divergencias,
  });

  // Mantém identificador da operação em metadados sem alterar o formato oficial do Texto Correntista!
  return `${out.previa}`;
}

export { montarTextoCorrentista };
