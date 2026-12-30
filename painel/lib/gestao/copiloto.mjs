/*
  ============================================================================
  COPILOTO INTERNO DO RYAN (EXCLUSIVAMENTE SOMENTE LEITURA)

  Regras invioláveis:
  - ZERO SQL arbitrário.
  - ZERO alteração financeira autônoma.
  - ZERO envio de mensagens externas sem confirmação explícita.
  - Responde com dados estruturados reais ou avisa honestamente quando não
    há dados suficientes, sempre retornando links clicáveis.
  ============================================================================
*/

const BLOQUEIO_SQL_RX = /\b(?:drop\s+table|delete\s+from|truncate|update\s+public\.|insert\s+into|alter\s+table|select\s+\*\s+from)\b/i;
const BLOQUEIO_ENVIO_RX = /\b(?:manda|envia|dispara|enviar)\s+(?:mensagem|zap|whatsapp|proposta|audio)\s+(?:pro|para|pra)\b/i;
const BLOQUEIO_FINANCEIRO_RX = /\b(?:altera|muda|aprova|edita)\s+(?:(?:o|a)\s+)?(?:valor|taxa|comissao|parcela|ps)\b/i;

export const FERRAMENTAS_COPILOTO = [
  "listarAguardandoResposta",
  "listarProntasCrm",
  "listarFaltaUmDocumento",
  "contarSimulacoesHoje",
  "rankingCidades",
  "statusMeta",
  "listarProblemasQualidade",
  "listarRetornosHoje",
  "listarSimulacoesDemorando",
  "rankingNumeros",
  "motivosPerdas",
  "resumoManha",
  "prioridadesAgora",
];

