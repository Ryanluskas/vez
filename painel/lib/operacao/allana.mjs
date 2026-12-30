import { calcularRefinanciamento, paraCentavos } from "./financeiro.mjs";

/** @param {string} texto */
export function normalizarRotulo(texto) {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** @param {unknown} valor */
export function formatarCpf(valor) {
  if (typeof valor !== "string" || !/^(?:\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/.test(valor.trim())) return null;
  const cpf = valor.replace(/\D/g, "");
  if (/^(\d)\1{10}$/.test(cpf)) return null;
  for (const digitos of [9, 10]) {
    const soma = [...cpf.slice(0, digitos)].reduce((total, d, i) => total + Number(d) * (digitos + 1 - i), 0);
    if (((soma * 10) % 11) % 10 !== Number(cpf[digitos])) return null;
  }
  return cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
}

/** @param {{nome: string, cpf: string, cidade: string}} dados */
export function montarPedidoAllana({ nome, cpf, cidade }) {
  const cpfFormatado = formatarCpf(cpf);
  const nomeCompleto = nome.trim();
  const cidadeConfirmada = cidade.trim();
  if (!cpfFormatado || !/^\p{L}[\p{L}\p{M} '.’-]+\s+\p{L}[\p{L}\p{M} '.’-]*$/u.test(nomeCompleto)
    || !/^[\p{L}\p{M} '.’/-]{2,100}$/u.test(cidadeConfirmada) || nomeCompleto.length > 160 || /[\r\n]/.test(nomeCompleto)) return null;
  return [nomeCompleto.toLocaleUpperCase("pt-BR"), cpfFormatado, cidadeConfirmada].join("\n");
}

/** @type {[RegExp, string, boolean][]} */
const NEGATIVAS = [
  [/politica de credito|nao passivel a decisao manual/, "negativa_credito", false],
  [/matricula (?:rejeitada|invalida|precisa de conferencia)|validacao da matricula|sem matricula/, "matricula_rejeitada", true],
  [/margem negativa/, "margem_negativa", true],
  [/sem contratos vantajosos/, "sem_contratos_vantajosos", false],
  [/sem contratos|nenhum contrato/, "sem_contratos", false],
  [/cliente nao localizado/, "cliente_nao_localizado", true],
  [/dados inconsistentes/, "dados_inconsistentes", true],
  [/restricao|rating riscos|em atraso/, "restricao", false],
  [/erro de processamento|nao consegui simular|nao foi possivel (?:simular|concluir)/, "erro_processamento", true],
  [/banco indisponivel|averbadora indisponivel/, "banco_indisponivel", true],
  [/simulacao expirada/, "expirada", true],
  [/nao liberou|sem liberacao/, "sem_liberacao", false],
];

/** @param {string} texto */
export function identificarReq(texto) {
  return [...new Set(texto.toUpperCase().match(/\bREQ\d{6,12}\b/g) ?? [])];
}

const MOEDA = /(?:[+-]\s*)?R\$\s*(?:[+-]\s*)?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{2})?(?![\d.,])/i;

/** @param {string} texto */
function moeda(texto) {
  const valor = texto.match(MOEDA)?.[0];
  return valor ? paraCentavos(valor.replace(/^([+-])\s*R\$\s*/, "R$ $1")) : null;
}

/** @param {string} texto */
function percentual(texto) {
  return texto.match(/\b\d{1,3}(?:[,.]\d{1,4})?(?=\s*%)/)?.[0].replace(",", ".") ?? null;
}

/** @typedef {{prazo:number, elegibilidade:string, brutoCentavos:number|null, liquidoCentavos:number|null, psCentavos:number|null, parcelaCentavos:number|null, custoTotalCentavos:number|null, margemUtilizadaCentavos:number|null, taxaProposta:string|null, cet:string|null, contratosIncluidos:string|null}} AlternativaOriginal */
/** @typedef {{banco:string|null, numeroMascarado:string|null, numeroCompleto:string|null, parcelaCentavos:number|null, saldoCentavos:number|null, parcelasTotais:number|null, parcelasPagas:number|null, taxaAtualPercentual:string|null}} ContratoOriginal */

/** @param {string} texto */
export function interpretarAllana(texto) {
  const reqs = identificarReq(texto);
  /** @type {AlternativaOriginal[]} */
  const alternativas = [];
  /** @type {ContratoOriginal[]} */
  const contratos = [];
  const pendencias = new Set();
  const negativas = [];
  let margemCentavos = null;
  let nomeInformado = null;
  let banco = null;
  let cidade = null;
  let convenio = null;
  /** @type {AlternativaOriginal|null} */
  let alternativa = null;
  /** @type {ContratoOriginal|null} */
  let contrato = null;
  let secaoNovo = false;
  const emprestimoNovo = [];

  function registrarCampo(objeto, chave, valor) {
    if (valor == null) return;
    if (objeto[chave] != null && objeto[chave] !== valor) pendencias.add(`campo_ambiguo_${chave}`);
    else objeto[chave] = valor;
  }

  for (const linhaBruta of texto.split(/\r?\n/)) {
    const linha = linhaBruta.trim().replace(/^([*_~]+)(.+)\1$/g, "$2").trim();
    const rotulo = normalizarRotulo(linha.replace(/[*_~]/g, ""));
    if (!linha) continue;
    const prazo = /^(?:simulacao\s+em\s+)?(\d{1,3})\s*x\b/.exec(rotulo);
    if (/^(?:simulacao (?:de )?)?emprestimo novo\b/.test(rotulo)) secaoNovo = true;
    if (secaoNovo && !/^simulacao\s+em\s+\d+\s*x/.test(rotulo)) {
      if (!identificarReq(linha).length) emprestimoNovo.push(linha);
      continue;
    }
    if (prazo) {
      secaoNovo = false;
      const meses = Number(prazo[1]);
      if (alternativas.some((item) => item.prazo === meses)) pendencias.add("prazo_duplicado");
      alternativa = {
        prazo: meses,
        elegibilidade: /indisponivel/.test(rotulo) ? "indisponivel" : /a confirmar/.test(rotulo) ? "pendente" : "informada",
        brutoCentavos: null, liquidoCentavos: null, psCentavos: null, parcelaCentavos: null,
        custoTotalCentavos: null, margemUtilizadaCentavos: null, taxaProposta: null, cet: null,
        contratosIncluidos: null,
      };
      alternativas.push(alternativa);
      contrato = null;
      continue;
    }
    const nome = /^nome do cliente\s*:\s*(.+)$/i.exec(linha.replace(/[*_~]/g, ""));
    if (nome) { nomeInformado = nome[1]; continue; }
    const bancoInformado = /^banco\s*:\s*(.+)$/i.exec(linha.replace(/[*_~]/g, ""));
    if (bancoInformado) { banco = bancoInformado[1]; continue; }
    const cidadeInformada = /^cidade\s*:\s*(.+)$/i.exec(linha.replace(/[*_~]/g, ""));
    if (cidadeInformada) { cidade = cidadeInformada[1]; continue; }
    if (/^convenio\s*:/.test(rotulo)) { convenio = linha.split(":").slice(1).join(":").trim(); continue; }
    if (/^margem(?: atual| disponivel)?\s*:\s*/.test(rotulo)) {
      const valor = moeda(linha);
      if (margemCentavos != null && valor !== margemCentavos) pendencias.add("margem_ambigua");
      else margemCentavos = valor;
      continue;
    }
    const linhaContrato = /^(?:[•-]\s*)?(?:(.+?)\s+[—–-]\s+)?contrato\s*[:#]?\s*([\d*•xX-]+)(?=\s|$)/iu.exec(linha);
    if (linhaContrato && !alternativa) {
      const numero = linhaContrato[2];
      contrato = { banco: linhaContrato[1] ?? null, numeroMascarado: /[*•x]/i.test(numero) ? numero : null,
        numeroCompleto: /^\d+$/.test(numero) ? numero : null, parcelaCentavos: null, saldoCentavos: null,
        parcelasTotais: null, parcelasPagas: null, taxaAtualPercentual: null };
      contratos.push(contrato);
      continue;
    }
    const negativa = NEGATIVAS.find(([regex]) => regex.test(rotulo));
    if (negativa && (!alternativa || !/^sem (?:contratos|liberacao)$/.test(rotulo))) {
      negativas.push({ codigo: negativa[1], revisaoTecnica: negativa[2], texto: linha });
    }
    if (alternativa) {
      if (/^(?:sem liberacao|dados incompletos|parcela disponivel insuficiente|sem contratos)\b/.test(rotulo)) alternativa.elegibilidade = "indisponivel";
      if (/^incluidos\s+/.test(rotulo)) alternativa.contratosIncluidos = linha.replace(/^\S+\s+/, "");
      for (const parte of linha.split("·")) {
        const campo = normalizarRotulo(parte.replace(/[*_~]/g, "").trim());
        if (/^(?:liberacao(?: total)?|valor bruto)[:\s]/.test(campo)) registrarCampo(alternativa, "brutoCentavos", moeda(parte));
        if (/^(?:liquido (?:do )?cliente|valor liquido)[:\s]/.test(campo)) registrarCampo(alternativa, "liquidoCentavos", moeda(parte));
        if (/^(?:parte da empresa|prestacao de servico|ps)[:\s]/.test(campo)) registrarCampo(alternativa, "psCentavos", moeda(parte));
        if (/^(?:valor da )?parcela[:\s]/.test(campo)) registrarCampo(alternativa, "parcelaCentavos", moeda(parte));
        if (/^custo total[:\s]/.test(campo)) registrarCampo(alternativa, "custoTotalCentavos", moeda(parte));
        if (/^margem utilizada[:\s]/.test(campo)) registrarCampo(alternativa, "margemUtilizadaCentavos", moeda(parte));
        if (/^taxa (?:da )?proposta[:\s]/.test(campo)) registrarCampo(alternativa, "taxaProposta", percentual(parte));
        if (/^cet[:\s]/.test(campo)) registrarCampo(alternativa, "cet", percentual(parte));
      }
    } else if (contrato) {
      if (/^parcela\s*:/.test(rotulo)) registrarCampo(contrato, "parcelaCentavos", moeda(linha));
      if (/^saldo(?: devedor)?\s*:/.test(rotulo)) registrarCampo(contrato, "saldoCentavos", moeda(linha));
      if (/^taxa atual\s*:/.test(rotulo)) registrarCampo(contrato, "taxaAtualPercentual", percentual(linha));
      if (/^parcelas totais\s*:\s*\d+$/.test(rotulo)) registrarCampo(contrato, "parcelasTotais", Number(rotulo.split(":")[1]));
      if (/^parcelas pagas\s*:\s*\d+$/.test(rotulo)) registrarCampo(contrato, "parcelasPagas", Number(rotulo.split(":")[1]));
    }
  }

  if (reqs.length !== 1) pendencias.add("identificador_req_ausente_ou_ambiguo");
  if (margemCentavos != null && margemCentavos < 0 && !negativas.some((n) => n.codigo === "margem_negativa")) {
    negativas.push({ codigo: "margem_negativa", revisaoTecnica: true, texto: "Margem disponível negativa" });
  }
  const recalculadas = alternativas.flatMap((item) => {
    if (item.elegibilidade !== "informada") return [];
    const calculo = calcularRefinanciamento(item.brutoCentavos);
    if (!calculo || item.liquidoCentavos == null || item.liquidoCentavos < 0 || item.liquidoCentavos > calculo.brutoCentavos
      || item.prazo < 1 || (item.psCentavos != null && (item.psCentavos < 0 || item.psCentavos + item.liquidoCentavos !== calculo.brutoCentavos))) {
      pendencias.add("alternativa_incompleta_ou_inconsistente");
      return [];
    }
    return [{ ...item, ...calculo, liquidoOriginalCentavos: item.liquidoCentavos, psOriginalCentavos: item.psCentavos,
      divergente: calculo.liquidoCentavos !== item.liquidoCentavos || (item.psCentavos != null && item.psCentavos !== calculo.psCentavos) }];
  });
  if (!recalculadas.length && !negativas.length) pendencias.add("resultado_sem_valores_legiveis");
  const estado = negativas.length ? "negativa"
    : pendencias.size ? "revisao"
    : recalculadas.some((a) => a.divergente) ? "divergencia_comercial" : "simulacao_recebida";
  return { req: reqs.length === 1 ? reqs[0] : null, estado, pendencias: [...pendencias], negativas,
    original: { nomeInformado, banco, cidade, convenio, margemCentavos, contratos, alternativas, emprestimoNovo }, recalculadas };
}

/** @param {ReturnType<typeof interpretarAllana>["recalculadas"]} alternativas */
export function compararAlternativas(alternativas) {
  if (!alternativas.length) return null;
  const liquidos = alternativas.map((a) => a.liquidoCentavos);
  return {
    maiorLiquido: Math.max(...liquidos),
    menorPrazo: Math.min(...alternativas.map((a) => a.prazo)),
    menorParcela: alternativas.every((a) => a.parcelaCentavos != null) ? Math.min(...alternativas.map((a) => Number(a.parcelaCentavos))) : null,
    menorCustoTotal: alternativas.every((a) => a.custoTotalCentavos != null) ? Math.min(...alternativas.map((a) => Number(a.custoTotalCentavos))) : null,
    diferencaLiquido: Math.max(...liquidos) - Math.min(...liquidos),
  };
}
