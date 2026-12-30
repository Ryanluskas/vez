/*
  ============================================================================
  PERSISTÊNCIA ATÔMICA E RECUPERAÇÃO PÓS-DESLIGAMENTO (PORTÁTIL WINDOWS/LINUX)

  - Nunca usa caminhos absolutos fixos: usa `VEZ_STATE_DIR` ou `<motor>/sessao`.
  - Gravação atômica (arquivo temporário + rename) evita corrupção se o PC
    desligar durante a escrita.
  - Preserva pausas manuais, estado das 4 instâncias, filas, eventos e lacunas.
  - Nunca reenvia mensagens com resultado_incerto nem dispara rajada de follow-ups.
  ============================================================================
*/

import fs from "node:fs";
import path from "node:path";

export function obterDiretorioEstado(dirExplicito = null) {
  if (dirExplicito) return path.resolve(dirExplicito);
  if (process.env.VEZ_STATE_DIR) return path.resolve(process.env.VEZ_STATE_DIR);
  return path.resolve(import.meta.dirname, "..", "..", "sessao");
}

export function lerJsonSeguro(caminho, fallback = null) {
  try {
    if (!fs.existsSync(caminho)) return fallback;
    return JSON.parse(fs.readFileSync(caminho, "utf8"));
  } catch {
    return fallback;
  }
}

export function gravarJsonAtomico(caminho, dados) {
  const dir = path.dirname(caminho);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${caminho}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(dados, null, 2), "utf8");
  fs.renameSync(tmp, caminho);
  return caminho;
}

function arquivoEstado(dir) {
  return path.join(obterDiretorioEstado(dir), "estado_operacional.json");
}

export function criarEstadoInicial() {
  return {
    versao: 1,
    execucaoAtual: {
      pid: null,
      startedAt: null,
      heartbeatAt: null,
      cleanShutdown: true,
    },
    ultimaExecucao: null,
    instancias: {},
    filasPendentes: {
      simulacoes: [],
      followups: [],
      documentos: [],
      mensagensPendentes: [],
    },
    lacunasSincronizacao: [],
    respostasManuaisDetectadas: [],
    incidentes: [],
    ultimoRelatorioRecuperacao: null,
  };
}

export function carregarEstadoOperacional(dir = null) {
  return {
    ...criarEstadoInicial(),
    ...(lerJsonSeguro(arquivoEstado(dir), {}) || {}),
  };
}

export function salvarEstadoOperacional(estado, dir = null) {
  return gravarJsonAtomico(arquivoEstado(dir), estado);
}

/**
 * Registra o início de uma nova execução e detecta se a anterior terminou de
 * forma inesperada (queda de energia, desligamento abrupto, crash).
 */
export function marcarInicioExecucao({ dir = null, pid = process.pid, agora = new Date() } = {}) {
  const anterior = carregarEstadoOperacional(dir);
  const agoraIso = agora instanceof Date ? agora.toISOString() : new Date(agora).toISOString();
  const prevExec = anterior.execucaoAtual;
  const desligamentoInesperado = Boolean(prevExec?.startedAt && prevExec?.cleanShutdown === false);
  const ultimoSinal = prevExec?.heartbeatAt || prevExec?.startedAt || null;
  const offlineMs =
    ultimoSinal && Number.isFinite(Date.parse(ultimoSinal))
      ? Math.max(0, Date.parse(agoraIso) - Date.parse(ultimoSinal))
      : 0;

  const novoEstado = {
    ...anterior,
    ultimaExecucao: prevExec?.startedAt
      ? {
          ...prevExec,
          endedDetectedAt: agoraIso,
          desligamentoInesperado,
          offlineMs,
        }
      : anterior.ultimaExecucao,
    execucaoAtual: {
      pid,
      startedAt: agoraIso,
      heartbeatAt: agoraIso,
      cleanShutdown: false,
    },
  };

  salvarEstadoOperacional(novoEstado, dir);
  return { estado: novoEstado, desligamentoInesperado, offlineMs, ultimoSinal };
}

