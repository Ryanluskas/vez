import { calcularRefinanciamento, dinheiroCentavos } from "./financeiro.mjs";
import { formatarCpf, normalizarRotulo } from "./allana.mjs";

export const CAMPOS_CORRENTISTA = Object.freeze({
  banco: "Banco", cidade: "Cidade", nome: "Nome completo", cpf: "CPF", rg: "RG", telefone: "Telefone",
  nascimento: "Nascimento", matricula: "Matrícula", endereco: "Endereço completo", agencia: "Agência", conta: "Conta",
});

/** @param {{disponivel:number|null, solicitada?:number, confirmada?:number, simulada?:number, solicitacaoId?:string, impactoId?:string, confirmacaoId?:string, revisada?:boolean}} dados */
export function validarMargem({ disponivel, solicitada = 0, confirmada = 0, simulada = 0, solicitacaoId, impactoId, confirmacaoId, revisada = false }) {
  if (disponivel == null || !Number.isSafeInteger(disponivel)) return { valido: false, utilizada: 0, motivo: "margem_disponivel_pendente" };
  if (disponivel < 0) return { valido: false, utilizada: 0, motivo: "margem_negativa" };
  if (solicitada === 0 && confirmada === 0 && simulada === 0) return { valido: true, utilizada: 0, motivo: null };
  const valida = Number.isSafeInteger(solicitada) && solicitada > 0 && solicitada <= disponivel
    && solicitada === confirmada && confirmada === simulada && revisada
    && Boolean(solicitacaoId && impactoId && confirmacaoId && new Set([solicitacaoId, impactoId, confirmacaoId]).size === 3);
  return { valido: valida, utilizada: valida ? solicitada : 0, motivo: valida ? null : "autorizacao_especifica_incompleta" };
}

/** @param {{convenio:string,banco:string,operacao?:string}} dados */
export function checklistCrm({ convenio, banco, operacao = "refinanciamento" }) {
  const tipos = ["documento_foto", "comprovante_endereco", "extrato_margem"];
  if (!normalizarRotulo(convenio).includes("inss")) tipos.push("contracheque");
  if (operacao === "refinanciamento" || operacao === "portabilidade") tipos.push("contratos");
  if (normalizarRotulo(banco).includes("santander")) tipos.push("dados_bancarios");
  return tipos;
}

/** @param {{dados:Record<string,string>, fontes:Record<string,string>, contratos:{numero:string,parcelaCentavos:number}[], financeiro:{brutoCentavos:number,liquidoCentavos:number,psCentavos:number}|null, margemDisponivel:number|null, margemUtilizada:number, totalDeclarado?:number|null, divergencias?:string[]}} insumo */
export function montarTextoCorrentista({ dados, fontes, contratos, financeiro, margemDisponivel, margemUtilizada, totalDeclarado, divergencias = [] }) {
  const pendencias = [...divergencias];
  const linha = (chave) => typeof dados[chave] === "string" && !/[\r\n]/.test(dados[chave]) && dados[chave].trim() ? dados[chave].trim() : null;
  for (const [campo, rotulo] of Object.entries(CAMPOS_CORRENTISTA)) {
    if (!linha(campo) || !fontes[campo]) pendencias.push(rotulo);
  }
  if (!formatarCpf(linha("cpf"))) pendencias.push("CPF válido");
  if (!normalizarRotulo(linha("banco") ?? "").includes("santander")) pendencias.push("Banco Santander para o modelo correntista");
  for (const campo of ["agencia", "conta", "matricula", "rg"]) {
    if (!/^\d[\dA-Za-z.-]*$/.test(linha(campo) ?? "")) pendencias.push(CAMPOS_CORRENTISTA[campo]);
  }
  if (!/^\d{10,15}$/.test((linha("telefone") ?? "").replace(/\D/g, ""))) pendencias.push("Telefone válido");
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(linha("nascimento") ?? "")) pendencias.push("Nascimento em DD/MM/AAAA");
  if (margemDisponivel == null || !Number.isSafeInteger(margemDisponivel) || margemDisponivel < 0 || !fontes.margemAtual) pendencias.push("Margem atual conferida");
  if (!Number.isSafeInteger(margemUtilizada) || margemUtilizada < 0 || margemDisponivel != null && margemUtilizada > margemDisponivel) pendencias.push("Margem utilizada conferida");
  const validos = contratos.filter((c) => typeof c.numero === "string" && /^\d+$/.test(c.numero) && Number.isSafeInteger(c.parcelaCentavos) && c.parcelaCentavos > 0);
  const total = validos.reduce((soma, item) => soma + item.parcelaCentavos, 0);
  if (!validos.length || validos.length !== contratos.length || new Set(validos.map((c) => c.numero)).size !== validos.length || !fontes.contratos) pendencias.push("Contratos completos e parcelas conferidas");
  if (!Number.isSafeInteger(total) || totalDeclarado != null && totalDeclarado !== total) pendencias.push("Soma das parcelas");
  const calculo = calcularRefinanciamento(financeiro?.brutoCentavos ?? null);
  if (!calculo || calculo.liquidoCentavos !== financeiro?.liquidoCentavos || calculo.psCentavos !== financeiro?.psCentavos || !fontes.ps) pendencias.push("Bruto, líquido e PS conferidos");

  const valor = (centavos) => dinheiroCentavos(centavos) ?? "[pendente]";
  const campo = (chave) => linha(chave) ?? "[pendente]";
  const texto = [
    "TEXTO CORRENTISTA",
    `Banco: ${campo("banco")}`,
    "", `*Prefeitura de ${campo("cidade")}*`, "", "OBS:",
    `- Margem atual ${valor(margemDisponivel)}`, `- USAR ${valor(margemUtilizada)} DE MARGEM`,
    `- SANTANDER AG: ${campo("agencia")} / Cc: ${campo("conta")}`,
    "", `Nome: ${campo("nome")}`, `CPF: ${campo("cpf")}`, `RG: ${campo("rg")}`,
    `Telefone: ${campo("telefone")}`, `Nascimento: ${campo("nascimento")}`, `Matricula: ${campo("matricula")}`,
    "", "Endereço Completo:", campo("endereco"), "", `- *Parcelas*: ${contratos.length || "[pendente]"}`, "",
    ...contratos.map((c) => `${valor(c.parcelaCentavos)} - n° ${/^\d+$/.test(c.numero) ? c.numero : "[número pendente]"}`),
    "", `Valor total parcelas: ${valor(validos.length ? total : null)}`, "",
    `Total: ${valor(financeiro?.brutoCentavos)}`, `Para o Cliente: ${valor(financeiro?.liquidoCentavos)}`,
    "", `PS: ${valor(financeiro?.psCentavos)}`,
  ].join("\n");
  const completo = pendencias.length === 0;
  return { previa: texto, final: completo ? texto : null, completo, pendencias: [...new Set(pendencias)], totalCentavos: total };
}