function brl(n) {
  return `R$ ${(Number(n) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function responderCopiloto(pergunta, contexto = {}) {
  const p = String(pergunta ?? "").trim();
  const norm = p.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

  // Guardrails de segurança (read-only estrito)
  if (BLOQUEIO_SQL_RX.test(p)) {
    return {
      acaoBloqueada: true,
      ferramenta: null,
      resposta: "Bloqueado por segurança: o Copiloto Vez não executa SQL arbitrário. Use as perguntas operacionais padrão.",
      links: [],
    };
  }
  if (BLOQUEIO_ENVIO_RX.test(norm)) {
    return {
      acaoBloqueada: true,
      ferramenta: null,
      resposta: "Bloqueado por segurança: não envio mensagens externas pelo Copiloto sem sua confirmação explícita na tela de Atendimento.",
      links: [{ rotulo: "Abrir Atendimento", href: "/conversas" }],
    };
  }
  if (BLOQUEIO_FINANCEIRO_RX.test(norm)) {
    return {
      acaoBloqueada: true,
      ferramenta: null,
      resposta: "Bloqueado por segurança: o Copiloto não realiza alterações financeiras autônomas. Confira valores em Simulações ou Metas.",
      links: [{ rotulo: "Abrir Simulações", href: "/simulacoes" }],
    };
  }

  const dados = {
    aguardando: contexto.aguardandoResposta ?? [],
    prontasCrm: contexto.prontasCrm ?? [],
    faltaUmDoc: contexto.faltaUmDocumento ?? [],
    simulacoesHoje: Number(contexto.simulacoesHoje ?? 0),
    cidades: contexto.rankingCidades ?? [],
    metas: contexto.metas ?? null,
    problemasQualidade: contexto.problemasQualidade ?? [],
    retornosHoje: contexto.retornosHoje ?? [],
    simulacoesDemorando: contexto.simulacoesDemorando ?? [],
    numeros: contexto.rankingNumeros ?? [],
    motivosPerdas: contexto.motivosPerdas ?? [],
    resumoManha: contexto.resumoManha ?? null,
    oportunidades: contexto.oportunidades ?? [],
    simulado: Boolean(contexto.simulado),
  };

  if (/aguardando.*resposta|esperando.*resposta/.test(norm)) {
    return {
      acaoBloqueada: false,
      ferramenta: "listarAguardandoResposta",
      resposta: dados.aguardando.length
        ? `${dados.aguardando.length} cliente(s) aguardando sua resposta: ${dados.aguardando.slice(0, 5).map((c) => c.nome || "Sem nome").join(", ")}.`
        : "Nenhum cliente aguardando sua resposta no momento.",
      links: [{ rotulo: "Ver Oportunidades", href: "/oportunidades" }, { rotulo: "Abrir Fila", href: "/fila" }],
    };
  }
  if (/pront[ao]s?.*crm/.test(norm)) {
    return {
      acaoBloqueada: false,
      ferramenta: "listarProntasCrm",
      resposta: dados.prontasCrm.length
        ? `${dados.prontasCrm.length} proposta(s) pronta(s) para conferência/CRM: ${dados.prontasCrm.slice(0, 5).map((c) => c.nome || "Operação").join(", ")}.`
        : "Nenhuma proposta pronta para o CRM ainda.",
      links: [{ rotulo: "Clientes para o CRM", href: "/clientes-para-crm" }],
    };
  }
  if (/apenas um documento|falta.*um doc|1 doc/.test(norm)) {
    return {
      acaoBloqueada: false,
      ferramenta: "listarFaltaUmDocumento",
      resposta: dados.faltaUmDoc.length
        ? `${dados.faltaUmDoc.length} cliente(s) precisando de apenas um documento.`
        : "Não há clientes registrados com exatamente um documento pendente.",
      links: [{ rotulo: "Abrir Documentação", href: "/documentacao" }],
    };
  }
  if (/simulac.*hoje|quantas simulac/.test(norm)) {
    return {
      acaoBloqueada: false,
      ferramenta: "contarSimulacoesHoje",
      resposta: `Hoje foram registradas ${dados.simulacoesHoje} simulação(ões).`,
      links: [{ rotulo: "Ver Simulações", href: "/simulacoes" }],
    };
  }
  if (/cidade.*melhor|melhor cidade/.test(norm)) {
    const top = dados.cidades[0];
    return {
      acaoBloqueada: false,
      ferramenta: "rankingCidades",
      resposta: top
        ? `Cidade líder: ${top.chave} (PS confirmada ${brl(top.psConfirmada)}, taxa de resposta ${top.taxaRespostaPct}%). ${top.avisoEstatistico}`
        : "Ainda não há dados suficientes por cidade para montar um ranking.",
      links: [{ rotulo: "Abrir Desempenho", href: "/desempenho" }],
    };
  }
  if (/meta|quanto falta/.test(norm)) {
    if (!dados.metas) {
      return {
        acaoBloqueada: false,
        ferramenta: "statusMeta",
        resposta: "Dados da meta ainda não foram carregados.",
        links: [{ rotulo: "Abrir Metas", href: "/metas" }],
      };
    }
    return {
      acaoBloqueada: false,
      ferramenta: "statusMeta",
      resposta: `Confirmado: ${brl(dados.metas.confirmado.psConfirmada)} (${dados.metas.confirmado.percentualAtingido}%). Faltam ${brl(dados.metas.estimado.valorRestante)} — meta diária estimada de ${brl(dados.metas.estimado.metaDiariaAtualizada)} em ${dados.metas.estimado.diasUteisRestantes} dias úteis.`,
      links: [{ rotulo: "Abrir Simulador de Metas", href: "/metas" }],
    };
  }
  if (/problema|qualidade|falha/.test(norm)) {
    return {
      acaoBloqueada: false,
      ferramenta: "listarProblemasQualidade",
      resposta: dados.problemasQualidade.length
        ? `${dados.problemasQualidade.length} atendimento(s) com alerta de qualidade para revisão.`
        : "Nenhum alerta de qualidade aberto no momento.",
      links: [{ rotulo: "Abrir Qualidade", href: "/qualidade" }],
    };
  }
  if (/retorno.*hoje|solicitaram retorno/.test(norm)) {
    return {
      acaoBloqueada: false,
      ferramenta: "listarRetornosHoje",
      resposta: dados.retornosHoje.length
        ? `${dados.retornosHoje.length} cliente(s) com retorno previsto para hoje.`
        : "Nenhum retorno agendado para hoje.",
      links: [{ rotulo: "Abrir Follow-ups", href: "/followups" }],
    };
  }
  if (/demorando|atrasad/.test(norm)) {
    return {
      acaoBloqueada: false,
      ferramenta: "listarSimulacoesDemorando",
      resposta: dados.simulacoesDemorando.length
        ? `${dados.simulacoesDemorando.length} simulação(ões) acima do tempo esperado.`
        : "Nenhuma simulação atrasada no momento.",
      links: [{ rotulo: "Ver Simulações", href: "/simulacoes" }],
    };
  }
  if (/numero.*convers|qual numero/.test(norm)) {
    const top = dados.numeros[0];
    return {
      acaoBloqueada: false,
      ferramenta: "rankingNumeros",
      resposta: top
        ? `Número com mais conversões: ${top.chave} (${top.vendasConfirmadas} venda(s)). ${top.avisoEstatistico}`
        : "Ainda não há conversões suficientes por número.",
      links: [{ rotulo: "Abrir Desempenho", href: "/desempenho" }],
    };
  }
  if (/motivo.*perda|vendas perdidas/.test(norm)) {
    return {
      acaoBloqueada: false,
      ferramenta: "motivosPerdas",
      resposta: dados.motivosPerdas.length
        ? `Principais motivos registrados: ${dados.motivosPerdas.map((m) => `${m.motivo} (${m.qtd})`).join(", ")}.`
        : "Nenhum motivo de perda registrado no período.",
      links: [{ rotulo: "Abrir Auditoria", href: "/atividade" }],
    };
  }
  if (/manha|resumo/.test(norm)) {
    const r = dados.resumoManha;
    return {
      acaoBloqueada: false,
      ferramenta: "resumoManha",
      resposta: r
        ? `Resumo da manhã (${r.data}): ${r.clientesAtendidos} atendido(s), ${r.novasRespostas} resposta(s), ${r.simulacoesPositivas} simulação(ões) positiva(s), ${r.propostasProntasCrm} pronta(s) para CRM e ${r.clientesAguardandoRetornoHumano} aguardando você.`
        : "Ainda não há resumo da manhã gerado hoje.",
      links: [{ rotulo: "Abrir Visão Geral", href: "/visao-geral" }],
    };
  }

  // Padrão: "O que preciso resolver agora?"
  const p0 = dados.oportunidades.filter((o) => o.prioridade === "P0").length;
  const p1 = dados.oportunidades.filter((o) => o.prioridade === "P1").length;
  return {
    acaoBloqueada: false,
    ferramenta: "prioridadesAgora",
    resposta: p0 + p1 > 0
      ? `Prioridades agora: ${p0} urgente(s) (P0) e ${p1} de alta prioridade (P1). Comece pelos itens P0 em Oportunidades.`
      : "Sem itens P0 ou P1 pendentes agora. Você pode revisar campanhas ou metas.",
    links: [{ rotulo: "Abrir Oportunidades", href: "/oportunidades" }, { rotulo: "Abrir Visão Geral", href: "/visao-geral" }],
  };
}