export function atualizarHeartbeat({ dir = null, agora = new Date(), instancias = null, filas = null } = {}) {
  const atual = carregarEstadoOperacional(dir);
  const agoraIso = agora instanceof Date ? agora.toISOString() : new Date(agora).toISOString();
  const proximo = {
    ...atual,
    execucaoAtual: {
      ...atual.execucaoAtual,
      heartbeatAt: agoraIso,
      cleanShutdown: false,
    },
    instancias: instancias ? { ...atual.instancias, ...instancias } : atual.instancias,
    filasPendentes: filas ? { ...atual.filasPendentes, ...filas } : atual.filasPendentes,
  };
  salvarEstadoOperacional(proximo, dir);
  return proximo;
}

export function marcarEncerramentoLimpo({ dir = null, agora = new Date(), motivo = "sinal_encerramento" } = {}) {
  const atual = carregarEstadoOperacional(dir);
  const agoraIso = agora instanceof Date ? agora.toISOString() : new Date(agora).toISOString();
  const proximo = {
    ...atual,
    execucaoAtual: {
      ...atual.execucaoAtual,
      heartbeatAt: agoraIso,
      endedAt: agoraIso,
      motivoEncerramento: motivo,
      cleanShutdown: true,
    },
  };
  salvarEstadoOperacional(proximo, dir);
  return proximo;
}

const SEIS_HORAS_MS = 6 * 60 * 60 * 1000;
const QUINZE_MIN_MS = 15 * 60 * 1000;

/**
 * Executa o plano determinístico de recuperação após desligamento ou pausa.
 * Preserva segurança estrita: zero reenvio cego, zero rajada de follow-ups,
 * zero retomada automática de pausa manual ou conversa assumida pelo Ryan.
 */
