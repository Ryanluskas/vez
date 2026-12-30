/*
  ============================================================================
  CENTRAL INTELIGENTE DE OPORTUNIDADES (P0–P3)

  Prioridade explicável baseada EXCLUSIVAMENTE em ações, pendências e tempo
  de espera. Nunca utiliza vulnerabilidade emocional ou dificuldade financeira
  para priorizar vendas.
  ============================================================================
*/

export const NIVEIS_PRIORIDADE = Object.freeze({
  P0: { codigo: "P0", rotulo: "Urgente", ordem: 0 },
  P1: { codigo: "P1", rotulo: "Alta prioridade", ordem: 1 },
  P2: { codigo: "P2", rotulo: "Acompanhamento", ordem: 2 },
  P3: { codigo: "P3", rotulo: "Rotina", ordem: 3 },
});

export function classificarOportunidade(item = {}) {
  const {
    pediuHumano = false,
    divergenciaFinanceira = false,
    falhaCriticaEnvio = false,
    conflitoCpf = false,
    confirmouInteresse = false,
    propostaAguardandoConferencia = false,
    documentacaoCompleta = false,
    documentoPendente = false,
    solicitouRetorno = false,
    simulacaoRecente = false,
  } = item;

  if (pediuHumano) {
    return {
      prioridade: "P0",
      motivoPrioridade: "Cliente solicitou atendimento humano.",
      proximaAcao: "Assumir conversa e responder diretamente.",
    };
  }
  if (conflitoCpf) {
    return {
      prioridade: "P0",
      motivoPrioridade: "Possível mistura ou conflito de CPF entre registros.",
      proximaAcao: "Conferir titularidade antes de qualquer envio.",
    };
  }
  if (divergenciaFinanceira) {
    return {
      prioridade: "P0",
      motivoPrioridade: "Divergência financeira detectada nos valores da simulação.",
      proximaAcao: "Revisar cálculo determinístico 60/40 e retorno da Allana.",
    };
  }
  if (falhaCriticaEnvio) {
    return {
      prioridade: "P0",
      motivoPrioridade: "Falha crítica ou resultado incerto no envio ao WhatsApp.",
      proximaAcao: "Reconciliar status de entrega antes de reenviar.",
    };
  }
  if (propostaAguardandoConferencia) {
    return {
      prioridade: "P1",
      motivoPrioridade: "Proposta aguardando conferência do consultor.",
      proximaAcao: "Conferir condições e aprovar apresentação.",
    };
  }
  if (documentacaoCompleta) {
    return {
      prioridade: "P1",
      motivoPrioridade: "Documentação completa pronta para conferência/CRM.",
      proximaAcao: "Validar dossiê e preparar encaminhamento ao CoreSys.",
    };
  }
  if (confirmouInteresse) {
    return {
      prioridade: "P1",
      motivoPrioridade: "Cliente confirmou interesse em prosseguir.",
      proximaAcao: "Avançar com autorização/apresentação validada ou checklist.",
    };
  }
  if (simulacaoRecente) {
    return {
      prioridade: "P2",
      motivoPrioridade: "Simulação recebida recentemente da Allana.",
      proximaAcao: "Revisar resultado e preparar envio ao cliente.",
    };
  }
  if (documentoPendente) {
    return {
      prioridade: "P2",
      motivoPrioridade: "Documento pendente de envio pelo cliente.",
      proximaAcao: "Aguardar ou enviar orientação cordial de onde encontrar o arquivo.",
    };
  }
  if (solicitouRetorno) {
    return {
      prioridade: "P2",
      motivoPrioridade: "Cliente solicitou retorno posteriormente.",
      proximaAcao: "Agendar acompanhamento contextualizado no horário combinado.",
    };
  }
  return {
    prioridade: "P3",
    motivoPrioridade: "Conversa em acompanhamento de rotina.",
    proximaAcao: "Monitorar próxima interação sem pressionar.",
  };
}

export function montarFilaOportunidades(registros = [], agora = Date.now()) {
  const agoraMs = agora instanceof Date ? agora.getTime() : Number(agora);
  return registros
    .map((r) => {
      const cls = classificarOportunidade(r);
      const ultimaTs = r.ultimaMensagemEm ? Date.parse(r.ultimaMensagemEm) : null;
      const tempoEsperaMin =
        ultimaTs && Number.isFinite(ultimaTs)
          ? Math.max(0, Math.round((agoraMs - ultimaTs) / 60000))
          : Number(r.tempoEsperaMin) || 0;
      return {
        id: r.id || r.conversaId,
        conversaId: r.conversaId || r.id,
        nome: r.nome || null,
        cidade: r.cidade || "—",
        convenio: r.convenio || "—",
        numeroOrigem: r.numeroOrigem || "—",
        etapaComercial: r.etapaComercial || "RESPONDEU",
        tempoEsperaMin,
        ultimaMensagem: r.ultimaMensagem || "",
        prioridade: cls.prioridade,
        prioridadeOrdem: NIVEIS_PRIORIDADE[cls.prioridade].ordem,
        motivoPrioridade: cls.motivoPrioridade,
        proximaAcao: cls.proximaAcao,
        simulado: Boolean(r.simulado),
      };
    })
    .sort((a, b) => a.prioridadeOrdem - b.prioridadeOrdem || b.tempoEsperaMin - a.tempoEsperaMin);
}
