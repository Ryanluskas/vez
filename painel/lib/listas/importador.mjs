/*
  ============================================================================
  IMPORTADOR UNIFICADO DE LISTAS E CAMPANHAS (CSV, TXT, XLSX)

  Compartilhado entre o Painel (preview/importacao) e os testes de homologacao
  do Motor.

  Regras inviolaveis:
  1. Preserva zeros a esquerda em CPF, matricula, DDD e telefone.
  2. Nunca casa telefones pelos 8 ultimos digitos entre DDDs diferentes.
  3. Rejeita DDDs invalidos (00, 99, <11, >99) e numeros malformados.
  4. Permite varias listas simultaneas sem sobrescrever listas anteriores.
  5. Detecta duplicidades internas e conflitos de CPF no mesmo telefone.
  ============================================================================
*/

const DDDS_VALIDOS_BR = new Set([
  "11", "12", "13", "14", "15", "16", "17", "18", "19",
  "21", "22", "24", "27", "28",
  "31", "32", "33", "34", "35", "37", "38",
  "41", "42", "43", "44", "45", "46", "47", "48", "49",
  "51", "53", "54", "55",
  "61", "62", "63", "64", "65", "66", "67", "68", "69",
  "71", "73", "74", "75", "77", "79",
  "81", "82", "83", "84", "85", "86", "87", "88", "89",
  "91", "92", "93", "94", "95", "96", "97", "98", "99",
]);

// DDD 99 e reservado/invalido para cadastro real e deve ser recusado junto com 00.
DDDS_VALIDOS_BR.delete("99");

export const CAMPOS_MAPEAVEIS = [
  { chave: "nome_completo", rotulo: "Nome completo", obrigatorio: false },
  { chave: "primeiro_nome", rotulo: "Primeiro nome", obrigatorio: false },
  { chave: "cpf", rotulo: "CPF", obrigatorio: false },
  { chave: "telefone", rotulo: "Telefone / Celular", obrigatorio: true },
  { chave: "ddd", rotulo: "DDD (se separado)", obrigatorio: false },
  { chave: "cidade", rotulo: "Cidade", obrigatorio: false },
  { chave: "estado", rotulo: "Estado / UF", obrigatorio: false },
  { chave: "convenio", rotulo: "Convênio / Órgão", obrigatorio: false },
  { chave: "banco", rotulo: "Banco", obrigatorio: false },
  { chave: "matricula", rotulo: "Matrícula", obrigatorio: false },
  { chave: "observacoes", rotulo: "Observações", obrigatorio: false },
  { chave: "id_origem", rotulo: "ID de origem", obrigatorio: false },
];

const SINONIMOS_COLUNA = {
  nome_completo: ["nome", "nome completo", "nome_completo", "cliente", "servidor", "nome_cliente", "beneficiario"],
  primeiro_nome: ["primeiro nome", "primeiro_nome", "p_nome", "apelido"],
  cpf: ["cpf", "cpf_cliente", "documento", "cpf_cnpj"],
  telefone: ["celular", "telefone", "fone", "whatsapp", "zap", "tel", "numero", "numero_telefone", "telefone_completo", "contato"],
  ddd: ["ddd", "codigo_area", "cod_area", "area"],
  cidade: ["cidade", "municipio", "localidade"],
  estado: ["estado", "uf", "sigla_uf"],
  convenio: ["convenio", "orgao", "entidade", "empregador", "secretaria", "pagadora"],
  banco: ["banco", "instituicao", "banco_contrato", "banco_origem"],
  matricula: ["matricula", "registro", "nb", "beneficio", "numero_beneficio", "inscricao"],
  observacoes: ["observacoes", "observacao", "obs", "notas", "comentario"],
  id_origem: ["id_origem", "id", "codigo", "codigo_origem", "origem_id", "external_id", "lead_id"],
};

