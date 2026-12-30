const ESTADOS_ENVIO = [
  "pendente", "reservado", "enviando", "confirmado", "resultado_incerto",
  "falhou_definitivamente", "reconciliado",
];

const PADROES = {
  conversas: () => ({
    etapa: "novo", estagio: "aguardando_bot", atender: true, seguir: true,
    opt_out: false, so_voce: false, followups_enviados: 0, escalonamentos: 0,
  }),
  mensagens: () => ({ status_entrega: "pendente" }),
  pendencias: () => ({ status: "aberta", resposta: null }),
  rascunhos: () => ({ status: "pendente", automatico: false, enviado_em: null, estado_envio: "pendente" }),
  solicitacoes_followup: () => ({ status: "pendente", enviado_em: null, estado_envio: "pendente" }),
  operacoes_envio: () => ({ estado: "pendente", tentativas: 0, historico_estados: [] }),
  operacoes_pagamento: () => ({ status: "em_coleta" }),
  memoria: () => ({ coletado: {}, perguntado: {}, simulacao: {} }),
  preferencias: () => ({}),
  conhecimento: () => ({}),
  respostas_boas: () => ({}),
  consentimento_historico: () => ({}),
  consumo_ia: () => ({}),
  lista_clientes: () => ({}),
  listas: () => ({}),
  conexoes: () => ({}),
};

const DOMINIOS = {
  mensagens: { direcao: ["recebida", "enviada"], status_entrega: ["pendente", "enviado", "entregue", "lido", "incerto", "falha"] },
  rascunhos: { status: ["pendente", "aprovado", "descartado"], estado_envio: ESTADOS_ENVIO },
  pendencias: { status: ["aberta", "respondida", "concluida"] },
  solicitacoes_followup: { status: ["pendente", "aprovada", "rejeitada", "cancelada", "enviada", "expirada"], estado_envio: ESTADOS_ENVIO },
  operacoes_envio: { estado: ESTADOS_ENVIO },
};

const IGUAL = (a, b) => a === b || (a == null && b == null);

function camposUnicos(tabela, linha) {
  const campos = [["id"]];
  if (tabela === "conversas") campos.push(["user_id", "id_conexao", "telefone"]);
  if (tabela === "mensagens" && linha.id_whatsapp != null) campos.push(["user_id", "id_whatsapp"]);
  if (tabela === "memoria") campos.push(["id_conversa"]);
  if (tabela === "operacoes_envio") campos.push(["user_id", "chave_operacao"]);
  return campos;
}

