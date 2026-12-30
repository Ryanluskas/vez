import { extrairCamposFinanceirosEstruturados } from "./numeros.js";

/*
  ============================================================================
  DE ONDE VEIO O NÚMERO

  O valor que libera não é fixo. Muda de pessoa pra pessoa, muda com a
  margem, muda com o banco, muda com o mês. Não existe conta que o agente
  possa fazer pra chegar nele, e não existe padrão que ele possa aprender.

  Por isso a única pergunta que importa sobre um número é de ONDE ele veio.
  Não "faz sentido?", não "está na faixa esperada?" — de onde veio.

  TRÊS FONTES, E SÓ ELAS

    consultor   você digitou, respondendo a Fila. Você olhou o caso.
    lista       veio da planilha que você subiu, casada por telefone.
    ferramenta  veio de uma consulta a sistema, pelo executor.

  Qualquer outra procedência — inclusive o próprio cliente dizendo "me
  falaram que libera 5 mil" — NÃO é fonte. O cliente repetindo um número
  que ouviu na esquina não torna o número verdadeiro, e o agente ecoando
  isso de volta transforma um boato em compromisso seu.

  E o modelo nunca é fonte. Nem quando acerta.
  ============================================================================
*/

export const FONTES_CONFIAVEIS = ["consultor", "lista", "ferramenta"];
const VALIDADE_MAXIMA_PADRAO_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

export function deFonteConfiavel(de) {
  return typeof de === "string" && FONTES_CONFIAVEIS.includes(de);
}

function extrairNumeroPositivoValido(bruto) {
  if (bruto === null || bruto === undefined || bruto === "") return null;
  const str = String(bruto).trim();
  if (/-\s*\d/.test(str)) return -1;
  let limpo = str.replace(/[^\d.,]/g, "").replace(/^[.,]+|[.,]+$/g, "");
  if (!limpo) return null;
  if (limpo.includes(",")) limpo = limpo.replace(/\./g, "").replace(",", ".");
  else limpo = limpo.replace(/\.(?=\d{3}\b)/g, "");
  const n = Number(limpo);
  if (!Number.isFinite(n)) return -1;
  return n;
}

/*
  Existe número REAL, CONSISTENTE e VIGENTE sobre este cliente?

  Devolve `{ tem: false }` quando:
    - não há simulação nenhuma;
    - há simulação, mas sem nenhum número dentro;
    - há qualquer valor negativo ou zerado (ex: R$ -4.712,00 ou R$ 0,00);
    - a simulação foi marcada como inválida (`valida === false`) ou expirou;
    - há número, mas de procedência desconhecida ou não confiável.
*/
export function valorConfiavel(memoria) {
  const s = memoria?.simulacao ?? {};
  const temValorOuParcela = Boolean(s.valor || s.parcela);

  if (!temValorOuParcela) {
    return {
      tem: false,
      porque: s.prazo ? "prazo isolado sem valor ou parcela" : "não tenho número de valor ou parcela",
      prazoIsolado: Boolean(s.prazo),
      suspeito: s,
    };
  }

  if (s.valida === false) {
    return {
      tem: false,
      porque: "simulação marcada como inválida",
      suspeito: s,
    };
  }

  if (s.expirada === true || s.vencida === true || s.desatualizada === true) {
    return {
      tem: false,
      expirada: true,
      porque: "simulação marcada como vencida ou expirada",
      suspeito: s,
    };
  }

  // Validação de consistência aritmética: proíbe valores negativos ou zerados em qualquer campo financeiro
  const camposNumericos = [
    s.valor,
    s.parcela,
    s.taxa,
    s.prazo,
    s.cet,
    s.iof,
    s.valorTotalReducao,
    s.valorServico,
  ].filter((v) => v !== null && v !== undefined && v !== "");

  for (const campo of camposNumericos) {
    const num = extrairNumeroPositivoValido(campo);
    if (num === null || num <= 0) {
      return {
        tem: false,
        inconsistente: true,
        porque: "simulação com valores inconsistentes (zero ou negativo)",
        suspeito: s,
      };
    }
  }

  // Validação de coerência: parcela zero ou negativa
  if (s.parcela !== undefined && s.parcela !== null) {
    const nParc = extrairNumeroPositivoValido(s.parcela);
    if (nParc === null || nParc <= 0) {
      return {
        tem: false,
        inconsistente: true,
        porque: `parcela com valor zero ou inválido ("${s.parcela}")`,
        suspeito: s,
      };
    }
  }

  // Validação de coerência: CET ou IOF negativos
  if (s.cet !== undefined && s.cet !== null) {
    const nCet = extrairNumeroPositivoValido(s.cet);
    if (nCet === null || nCet < 0) {
      return {
        tem: false,
        inconsistente: true,
        porque: `CET negativo ou inválido ("${s.cet}")`,
        suspeito: s,
      };
    }
  }
  if (s.iof !== undefined && s.iof !== null) {
    const nIof = extrairNumeroPositivoValido(s.iof);
    if (nIof === null || nIof < 0) {
      return {
        tem: false,
        inconsistente: true,
        porque: `IOF negativo ou inválido ("${s.iof}")`,
        suspeito: s,
      };
    }
  }

  // Validação de coerência: valor líquido não pode ser maior que o saldo devedor ou valor bruto
  const nValorLiquido = extrairNumeroPositivoValido(s.valor);
  const nBruto = extrairNumeroPositivoValido(s.valorBruto || s.valorTotalReducao || s.saldo_devedor);
  if (nValorLiquido !== null && nBruto !== null && nValorLiquido > nBruto) {
    return {
      tem: false,
      inconsistente: true,
      porque: `valor líquido (R$ ${nValorLiquido}) maior que o valor bruto ou saldo devedor (R$ ${nBruto})`,
      suspeito: s,
    };
  }

  if (!deFonteConfiavel(s.de)) {
    return {
      tem: false,
      porque: `número sem procedência (de="${s.de ?? "vazio"}")`,
      suspeito: s,
    };
  }

  // Verificação obrigatória de validade temporal explícita (P0-06)
  const agora = Date.now();
  const campoData = s.expiraEm || s.validade;
  if (!campoData) {
    return {
      tem: false,
      semValidade: true,
      porque: "simulação sem data de validade explícita",
      suspeito: s,
    };
  }

  // Exige estritamente formato ISO-8601 (rejeita datas ambíguas não-ISO como DD/MM/YYYY)
  const strData = String(campoData).trim();
  const ehIsoValido = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(strData);
  if (!ehIsoValido) {
    return {
      tem: false,
      validadeInvalida: true,
      porque: "data de validade não é ISO-8601 válido ou é ambígua",
      suspeito: s,
    };
  }

  const expiraMs = new Date(strData).getTime();
  if (!Number.isFinite(expiraMs) || isNaN(expiraMs)) {
    return {
      tem: false,
      validadeInvalida: true,
      porque: "data de validade inválida",
      suspeito: s,
    };
  }

  if (agora > expiraMs) {
    return {
      tem: false,
      porque: "simulação expirada",
      expirada: true,
      suspeito: s,
    };
  }

  // Verificação de validade por campo específico (ex: validadePorCampo)
  if (s.validadePorCampo && typeof s.validadePorCampo === "object") {
    for (const [campo, dtCampo] of Object.entries(s.validadePorCampo)) {
      if (dtCampo && s[campo]) {
        const msCampo = new Date(dtCampo).getTime();
        if (!Number.isFinite(msCampo) || agora > msCampo) {
          return {
            tem: false,
            porque: `validade do campo '${campo}' expirada`,
            expirada: true,
            suspeito: s,
          };
        }
      }
    }
  }

  const camposAutorizados = Array.isArray(s.camposAutorizados)
    ? s.camposAutorizados
    : [
        s.valor ? "valor" : null,
        s.parcela ? "parcela" : null,
        s.taxa ? "taxa" : null,
        s.prazo ? "prazo" : null,
        s.cet ? "cet" : null,
        s.iof ? "iof" : null,
        s.banco ? "banco" : null,
      ].filter(Boolean);

  if (!camposAutorizados || camposAutorizados.length === 0) {
    return {
      tem: false,
      porque: "lista de campos autorizados vazia",
      suspeito: s,
    };
  }

  return {
    tem: true,
    simulacao: s,
    de: s.de,
    camposAutorizados,
  };
}