function limparChave(s) {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function soDigitos(v) {
  return String(v ?? "").replace(/\D/g, "");
}

/**
 * Sugere o mapeamento automatico de colunas a partir dos cabecalhos encontrados.
 */
export function sugerirMapeamento(cabecalhos = []) {
  const mapa = {};
  const usados = new Set();

  for (const [campo, sinonimos] of Object.entries(SINONIMOS_COLUNA)) {
    let escolhido = null;
    for (const cab of cabecalhos) {
      if (usados.has(cab)) continue;
      const norm = limparChave(cab);
      if (sinonimos.includes(norm)) {
        escolhido = cab;
        break;
      }
    }
    if (!escolhido) {
      for (const cab of cabecalhos) {
        if (usados.has(cab)) continue;
        const norm = limparChave(cab);
        if (sinonimos.some((sin) => norm === sin || norm.startsWith(`${sin} `) || norm.endsWith(` ${sin}`))) {
          escolhido = cab;
          break;
        }
      }
    }
    if (escolhido) {
      mapa[campo] = escolhido;
      usados.add(escolhido);
    }
  }

  return mapa;
}

/**
 * Normaliza telefone brasileiro exigindo pais + DDD valido + numero completo.
 * Nunca produz chave baseada nos ultimos 8 digitos entre DDDs diferentes.
 */
export function normalizarTelefoneCompleto(telefoneBruto, dddBruto = "") {
  const rawTel = soDigitos(String(telefoneBruto ?? "").replace(/@.+$/, ""));
  const rawDdd = soDigitos(dddBruto).replace(/^0+/, "");

  if (!rawTel) {
    return { valido: false, telefone: null, ddd: null, local: null, motivo: "telefone_ausente" };
  }

  let semPais = rawTel;
  if (semPais.startsWith("55") && (semPais.length === 12 || semPais.length === 13)) {
    semPais = semPais.slice(2);
  } else if (semPais.startsWith("0") && (semPais.length === 11 || semPais.length === 12)) {
    semPais = semPais.slice(1);
  }

  let ddd = rawDdd;
  let local = semPais;

  if (!ddd) {
    if (semPais.length === 10 || semPais.length === 11) {
      ddd = semPais.slice(0, 2);
      local = semPais.slice(2);
    } else {
      return { valido: false, telefone: null, ddd: null, local: null, motivo: "ddd_ausente_ou_tamanho_invalido" };
    }
  } else {
    // Quando DDD vem em coluna separada, ainda pode existir repetido no numero.
    if ((semPais.length === 10 || semPais.length === 11) && semPais.startsWith(ddd)) {
      local = semPais.slice(2);
    }
  }

  if (ddd.length !== 2 || !DDDS_VALIDOS_BR.has(ddd)) {
    return { valido: false, telefone: null, ddd: ddd || null, local: null, motivo: "ddd_invalido" };
  }

  if (local.length !== 8 && local.length !== 9) {
    return { valido: false, telefone: null, ddd, local: null, motivo: "numero_local_invalido" };
  }

  // Rejeita sequencias claramente falsas/repetidas como 00000000 ou 999999999
  if (/^(\d)\1+$/.test(local)) {
    return { valido: false, telefone: null, ddd, local: null, motivo: "numero_repetido_invalido" };
  }

  const telefone = `55${ddd}${local}`;
  return {
    valido: true,
    telefone,
    ddd,
    local,
    motivo: null,
  };
}

/**
 * Compara dois telefones considerando APENAS o mesmo pais + mesmo DDD.
 * Aceita variacao do nono digito (12 vs 13 digitos) somente quando DDD e 8 finais batem.
 */
export function telefonesEquivalentesEstrito(a, b) {
  const na = normalizarTelefoneCompleto(a);
  const nb = normalizarTelefoneCompleto(b);
  if (!na.valido || !nb.valido) return false;
  if (na.ddd !== nb.ddd) return false;
  if (na.telefone === nb.telefone) return true;

  const baseA = na.local.length === 9 && na.local.startsWith("9") ? na.local.slice(1) : na.local;
  const baseB = nb.local.length === 9 && nb.local.startsWith("9") ? nb.local.slice(1) : nb.local;
  return baseA.length === 8 && baseA === baseB;
}

/**
 * Gera as duas variantes oficiais (com e sem 9o digito) PRESERVANDO o DDD completo.
 */
export function variantesTelefoneMesmoDdd(telefoneBruto, dddBruto = "") {
  const n = normalizarTelefoneCompleto(telefoneBruto, dddBruto);
  if (!n.valido) return [];
  const lista = new Set([n.telefone]);
  if (n.local.length === 9 && n.local.startsWith("9")) {
    lista.add(`55${n.ddd}${n.local.slice(1)}`);
  } else if (n.local.length === 8 && /^[6-9]/.test(n.local)) {
    lista.add(`55${n.ddd}9${n.local}`);
  }
  return [...lista];
}

/**
 * Valida e preserva zeros a esquerda do CPF (11 digitos).
 */
export function normalizarCpfPreservandoZeros(cpfBruto) {
  const bruto = String(cpfBruto ?? "").trim();
  if (!bruto) return { cpf: null, valido: false, vazio: true };
  let digitos = soDigitos(bruto);
  if (!digitos) return { cpf: null, valido: false, vazio: true };
  // Planilhas numericas costumam comer zeros a esquerda (ex.: 10 ou 9 digitos).
  if (digitos.length >= 9 && digitos.length < 11) {
    digitos = digitos.padStart(11, "0");
  }
  if (digitos.length !== 11 || /^(\d)\1{10}$/.test(digitos)) {
    return { cpf: digitos, valido: false, vazio: false };
  }
  let soma = 0;
  for (let i = 0; i < 9; i++) soma += Number(digitos[i]) * (10 - i);
  let dv1 = (soma * 10) % 11;
  if (dv1 === 10) dv1 = 0;
  if (dv1 !== Number(digitos[9])) return { cpf: digitos, valido: false, vazio: false };

  soma = 0;
  for (let i = 0; i < 10; i++) soma += Number(digitos[i]) * (11 - i);
  let dv2 = (soma * 10) % 11;
  if (dv2 === 10) dv2 = 0;
  return { cpf: digitos, valido: dv2 === Number(digitos[10]), vazio: false };
}

export function primeiroNomeDe(nomeCompleto) {
  const partes = String(nomeCompleto ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return partes[0] ?? null;
}

/**
 * Parser CSV/TXT com suporte a aspas, preservando todos os campos como string (zeros intactos).
 */
export function parsearTextoTabular(conteudo) {
  const limpo = String(conteudo ?? "").replace(/^\uFEFF/, "");
  const linhasTexto = limpo
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (linhasTexto.length === 0) return { cabecalhos: [], linhas: [], delimitador: ";" };

  const amostra = linhasTexto[0];
  const contagem = [
    { d: ";", n: (amostra.match(/;/g) || []).length },
    { d: "\t", n: (amostra.match(/\t/g) || []).length },
    { d: "|", n: (amostra.match(/\|/g) || []).length },
    { d: ",", n: (amostra.match(/,/g) || []).length },
  ].sort((a, b) => b.n - a.n);
  const delimitador = contagem[0].n > 0 ? contagem[0].d : ";";

  const separar = (linha) => {
    const out = [];
    let atual = "";
    let emAspas = false;
    for (let i = 0; i < linha.length; i++) {
      const ch = linha[i];
      if (ch === '"') {
        if (emAspas && linha[i + 1] === '"') {
          atual += '"';
          i++;
        } else {
          emAspas = !emAspas;
        }
      } else if (ch === delimitador && !emAspas) {
        out.push(atual.trim());
        atual = "";
      } else {
        atual += ch;
      }
    }
    out.push(atual.trim());
    return out;
  };

  const cabecalhos = separar(linhasTexto[0]).map((c, idx) => c || `coluna_${idx + 1}`);
  const linhas = [];
  for (let i = 1; i < linhasTexto.length; i++) {
    const cols = separar(linhasTexto[i]);
    const obj = {};
    for (let j = 0; j < cabecalhos.length; j++) {
      obj[cabecalhos[j]] = cols[j] ?? "";
    }
    linhas.push(obj);
  }

  return { cabecalhos, linhas, delimitador };
}

/**
 * Le CSV, TXT ou XLSX preservando zeros a esquerda (`raw: false`).
 */
export function lerArquivoTabular(buffer, nomeArquivo, { xlsxLib } = {}) {
  const ext = String(nomeArquivo ?? "").toLowerCase().split(".").pop();
  if (ext === "csv" || ext === "txt") {
    const decoder = new TextDecoder("utf-8");
    const texto = decoder.decode(buffer);
    return parsearTextoTabular(texto);
  }
  if ((ext === "xlsx" || ext === "xls") && xlsxLib) {
    const pasta = xlsxLib.read(buffer, { type: "array", raw: false });
    const primeira = pasta.SheetNames[0];
    if (!primeira) throw new Error("A planilha não tem nenhuma aba.");
    const sheet = pasta.Sheets[primeira];
    const linhas = xlsxLib.utils.sheet_to_json(sheet, {
      defval: "",
      raw: false,
    });
    const cabecalhos = linhas.length > 0 ? Object.keys(linhas[0]) : [];
    return { cabecalhos, linhas, delimitador: "xlsx" };
  }
  throw new Error(`Formato não suportado: .${ext || "desconhecido"}. Use CSV, TXT, XLSX ou XLS.`);
}

/**
 * Processa as linhas importadas com mapeamento explicito, preservacao de zeros,
 * deteccao de duplicidades e deteccao de conflitos cadastrais (CPF diferente no mesmo telefone).
 */
export function analisarLinhasImportadas(
  linhas = [],
  mapeamento = {},
  { metaPadrao = {}, cpfsConhecidosPorTelefone = new Map() } = {}
) {
  const prontas = [];
  const ignoradas = [];
  const duplicadas = [];
  const conflitosCpf = [];
  const vistosNoArquivo = new Map();

  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i] ?? {};
    const ler = (campo) => {
      const col = mapeamento[campo];
      return col ? String(linha[col] ?? "").trim() : "";
    };

    const telInfo = normalizarTelefoneCompleto(ler("telefone"), ler("ddd"));
    if (!telInfo.valido) {
      ignoradas.push({ linha: i + 1, motivo: telInfo.motivo, bruto: ler("telefone") });
      continue;
    }

    const nomeCompleto = ler("nome_completo") || ler("primeiro_nome") || null;
    const primeiroNome = ler("primeiro_nome") || primeiroNomeDe(nomeCompleto);
    const cpfInfo = normalizarCpfPreservandoZeros(ler("cpf"));
    const matricula = ler("matricula") || null;
    const cidade = ler("cidade") || metaPadrao.cidade || null;
    const estado = ler("estado") || metaPadrao.estado || null;
    const convenio = ler("convenio") || metaPadrao.convenio || null;
    const banco = ler("banco") || metaPadrao.banco || null;
    const observacoes = ler("observacoes") || null;
    const idOrigem = ler("id_origem") || null;

    // Chave canonica com DDD + 8 digitos finais para detectar duplicidades de 9o digito no mesmo DDD.
    const baseDdd = `${telInfo.ddd}:${
      telInfo.local.length === 9 && telInfo.local.startsWith("9") ? telInfo.local.slice(1) : telInfo.local
    }`;

    const cpfAnteriorExterno = cpfsConhecidosPorTelefone.get(baseDdd) || cpfsConhecidosPorTelefone.get(telInfo.telefone);
    const cpfAnteriorArquivo = vistosNoArquivo.get(baseDdd);

    if (cpfInfo.cpf && cpfAnteriorExterno && cpfAnteriorExterno !== cpfInfo.cpf) {
      conflitosCpf.push({
        linha: i + 1,
        telefone: telInfo.telefone,
        cpfExistente: cpfAnteriorExterno,
        cpfNovo: cpfInfo.cpf,
        origem: "base_existente",
      });
    } else if (cpfInfo.cpf && cpfAnteriorArquivo && cpfAnteriorArquivo !== cpfInfo.cpf) {
      conflitosCpf.push({
        linha: i + 1,
        telefone: telInfo.telefone,
        cpfExistente: cpfAnteriorArquivo,
        cpfNovo: cpfInfo.cpf,
        origem: "mesmo_arquivo",
      });
    }

    if (vistosNoArquivo.has(baseDdd)) {
      duplicadas.push({
        linha: i + 1,
        telefone: telInfo.telefone,
        nome: nomeCompleto,
        cpf: cpfInfo.cpf,
      });
      continue;
    }

    vistosNoArquivo.set(baseDdd, cpfInfo.cpf || null);

    prontas.push({
      nome: nomeCompleto,
      primeiro_nome: primeiroNome,
      cpf: cpfInfo.cpf,
      cpf_valido: cpfInfo.valido,
      telefone: telInfo.telefone,
      ddd: telInfo.ddd,
      cidade,
      estado,
      convenio,
      banco,
      matricula,
      observacoes,
      id_origem: idOrigem,
      // Preserva campos originais + metadados canonicos sem perder zeros.
      dados: {
        ...linha,
        _meta_contato: {
          primeiro_nome: primeiroNome,
          cidade,
          estado,
          convenio,
          banco,
          matricula,
          observacoes,
          id_origem: idOrigem,
          cpf_valido: cpfInfo.valido,
          conflito_cpf: conflitosCpf.some((c) => c.linha === i + 1),
        },
      },
    });
  }

  return {
    prontas,
    ignoradas,
    duplicadas,
    conflitosCpf,
    semTelefone: ignoradas.length,
  };
}