export function criarBancoSintetico({ userId, novoId, agora, registrar }) {
  const tabelas = Object.fromEntries(Object.keys(PADROES).map((tabela) => [tabela, []]));

  function erro(tabela, operacao, code, message) {
    const error = { code, message };
    registrar({ fonte: "banco_sintetico", tipo: "erro", tabela, operacao, ...error });
    return { data: null, error };
  }

  function from(tabela) {
    if (!Object.hasOwn(tabelas, tabela)) throw new Error(`Tabela fora do adaptador do Lab: ${tabela}`);
    const linhas = tabelas[tabela];
    const filtros = [(linha) => linha.user_id === userId];
    const ordenacoes = [];
    let operacao = "select";
    let colunas = "*";
    let opcoes = {};
    let payload;
    let representacao = false;
    let maximo = Infinity;
    let cardinalidade;
    let execucao;

    function projetar(linha) {
      if (colunas === "*") return structuredClone(linha);
      return Object.fromEntries(colunas.split(",").map((nome) => {
        const campo = nome.trim();
        return [campo, structuredClone(linha[campo] ?? null)];
      }));
    }

    function validar(linha, outras) {
      if (linha.user_id !== userId) return erro(tabela, operacao, "42501", "Tenant fora da sessão sintética");
      for (const [campo, permitidos] of Object.entries(DOMINIOS[tabela] ?? {})) {
        if (!permitidos.includes(linha[campo])) {
          return erro(tabela, operacao, "23514", `Valor fora do domínio de ${tabela}.${campo}`);
        }
      }
      if (camposUnicos(tabela, linha).some((campos) => outras.some((outra) =>
        campos.every((campo) => IGUAL(linha[campo], outra[campo]))))) {
        return erro(tabela, operacao, "23505", `Chave duplicada em ${tabela}`);
      }
      return null;
    }

    function selecionar() {
      return linhas.filter((linha) => filtros.every((filtro) => filtro(linha))).reverse().sort((a, b) => {
        for (const { campo, asc } of ordenacoes) {
          if (IGUAL(a[campo], b[campo])) continue;
          if (a[campo] == null) return asc ? 1 : -1;
          if (b[campo] == null) return asc ? -1 : 1;
          return (a[campo] < b[campo] ? -1 : 1) * (asc ? 1 : -1);
        }
        return 0;
      });
    }

    function executar() {
      let afetadas;
      let total;
      if (operacao === "insert") {
        afetadas = [];
        for (const item of (Array.isArray(payload) ? payload : [payload])) {
          const linha = {
            ...PADROES[tabela](), id: item.id ?? novoId(), user_id: userId,
            criado_em: agora(), atualizado_em: agora(), ...structuredClone(item),
          };
          const invalida = validar(linha, [...linhas, ...afetadas]);
          if (invalida) return invalida;
          afetadas.push(linha);
        }
        for (const linha of afetadas) {
          linhas.push(linha);
          registrar({ fonte: "banco_sintetico", tipo: "insert", tabela, depois: structuredClone(linha) });
        }
      } else {
        const selecionadas = selecionar();
        total = selecionadas.length;
        afetadas = selecionadas.slice(0, maximo);
        if (operacao === "update") {
          for (const linha of afetadas) {
            const invalida = validar({ ...linha, ...payload }, linhas.filter((outra) => outra !== linha));
            if (invalida) return invalida;
          }
          for (const linha of afetadas) {
            const antes = structuredClone(linha);
            Object.assign(linha, structuredClone(payload));
            registrar({ fonte: "banco_sintetico", tipo: "update", tabela, antes, depois: structuredClone(linha) });
          }
        }
      }

      const count = opcoes.count === "exact" ? total ?? afetadas.length : null;
      if (opcoes.head || (operacao !== "select" && !representacao)) return { data: null, error: null, count };
      if (cardinalidade && (afetadas.length > 1 || (cardinalidade === "single" && afetadas.length !== 1))) {
        return erro(tabela, operacao, "PGRST116", `Cardinalidade inesperada em ${tabela}: ${afetadas.length}`);
      }
      const data = cardinalidade ? (afetadas.length ? projetar(afetadas[0]) : null) : afetadas.map(projetar);
      return { data, error: null, count };
    }

    const consulta = {
      select(campos = "*", args = {}) { colunas = campos; opcoes = args; representacao = true; return consulta; },
      insert(dados) { operacao = "insert"; payload = dados; return consulta; },
      update(dados) { operacao = "update"; payload = dados; return consulta; },
      eq(campo, valor) { filtros.push((linha) => IGUAL(linha[campo], valor)); return consulta; },
      is(campo, valor) { return consulta.eq(campo, valor); },
      in(campo, valores) { filtros.push((linha) => valores.includes(linha[campo])); return consulta; },
      lt(campo, valor) { filtros.push((linha) => linha[campo] != null && linha[campo] < valor); return consulta; },
      gte(campo, valor) { filtros.push((linha) => linha[campo] != null && linha[campo] >= valor); return consulta; },
      not(campo, comparador, valor) {
        if (comparador !== "is") throw new Error(`Comparador não implementado no Lab: ${comparador}`);
        filtros.push((linha) => !IGUAL(linha[campo], valor)); return consulta;
      },
      or(expressao) {
        const partes = expressao.split(",").map((parte) => {
          const match = parte.match(/^([a-z_]+)\.eq\.(.*)$/i);
          if (!match) throw new Error("Filtro OR não implementado no Lab");
          return match.slice(1);
        });
        filtros.push((linha) => partes.some(([campo, valor]) => String(linha[campo]) === valor));
        return consulta;
      },
      order(campo, { ascending = true } = {}) { ordenacoes.push({ campo, asc: ascending }); return consulta; },
      limit(n) { maximo = n; return consulta; },
      maybeSingle() { cardinalidade = "maybeSingle"; return consulta; },
      single() { cardinalidade = "single"; return consulta; },
      then(resolve, reject) { return (execucao ??= Promise.resolve().then(executar)).then(resolve, reject); },
    };
    return consulta;
  }

  return { tabelas, from };
}