export function executarPlanoRecuperacao({
  estadoAnterior = criarEstadoInicial(),
  pausaGlobalAtiva = false,
  mensagensProvedor = [],
  mensagensBanco = [],
  followupsAtrasados = [],
  conversasAssumidas = new Set(),
  operacoesEnvioIncertas = [],
  idsGeradosPeloVez = new Set(),
  agora = Date.now(),
  maxFollowupsPorJanela = 2,
  espacamentoFollowupMs = QUINZE_MIN_MS,
  limiteMensagemAntigaMs = SEIS_HORAS_MS,
} = {}) {
  const agoraMs = agora instanceof Date ? agora.getTime() : Number(agora);
  const ultimoSinal =
    estadoAnterior?.execucaoAtual?.heartbeatAt ||
    estadoAnterior?.ultimaExecucao?.heartbeatAt ||
    null;
  const offlineMs =
    ultimoSinal && Number.isFinite(Date.parse(ultimoSinal))
      ? Math.max(0, agoraMs - Date.parse(ultimoSinal))
      : 0;
  const desligamentoInesperado = Boolean(
    estadoAnterior?.execucaoAtual?.cleanShutdown === false ||
      estadoAnterior?.ultimaExecucao?.desligamentoInesperado === true
  );

  const idsBanco = new Set(mensagensBanco.map((m) => m.idWhatsapp || m.id_whatsapp).filter(Boolean));
  const idsVez = new Set(idsGeradosPeloVez);
  const assumidas = new Set(conversasAssumidas);

  const respostasManuaisDetectadas = [];
  const mensagensRetomaveis = [];
  const mensagensAntigasRevisao = [];
  const eventosDuplicadosIgnorados = [];

  for (const msg of mensagensProvedor) {
    const idMsg = msg.idWhatsapp || msg.id_whatsapp || msg.id;
    const convId = msg.conversaId || msg.id_conversa || msg.telefone;
    if (idMsg && idsBanco.has(idMsg)) {
      eventosDuplicadosIgnorados.push(idMsg);
      continue;
    }

    // Resposta manual enviada pelo Ryan enquanto o motor estava offline
    if (msg.fromMe === true && (!idMsg || !idsVez.has(idMsg))) {
      respostasManuaisDetectadas.push({
        conversaId: convId,
        idMensagem: idMsg || null,
        em: msg.timestamp ? new Date(msg.timestamp).toISOString() : null,
      });
      if (convId) assumidas.add(convId);
      continue;
    }

    if (msg.fromMe === true) continue;

    // Nunca retomar automaticamente conversa assumida manualmente
    if (convId && assumidas.has(convId)) {
      mensagensAntigasRevisao.push({
        conversaId: convId,
        idMensagem: idMsg || null,
        motivo: "conversa_assumida_pelo_ryan",
      });
      continue;
    }

    const ts = msg.timestamp ? Number(msg.timestamp) : agoraMs;
    const idadeMs = Math.max(0, agoraMs - ts);

    if (pausaGlobalAtiva) {
      mensagensAntigasRevisao.push({
        conversaId: convId,
        idMensagem: idMsg || null,
        motivo: "pausa_manual_global_ativa",
      });
    } else if (idadeMs > limiteMensagemAntigaMs) {
      // Mensagem antiga (ex: 8h ou 2 dias offline) vai para revisão humana, nunca resposta cega
      mensagensAntigasRevisao.push({
        conversaId: convId,
        idMensagem: idMsg || null,
        idadeHoras: Number((idadeMs / 3600000).toFixed(1)),
        motivo: "mensagem_antiga_descontextualizada",
      });
    } else {
      mensagensRetomaveis.push({
        conversaId: convId,
        idMensagem: idMsg || null,
        texto: msg.texto ?? "",
        idadeMinutos: Math.round(idadeMs / 60000),
      });
    }
  }

  // Envios em resultado_incerto ficam em quarentena (NUNCA reenvio cego!)
  const enviosEmQuarentena = operacoesEnvioIncertas.map((op) => ({
    id: op.id || op.request_id || "desconhecido",
    motivo: "resultado_incerto_requer_reconciliacao",
    reenvioAutomaticoBloqueado: true,
  }));

  // Follow-ups atrasados: nunca dispara tudo junto; escalona e respeita pausas/opt-out/assumidas
  const followupsAgendados = [];
  const followupsBloqueados = [];
  let slot = 0;

  for (const fu of followupsAtrasados) {
    if (pausaGlobalAtiva) {
      followupsBloqueados.push({ id: fu.id, motivo: "pausa_manual_global_ativa" });
      continue;
    }
    if (fu.optOut || fu.recusado) {
      followupsBloqueados.push({ id: fu.id, motivo: "opt_out_ou_recusa" });
      continue;
    }
    if (fu.conversaId && assumidas.has(fu.conversaId)) {
      followupsBloqueados.push({ id: fu.id, motivo: "conversa_assumida_pelo_ryan" });
      continue;
    }
    const atrasoLote = Math.floor(slot / Math.max(1, maxFollowupsPorJanela));
    const agendarEm = new Date(agoraMs + atrasoLote * espacamentoFollowupMs).toISOString();
    followupsAgendados.push({
      id: fu.id,
      conversaId: fu.conversaId,
      agendarEm,
      lote: atrasoLote + 1,
    });
    slot++;
  }

  // Lacunas de sincronização são registradas quando houve desligamento/offline relevante
  const lacunasSincronizacao = [];
  if (desligamentoInesperado || offlineMs > 5 * 60 * 1000) {
    lacunasSincronizacao.push({
      inicio: ultimoSinal,
      fim: new Date(agoraMs).toISOString(),
      duracaoMinutos: Math.round(offlineMs / 60000),
      motivo: desligamentoInesperado ? "encerramento_inesperado" : "periodo_offline",
      acaoRecomendada: "Revisar histórico recente das instâncias no painel — provedor pode não reter todas as mensagens.",
    });
  }

  return {
    geradoEm: new Date(agoraMs).toISOString(),
    desligamentoInesperado,
    offlineMs,
    offlineHoras: Number((offlineMs / 3600000).toFixed(2)),
    pausaGlobalPreservada: Boolean(pausaGlobalAtiva),
    conversasBloqueadasPorIntervencaoManual: [...assumidas],
    respostasManuaisDetectadas,
    mensagensRetomaveis,
    mensagensAntigasRevisao,
    eventosDuplicadosIgnorados,
    enviosEmQuarentena,
    followupsAgendados,
    followupsBloqueados,
    lacunasSincronizacao,
    avisoSincronizacao:
      "O WhatsApp pode não reter todas as mensagens durante períodos offline. Lacunas detectadas foram encaminhadas para revisão.",
  };
}