export function comoChamarAFonte(de) {
  if (de === "lista") return "sua lista";
  if (de === "ferramenta") return "o sistema";
  return "você";
}

function soDigitos(texto) {
  return String(texto ?? "").replace(/\D+/g, "");
}

export function jaFoiDito(simulacao, contexto) {
  const conversa = soDigitos(contexto);
  if (!conversa) return false;

  const numeros = [simulacao?.valor, simulacao?.parcela, simulacao?.taxa]
    .map(soDigitos)
    .filter((n) => n.length >= 3);

  if (numeros.length === 0) return false;

  return numeros.every((n) => conversa.includes(n));
}

/**
 * Interpreta números declarados pelo cliente com base no contexto (Missão 02.6).
 * Valores informados pelo cliente NUNCA são transformados automaticamente em simulações bancárias
 * ou condições verificadas (deFonteConfiavel('cliente') === false).
 */
export function interpretarNumeroDeclaradoContextual(texto, contexto = {}) {
  const campos = extrairCamposFinanceirosEstruturados(texto, contexto);
  if (campos.ambiguo || campos.precisaEsclarecer) {
    return {
      tipo: "ambiguo",
      ambiguo: true,
      precisaEsclarecer: true,
      perguntaEsclarecimento: campos.perguntaEsclarecimento,
      declaradoPeloCliente: true,
      verificado: false,
      rotulo: "número isolado sem contexto claro; necessita esclarecimento",
    };
  }
  if (campos.parcela) {
    return {
      tipo: "parcela",
      valor: campos.parcela,
      valorFormatado: campos.parcela,
      declaradoPeloCliente: true,
      verificado: false,
      rotulo:
        campos.rotuloDeclarado ||
        `valor de parcela informado de ${campos.parcela}, ainda não verificado como condição bancária`,
    };
  }
  if (campos.prazo) {
    return {
      tipo: "prazo",
      valor: campos.prazo,
      valorFormatado: campos.prazo,
      declaradoPeloCliente: true,
      verificado: false,
      rotulo: campos.rotuloDeclarado || `prazo de ${campos.prazo}`,
    };
  }
  if (campos.taxa) {
    return {
      tipo: "taxa",
      valor: campos.taxa,
      declaradoPeloCliente: true,
      verificado: false,
      periodicidadePendente: Boolean(campos.periodicidadePendente),
      rotulo:
        campos.rotuloDeclarado ||
        `taxa informada de ${campos.taxa}, com periodicidade pendente de esclarecimento`,
    };
  }
  if (campos.valor_liquido) {
    return {
      tipo: "valor_liquido",
      valor: campos.valor_liquido,
      declaradoPeloCliente: true,
      verificado: false,
      rotulo:
        campos.rotuloDeclarado ||
        `valor informado de ${campos.valor_liquido}, ainda não verificado como condição bancária`,
    };
  }
  return null;
}
