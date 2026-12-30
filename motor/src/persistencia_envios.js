import crypto from "node:crypto";
import { log } from "./log.js";

/*
  ============================================================================
  MÁQUINA DE ESTADOS PERSISTENTE DE ENVIOS E RECONCILIAÇÃO (MISSÃO 02.3)

  Elimina o risco de reenvio automático após reboot, timeout, queda de banco
  ou concorrência entre múltiplos processos/instâncias.

  Estados oficiais da operação de envio:
    - pendente
    - reservado
    - enviando
    - confirmado
    - resultado_incerto
    - falhou_definitivamente
    - reconciliado

  Princípios de Sistemas Distribuídos aplicados:
    1. Write-Ahead Intent: antes de qualquer chamada externa ao gateway
       (WAHA ou Evolution), a intenção é persistida no banco (`reservado` -> `enviando`).
    2. Fail-Closed sob incerteza: timeout, queda de processo após reserva/envio
       ou falha de persistência pós-disparo bloqueiam a operação em
       `resultado_incerto` até reconciliação.
    3. Reconciliação Conservadora: a ausência de confirmação no gateway NUNCA
       é interpretada como "não enviado". Operações sem prova positiva de
       entrega permanecem bloqueadas aguardando revisão humana.
    4. Independência de Gateway: o bloqueio é vinculado à operação lógica
       (`rascunho:<id>`, `followup:<id>`, `direto:<chatId>:<hash>`), impedindo
       que um rollback de WAHA para Evolution reenvie operações incertas.
  ============================================================================
*/

export const ESTADOS_ENVIO = Object.freeze({
  PENDENTE: "pendente",
  RESERVADO: "reservado",
  ENVIANDO: "enviando",
  ENVIADO: "enviado",
  CONFIRMADO: "confirmado",
  RESULTADO_INCERTO: "resultado_incerto",
  FALHOU_DEFINITIVAMENTE: "falhou_definitivamente",
  CANCELADO: "cancelado",
  AGUARDANDO_REVISAO: "aguardando_revisao",
  RECONCILIADO: "reconciliado",
});

export const ORIGENS_MENSAGEM = Object.freeze({
  RYAN_HUMANO: "RYAN_HUMANO",
  VEZ_AUTOMATICO: "VEZ_AUTOMATICO",
  VEZ_APROVADO: "VEZ_APROVADO",
  BOT_MASTER: "BOT_MASTER",
  ALLANA: "ALLANA",
  CLIENTE: "CLIENTE",
  OUTRO_NUMERO_INTERNO: "OUTRO_NUMERO_INTERNO",
  EVENTO_DE_SISTEMA: "EVENTO_DE_SISTEMA",
  DESCONHECIDO: "DESCONHECIDO",
});

export const ESTADOS_ENVIO_VALIDOS = new Set(Object.values(ESTADOS_ENVIO));

export const ESTADOS_BLOQUEANTES_REENVIO = new Set([
  ESTADOS_ENVIO.RESERVADO,
  ESTADOS_ENVIO.ENVIANDO,
  ESTADOS_ENVIO.ENVIADO,
  ESTADOS_ENVIO.CONFIRMADO,
  ESTADOS_ENVIO.RESULTADO_INCERTO,
  ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE,
  ESTADOS_ENVIO.CANCELADO,
  ESTADOS_ENVIO.AGUARDANDO_REVISAO,
  ESTADOS_ENVIO.RECONCILIADO,
]);

// Trava atômica intra-processo complementar ao banco para corridas no mesmo tick (Promise.all)
const locksTransacionaisEmCurso = new Set();

// Tempo limite de validade da lease/reserva de um worker ativo (Missão 02.7 / BL-02)
export const LEASE_OPERACAO_ENVIO_MS = 60 * 1000;

// Quarentena de emergência para o caso extremo em que o gateway já foi chamado
// e o banco de dados cai exatamente no instante de gravar o resultado pós-envio.
const quarentenaEmergenciaPosDisparo = new Map();

export function calcularHashTextoEnvio(texto) {
  return crypto
    .createHash("sha256")
    .update(String(texto ?? "").trim())
    .digest("hex");
}

export function normalizarDestinoEnvio(destino) {
  const limpo = String(destino ?? "").trim();
  if (!limpo) return "";
  if (limpo.endsWith("@c.us") || limpo.endsWith("@g.us") || limpo.endsWith("@lid")) {
    return limpo;
  }
  const digitos = limpo.replace(/@.*$/, "").replace(/\D/g, "");
  return digitos ? `${digitos}@c.us` : limpo;
}

/**
 * Gera chave única determinística por operação lógica.
 * Evita criar registros duplicados para a mesma operação lógica.
 */
export function gerarChaveOperacaoEnvio({
  tipoOrigem = "manual",
  idOrigem = null,
  destino = "",
  texto = "",
}) {
  if (
    idOrigem &&
    (tipoOrigem === "rascunho" ||
      tipoOrigem === "followup" ||
      tipoOrigem === "dossie" ||
      tipoOrigem === "allana" ||
      tipoOrigem === "audio")
  ) {
    return `${tipoOrigem}:${String(idOrigem).trim()}`;
  }
  const destNorm = normalizarDestinoEnvio(destino);
  const hashTxt = calcularHashTextoEnvio(texto).slice(0, 24);
  return `${tipoOrigem}:${destNorm}:${hashTxt}`;
}

function tabelaOrigemPorTipo(tipoOrigem) {
  if (tipoOrigem === "rascunho") return "rascunhos";
  if (tipoOrigem === "followup") return "solicitacoes_followup";
  if (tipoOrigem === "allana") return null;
  return null;
}

function acessarTabelaOperacoesEnvio(supabase) {
  if (!supabase || typeof supabase.from !== "function") return null;
  try {
    const q = supabase.from("operacoes_envio");
    if (
      !q ||
      typeof q.select !== "function" ||
      typeof q.insert !== "function" ||
      typeof q.update !== "function"
    ) {
      return null;
    }
    return q;
  } catch (err) {
    if (String(err?.message || "").toLowerCase().includes("tabela desconhecida")) {
      return null;
    }
    throw err;
  }
}

async function executarComFallbackJsonb(executarComPayload, payloadBase, campoJsonb = "historico_estados") {
  const res = await executarComPayload(payloadBase);
  if (
    res?.error &&
    /invalid input syntax for type json/i.test(String(res.error.message || "")) &&
    payloadBase &&
    campoJsonb in payloadBase &&
    typeof payloadBase[campoJsonb] !== "string"
  ) {
    const payloadStringificado = {
      ...payloadBase,
      [campoJsonb]: JSON.stringify(payloadBase[campoJsonb]),
    };
    return executarComPayload(payloadStringificado);
  }
  return res;
}

function extrairHistoricoArray(valor) {
  if (Array.isArray(valor)) return valor;
  if (typeof valor === "string" && valor.trim().startsWith("[")) {
    try {
      const parsed = JSON.parse(valor);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return [];
}

/**
 * Sincroniza as colunas de estado na tabela de origem (`rascunhos` ou `solicitacoes_followup`).
 * Propaga erros reais de queda de banco, ignorando apenas ausência de coluna pré-Migration 28 (PGRST204).
 */
async function atualizarEstadoNaTabelaOrigem(supabase, tipoOrigem, idOrigem, campos) {
  const tabela = tabelaOrigemPorTipo(tipoOrigem);
  if (!supabase || !tabela || !idOrigem) return;

  let res;
  try {
    res = await supabase.from(tabela).update(campos).eq("id", idOrigem);
  } catch (err) {
    if (String(err?.message || "").toLowerCase().includes("tabela desconhecida")) {
      return;
    }
    throw err;
  }

  if (res?.error) {
    if (String(res.error.code || "") === "PGRST204") {
      return;
    }
    throw new Error(`Falha de banco ao atualizar ${tabela}: ${res.error.message}`);
  }
}

/**
 * Consulta se já existe mensagem confirmada com id_whatsapp/id_mensagem_whatsapp
 * correspondente ao identificador inequívoco da operação.
 * Regra Crítica da Missão 02.5: NUNCA correlaciona apenas por texto idêntico
 * ou janela de tempo, pois follow-ups idênticos ou mensagens antigas
 * causariam falsos positivos e sobrescrita de cancelamentos legítimos.
 */
async function buscarEvidenciaEmMensagens(supabase, { idConversa, idMensagemExterno = null, chaveOperacao = null }) {
  if (!supabase || !idConversa || (!idMensagemExterno && !chaveOperacao)) return null;
  try {
    let q = supabase
      .from("mensagens")
      .select("id, id_whatsapp, id_mensagem_whatsapp, status_entrega, texto, direcao, criado_em")
      .eq("id_conversa", idConversa)
      .eq("direcao", "enviada");

    if (idMensagemExterno) {
      q = q.or(`id_whatsapp.eq.${idMensagemExterno},id_mensagem_whatsapp.eq.${idMensagemExterno}`);
    }

    const { data, error } = await q;
    if (error || !Array.isArray(data) || !data.length) return null;

    const confirmada = data.find(
      (m) =>
        (m.id_whatsapp || m.id_mensagem_whatsapp) &&
        ["enviado", "entregue", "lido"].includes(m.status_entrega)
    );
    if (confirmada) {
      return {
        tipo: "confirmado",
        idMensagemExterno: confirmada.id_whatsapp || confirmada.id_mensagem_whatsapp,
        mensagem: confirmada,
      };
    }

    const incerta = data.find((m) => m.status_entrega === "incerto");
    if (incerta) {
      return {
        tipo: "resultado_incerto",
        idMensagemExterno: null,
        mensagem: incerta,
      };
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Busca uma operação existente em `operacoes_envio` pela `chave_operacao`.
 */
export async function obterOperacaoEnvio(supabase, { chaveOperacao, userId = null }) {
  if (!supabase || !chaveOperacao) return null;
  const tabela = acessarTabelaOperacoesEnvio(supabase);
  if (!tabela) return null;

  let query = tabela.select("*").eq("chave_operacao", chaveOperacao);

  if (userId) {
    query = query.eq("user_id", userId);
  }

  const { data, error } = await query.maybeSingle();
  if (error) {
    throw new Error(`Falha ao consultar operacoes_envio: ${error.message}`);
  }
  return data || null;
}

/**
 * Registra e reserva de forma persistente a intenção de envio ANTES de chamar o gateway.
 *
 * Regras de segurança:
 * 1. Se a operação já estiver em `resultado_incerto`, `confirmado` ou `reconciliado`,
 *    bloqueia imediatamente sem tocar no gateway.
 * 2. Se a operação estava em `reservado` ou `enviando` de uma execução anterior
 *    interrompida (ex: crash ou reinício do processo entre reserva e confirmação),
 *    converte imediatamente para `resultado_incerto` e bloqueia o reenvio até reconciliação.
 * 3. Se outro worker concorrente estiver reservando/enviando a mesma operação no mesmo
 *    instante, bloqueia por concorrência.
 * 4. Se o banco de dados falhar ao gravar a reserva, falha fechado (fail-closed) antes
 *    de chamar o gateway.
 */
export async function reservarIntencaoEnvio({
  supabase,
  userId = null,
  workerId = null,
  tipoOrigem = "manual",
  idOrigem = null,
  idConversa = null,
  idConexao = null,
  gateway = null,
  destino,
  texto,
  estadoOrigemAtual = null,
  erroOrigemAtual = null,
  enviadoEmOrigem = null,
  tipoMensagem = "texto",
  origemAutoria = null,
  idMensagemEntrada = null,
  correlationId = null,
  audioId = null,
  finalidadeComercial = null,
}) {
  const idWorker =
    workerId ||
    process.env.VEZ_WORKER_ID ||
    `pid_${typeof process !== "undefined" ? process.pid : "0"}`;
  const gatewayEfetivo =
    (gateway || process.env.WHATSAPP_PROVEDOR || process.env.VEZ_GATEWAY || "evolution")
      .toLowerCase()
      .trim();
  const destinoNorm = normalizarDestinoEnvio(destino);
  const textoLimpo = String(texto ?? "").trim();
  const textoHash = calcularHashTextoEnvio(textoLimpo);
  const chaveOperacao = gerarChaveOperacaoEnvio({
    tipoOrigem,
    idOrigem,
    destino: destinoNorm,
    texto: textoLimpo,
  });

  // 0. Verifica quarentena de emergência pós-disparo (caso o banco tenha caído durante envio anterior)
  if (quarentenaEmergenciaPosDisparo.has(chaveOperacao)) {
    const infoEmergencia = quarentenaEmergenciaPosDisparo.get(chaveOperacao);
    // Tenta persistir o estado pendente de emergência no banco agora
    if (supabase) {
      await persistirEstadoOperacao(supabase, {
        chaveOperacao,
        userId,
        estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
        ultimoErro: infoEmergencia.erro || "Queda de banco durante envio anterior; resultado incerto.",
        requerRevisaoHumana: true,
        tipoOrigem,
        idOrigem,
      }).catch(() => {});
    }
    return {
      permitido: false,
      bloqueado: true,
      resultadoIncerto: true,
      bloqueadoPorIncerteza: true,
      chaveOperacao,
      estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
      motivo: "quarentena_emergencia_pos_disparo",
    };
  }

  // 1. Trava de concorrência atômica para chamadas simultâneas (Promise.all)
  const lockKey = `${userId || "global"}::${chaveOperacao}`;
  if (locksTransacionaisEmCurso.has(lockKey)) {
    return {
      permitido: false,
      bloqueado: true,
      concorrencia: true,
      chaveOperacao,
      estado: ESTADOS_ENVIO.RESERVADO,
      motivo: "concorrencia_simultanea_detectada",
    };
  }

  locksTransacionaisEmCurso.add(lockKey);

  try {
    const agora = new Date().toISOString();

    // 2. Verifica estado já presente no próprio registro de origem (rascunho / followup)
    if (enviadoEmOrigem) {
      return {
        permitido: false,
        bloqueado: true,
        chaveOperacao,
        estado: ESTADOS_ENVIO.CONFIRMADO,
        motivo: "ja_enviado_na_origem",
      };
    }

    if (
      estadoOrigemAtual === ESTADOS_ENVIO.RESULTADO_INCERTO ||
      String(erroOrigemAtual || "").includes("[RESULTADO_INCERTO]")
    ) {
      return {
        permitido: false,
        bloqueado: true,
        resultadoIncerto: true,
        bloqueadoPorIncerteza: true,
        chaveOperacao,
        estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
        motivo: "origem_marcada_resultado_incerto",
      };
    }

    if (
      estadoOrigemAtual === ESTADOS_ENVIO.CONFIRMADO ||
      estadoOrigemAtual === ESTADOS_ENVIO.RECONCILIADO ||
      estadoOrigemAtual === ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE
    ) {
      return {
        permitido: false,
        bloqueado: true,
        chaveOperacao,
        estado: estadoOrigemAtual,
        motivo: `origem_em_estado_${estadoOrigemAtual}`,
      };
    }

    if (
      estadoOrigemAtual === ESTADOS_ENVIO.RESERVADO ||
      estadoOrigemAtual === ESTADOS_ENVIO.ENVIANDO
    ) {
      // Verifica se a reserva no banco ainda é válida (lease ativa de worker concorrente)
      const opExistente = await obterOperacaoEnvio(supabase, { chaveOperacao, userId });
      const tsRef = opExistente?.reservado_em || opExistente?.enviando_em || opExistente?.atualizado_em;
      const idadeMs = tsRef ? Date.now() - new Date(tsRef).getTime() : 0;

      if (
        opExistente?.estado === ESTADOS_ENVIO.RESERVADO &&
        idadeMs < LEASE_OPERACAO_ENVIO_MS &&
        opExistente?.worker_id &&
        opExistente.worker_id !== idWorker
      ) {
        // Outro worker está ativamente processando; não classifica como órfão nem converte prematuramente para incerteza
        return {
          permitido: false,
          bloqueado: true,
          concorrencia: true,
          chaveOperacao,
          estado: estadoOrigemAtual,
          motivo: "operacao_ativa_em_outro_worker",
        };
      }

      await persistirEstadoOperacao(supabase, {
        chaveOperacao,
        userId,
        estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
        ultimoErro: `Origem encontrada em '${estadoOrigemAtual}' com lease expirada; convertida para resultado_incerto até reconciliação.`,
        requerRevisaoHumana: true,
        tipoOrigem,
        idOrigem,
      });
      return {
        permitido: false,
        bloqueado: true,
        resultadoIncerto: true,
        bloqueadoPorIncerteza: true,
        chaveOperacao,
        estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
        motivo: "origem_interrompida_em_voo",
      };
    }

    // 3. Consulta registro persistente em `operacoes_envio`
    const existente = await obterOperacaoEnvio(supabase, { chaveOperacao, userId });

    if (existente) {
      if (
        existente.estado === ESTADOS_ENVIO.CONFIRMADO ||
        existente.estado === ESTADOS_ENVIO.RECONCILIADO
      ) {
        return {
          permitido: false,
          bloqueado: true,
          chaveOperacao,
          estado: existente.estado,
          operacao: existente,
          motivo: "operacao_ja_confirmada_ou_reconciliada",
        };
      }

      if (existente.estado === ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE) {
        return {
          permitido: false,
          bloqueado: true,
          chaveOperacao,
          estado: ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE,
          operacao: existente,
          motivo: "operacao_falhou_definitivamente",
        };
      }

      if (existente.estado === ESTADOS_ENVIO.RESULTADO_INCERTO) {
        return {
          permitido: false,
          bloqueado: true,
          resultadoIncerto: true,
          bloqueadoPorIncerteza: true,
          chaveOperacao,
          estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
          operacao: existente,
          motivo: "operacao_em_resultado_incerto",
        };
      }

      // Se estava em `reservado` ou `enviando`:
      // - Se for outro worker com lease ativa em paralelo, NUNCA degrada para incerteza nem sobrescreve!
      // - Só converte para `resultado_incerto` se a lease estiver comprovadamente vencida (> LEASE_OPERACAO_ENVIO_MS).
      if (
        existente.estado === ESTADOS_ENVIO.RESERVADO ||
        existente.estado === ESTADOS_ENVIO.ENVIANDO
      ) {
        const outroWorkerOuReinicio = existente.worker_id !== idWorker;
        const tsRef = existente.reservado_em || existente.enviando_em || existente.atualizado_em;
        const idadeMs = tsRef ? Date.now() - new Date(tsRef).getTime() : 0;

        if (
          existente.estado === ESTADOS_ENVIO.RESERVADO &&
          outroWorkerOuReinicio &&
          idadeMs < LEASE_OPERACAO_ENVIO_MS
        ) {
          // Outro worker está com lease ativa em pré-voo (reservado); respeita e não degrada
          return {
            permitido: false,
            bloqueado: true,
            concorrencia: true,
            chaveOperacao,
            estado: existente.estado,
            operacao: existente,
            motivo: "operacao_ativa_em_outro_worker",
          };
        }

        const motivoIncerteza = outroWorkerOuReinicio
          ? `Operação encontrada em '${existente.estado}' de outro worker/processo expirado (${existente.worker_id}). Convertida para resultado_incerto até reconciliação.`
          : `Operação interrompida em '${existente.estado}' no worker ${idWorker}. Convertida para resultado_incerto até reconciliação.`;

        await persistirEstadoOperacao(supabase, {
          chaveOperacao,
          userId,
          estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
          ultimoErro: motivoIncerteza,
          requerRevisaoHumana: true,
          tipoOrigem,
          idOrigem,
          existente,
        });

        return {
          permitido: false,
          bloqueado: true,
          resultadoIncerto: true,
          bloqueadoPorIncerteza: true,
          concorrencia: outroWorkerOuReinicio,
          chaveOperacao,
          estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
          motivo: "processo_interrompido_ou_concorrente_em_voo",
        };
      }
    }

    // 4. Verifica evidência prévia na tabela `mensagens` (ex: registro 'incerto' ou 'enviado' prévio)
    const evidenciaMsg = await buscarEvidenciaEmMensagens(supabase, {
      idConversa,
      texto: textoLimpo,
    });

    if (evidenciaMsg?.tipo === "resultado_incerto") {
      await garantirRegistroOperacaoIncerta(supabase, {
        chaveOperacao,
        userId,
        idConversa,
        idConexao,
        gateway: gatewayEfetivo,
        tipoOrigem,
        idOrigem,
        destino: destinoNorm,
        textoHash,
        textoLimpo,
        idWorker,
        motivo: "Mensagem com status_entrega='incerto' já existente no banco antes desta tentativa.",
      });
      return {
        permitido: false,
        bloqueado: true,
        resultadoIncerto: true,
        bloqueadoPorIncerteza: true,
        chaveOperacao,
        estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
        motivo: "evidencia_incerta_em_mensagens",
      };
    }

    if (evidenciaMsg?.tipo === "confirmado" && (tipoOrigem === "rascunho" || tipoOrigem === "followup")) {
      return {
        permitido: false,
        bloqueado: true,
        chaveOperacao,
        estado: ESTADOS_ENVIO.CONFIRMADO,
        idMensagemExterno: evidenciaMsg.idMensagemExterno,
        motivo: "evidencia_confirmada_em_mensagens",
      };
    }

    // 5. Persiste a reserva (`reservado`) no banco antes do envio com fencing token único e prova de linha afetada
    const tokenWorker = `${idWorker}#${crypto.randomUUID().slice(0, 8)}`;

    if (supabase) {
      const novaTentativa = Number(existente?.tentativas ?? 0) + 1;
      const historicoAnterior = extrairHistoricoArray(existente?.historico_estados);
      const novoHistorico = [
        ...historicoAnterior,
        {
          de: existente?.estado ?? null,
          para: ESTADOS_ENVIO.RESERVADO,
          worker_id: tokenWorker,
          em: agora,
        },
      ];

      const tabelaOp = acessarTabelaOperacoesEnvio(supabase);
      if (tabelaOp) {
        if (!existente) {
          const payloadInsert = {
            user_id: userId,
            id_conversa: idConversa,
            chave_operacao: chaveOperacao,
            tipo_origem: tipoOrigem,
            id_origem: String(idOrigem || chaveOperacao),
            gateway: gatewayEfetivo,
            id_conexao: idConexao ? String(idConexao) : null,
            destino: destinoNorm,
            texto_hash: textoHash,
            texto_envio: textoLimpo,
            estado: ESTADOS_ENVIO.RESERVADO,
            worker_id: tokenWorker,
            tentativas: novaTentativa,
            reservado_em: agora,
            historico_estados: novoHistorico,
            criado_em: agora,
            atualizado_em: agora,
          };

          const payloadEnriquecido = {
            ...payloadInsert,
            tipo_mensagem: tipoMensagem,
            origem_autoria:
              origemAutoria ||
              (tipoOrigem === "allana"
                ? ORIGENS_MENSAGEM.ALLANA
                : tipoOrigem === "followup"
                  ? ORIGENS_MENSAGEM.VEZ_APROVADO
                  : ORIGENS_MENSAGEM.VEZ_AUTOMATICO),
            ...(idMensagemEntrada ? { id_mensagem_entrada: String(idMensagemEntrada) } : {}),
            ...(correlationId ? { correlation_id: String(correlationId) } : {}),
            ...(audioId ? { audio_id: String(audioId) } : {}),
            ...(finalidadeComercial ? { finalidade_comercial: String(finalidadeComercial) } : {}),
          };

          let resInsert = await executarComFallbackJsonb((pl) => {
            const q = tabelaOp.insert(pl);
            return typeof q?.select === "function"
              ? q.select("id, estado, worker_id, tentativas")
              : q;
          }, payloadEnriquecido);

          // Compatibilidade pré-Migration 32: se coluna estendida não existir (PGRST204/42703),
          // re-insere com schema base sem perder a proteção de unicidade.
          if (
            resInsert?.error &&
            ["PGRST204", "42703"].includes(String(resInsert.error.code || ""))
          ) {
            resInsert = await executarComFallbackJsonb((pl) => {
              const q = tabelaOp.insert(pl);
              return typeof q?.select === "function"
                ? q.select("id, estado, worker_id, tentativas")
                : q;
            }, payloadInsert);
          }

          if (resInsert?.error) {
            if (String(resInsert.error.code) === "23505") {
              return {
                permitido: false,
                bloqueado: true,
                concorrencia: true,
                chaveOperacao,
                estado: ESTADOS_ENVIO.RESERVADO,
                motivo: "concorrencia_unique_constraint_23505",
              };
            }
            throw new Error(`Falha ao persistir reserva de envio no banco: ${resInsert.error.message}`);
          }

          if (Array.isArray(resInsert?.data) && resInsert.data.length === 0) {
            return {
              permitido: false,
              bloqueado: true,
              concorrencia: true,
              chaveOperacao,
              estado: ESTADOS_ENVIO.RESERVADO,
              motivo: "concorrencia_insert_zero_linhas",
            };
          }
        } else {
          const payloadUpdate = {
            estado: ESTADOS_ENVIO.RESERVADO,
            worker_id: tokenWorker,
            gateway: gatewayEfetivo,
            tentativas: novaTentativa,
            reservado_em: agora,
            historico_estados: novoHistorico,
            atualizado_em: agora,
          };

          const resUpdate = await executarComFallbackJsonb((pl) => {
            let q = tabelaOp
              .update(pl)
              .eq("chave_operacao", chaveOperacao)
              .eq("estado", ESTADOS_ENVIO.PENDENTE);
            if (userId && typeof q?.eq === "function") {
              q = q.eq("user_id", userId);
            }
            return typeof q?.select === "function"
              ? q.select("id, estado, worker_id, tentativas")
              : q;
          }, payloadUpdate);

          if (resUpdate?.error) {
            throw new Error(`Falha ao atualizar reserva de envio no banco: ${resUpdate.error.message}`);
          }

          if (Array.isArray(resUpdate?.data)) {
            const linhaAtualizada = resUpdate.data[0];
            if (
              resUpdate.data.length !== 1 ||
              (linhaAtualizada?.worker_id && linhaAtualizada.worker_id !== tokenWorker)
            ) {
              return {
                permitido: false,
                bloqueado: true,
                concorrencia: true,
                chaveOperacao,
                estado: ESTADOS_ENVIO.RESERVADO,
                motivo: "concorrencia_transicao_pendente_reservado",
              };
            }
          } else {
            const releitura = await obterOperacaoEnvio(supabase, { chaveOperacao, userId });
            if (
              !releitura ||
              releitura.estado !== ESTADOS_ENVIO.RESERVADO ||
              releitura.worker_id !== tokenWorker
            ) {
              return {
                permitido: false,
                bloqueado: true,
                concorrencia: true,
                chaveOperacao,
                estado: releitura?.estado ?? ESTADOS_ENVIO.RESERVADO,
                motivo: "concorrencia_transicao_pendente_reservado",
              };
            }
          }
        }
      }

      await atualizarEstadoNaTabelaOrigem(supabase, tipoOrigem, idOrigem, {
        estado_envio: ESTADOS_ENVIO.RESERVADO,
        worker_envio: tokenWorker,
        reservado_em: agora,
        tentativas_envio: novaTentativa,
      });
    }

    return {
      permitido: true,
      bloqueado: false,
      chaveOperacao,
      workerId: tokenWorker,
      gateway: gatewayEfetivo,
      estado: ESTADOS_ENVIO.RESERVADO,
    };
  } finally {
    locksTransacionaisEmCurso.delete(lockKey);
  }
}

/**
 * Transiciona a operação de `reservado` para `enviando` imediatamente antes do disparo HTTP,
 * validando atomicamente o estado e o fencing token (`worker_id`).
 */
export async function marcarOperacaoEnviando(
  supabase,
  { chaveOperacao, userId = null, workerId = null, tipoOrigem = null, idOrigem = null }
) {
  const agora = new Date().toISOString();
  if (!supabase || !chaveOperacao) return { ok: true, estado: ESTADOS_ENVIO.ENVIANDO };

  const tabelaOp = acessarTabelaOperacoesEnvio(supabase);
  if (tabelaOp) {
    const existente = await obterOperacaoEnvio(supabase, { chaveOperacao, userId });
    if (
      existente &&
      existente.estado !== ESTADOS_ENVIO.RESERVADO &&
      existente.estado !== ESTADOS_ENVIO.PENDENTE
    ) {
      return {
        ok: false,
        estado: existente.estado,
        motivo: `Transição inválida para enviando a partir de '${existente.estado}'`,
      };
    }

    const tokenValido =
      !workerId ||
      !existente.worker_id ||
      existente.worker_id === workerId ||
      existente.worker_id.startsWith(`${workerId}#`);

    if (existente && workerId && existente.worker_id && !tokenValido) {
      return {
        ok: false,
        estado: existente.estado,
        motivo: `Fencing token divergente: operação pertence a '${existente.worker_id}', não '${workerId}'`,
      };
    }

    const historicoAnterior = extrairHistoricoArray(existente?.historico_estados);
    const payloadEnviando = {
      estado: ESTADOS_ENVIO.ENVIANDO,
      enviando_em: agora,
      atualizado_em: agora,
      historico_estados: [
        ...historicoAnterior,
        {
          de: existente?.estado ?? ESTADOS_ENVIO.RESERVADO,
          para: ESTADOS_ENVIO.ENVIANDO,
          worker_id: existente?.worker_id || workerId || null,
          em: agora,
        },
      ],
    };

    const res = await executarComFallbackJsonb((pl) => {
      let query = tabelaOp
        .update(pl)
        .eq("chave_operacao", chaveOperacao)
        .eq("estado", existente?.estado ?? ESTADOS_ENVIO.RESERVADO);

      if (existente?.worker_id && typeof query?.eq === "function") {
        query = query.eq("worker_id", existente.worker_id);
      } else if (workerId && typeof query?.eq === "function") {
        query = query.eq("worker_id", workerId);
      }
      if (userId && typeof query?.eq === "function") {
        query = query.eq("user_id", userId);
      }
      return typeof query?.select === "function"
        ? query.select("id, estado, worker_id")
        : query;
    }, payloadEnviando);

    if (res?.error) {
      throw new Error(`Falha ao marcar operação como enviando: ${res.error.message}`);
    }

    if (Array.isArray(res?.data) && res.data.length !== 1) {
      return {
        ok: false,
        estado: ESTADOS_ENVIO.RESERVADO,
        motivo: "Concorrência detectada ao transicionar de 'reservado' para 'enviando'",
      };
    }
  }

  await atualizarEstadoNaTabelaOrigem(supabase, tipoOrigem, idOrigem, {
    estado_envio: ESTADOS_ENVIO.ENVIANDO,
  });

  return { ok: true, estado: ESTADOS_ENVIO.ENVIANDO };
}

/**
 * Autorização transacional estrita imediatamente antes do disparo de rede (Fase 1 / BL-01).
 * Valida de forma não regressível:
 * 1. Opt-out e consentimento na conversa (exceto se a categoria for 'opt_out').
 * 2. Status de aprovação na tabela de origem (solicitacoes_followup ou rascunhos).
 * 3. Fencing token e validade de lease na operacoes_envio.
 */
export async function autorizarTransmissaoEnvio(
  supabase,
  {
    chaveOperacao,
    workerId = null,
    idConversa = null,
    tipoOrigem = null,
    idOrigem = null,
    userId = null,
    categoria = null,
    texto = "",
  }
) {
  if (!supabase || !chaveOperacao) {
    return { autorizada: true };
  }

  const TEM_PITCH_COMERCIAL =
    /\b(?:aproveit|oportunidade|taxa\s+especial|n[aã]o\s+perca|proposta\s+de\s+cr[eé]dito|aceite\s+esta\s+proposta|responda\s+sim|contrat(?:ar|e|ação)|depositar\s+dinheiro|receber\s+dinheiro|liber(?:ar|ação)\s+(?:de\s+)?cr[eé]dito)\b/i;

  const PEDE_DOCUMENTOS =
    /\b(?:contracheque|rg|cnh|document(?:o|os)|holerite)\b/i;

  const textoLower = String(texto ?? "").toLowerCase();

  // 1. Validação em conversas (opt-out, controle manual e finalidade por categoria)
  if (idConversa) {
    try {
      let qConv = supabase
        .from("conversas")
        .select("opt_out, atender, seguir, so_voce, estagio, etapa, ultima_mensagem")
        .eq("id", idConversa);
      if (userId && typeof qConv.eq === "function") qConv = qConv.eq("user_id", userId);
      const resConv =
        typeof qConv?.maybeSingle === "function"
          ? await qConv.maybeSingle()
          : typeof qConv?.limit === "function"
          ? await qConv.limit(1)
          : await qConv;

      if (resConv?.error) {
        log.alerta(`[Persistência Envios] Falha ao consultar conversa (Fail-Closed): ${resConv.error.message}`);
        return {
          autorizada: false,
          motivo: "falha_seguranca_banco",
          detalhe: resConv.error.message,
        };
      }

      const conv = Array.isArray(resConv?.data) ? resConv.data[0] : resConv?.data;
      if (!conv) {
        return {
          autorizada: false,
          motivo: "conversa_nao_encontrada",
        };
      }

      const ehRascunhoOptOut = categoria === "opt_out";
      const ehRascunhoHandoff = categoria === "humano";
      const uMsg = String(conv.ultima_mensagem ?? "").toLowerCase().trim();
      const ehDuvidaContrato = /\b(?:como|consigo|posso|onde)\s+cancelar\b|\bcancelar\s+(?:o\s+|meu\s+)?(?:empr[eé]stimo|contrato|consignado)\b/i.test(uMsg);
      const ehNegacaoOptOut = /\bn[aã]o\s+(?:quero|vou|pedi|solicitei)\s+(?:me\s+)?(?:descadastr|cancelar|sair)/i.test(uMsg);
      const ehRecusaContato =
        !ehDuvidaContrato &&
        !ehNegacaoOptOut &&
        (/\b(?:pare|parar|sair|stop)\b/i.test(uMsg) ||
          /\bdescadastr(?:ar|e|em|a|ou|amento|o)\b/i.test(uMsg) ||
          /\bn[aã]o\s+me\s+(?:mande|manda|chame|chama|envie|envia|incomode|perturbe)\b/i.test(uMsg) ||
          /\b(?:remover?|tire|tirem|tirar|excluir?)\s+(?:o\s+)?(?:meu\s+)?(?:n[uú]mero|contato|telefone|zap)\b/i.test(uMsg) ||
          /\b(?:remover?|tire|tirem|tirar)\s+da\s+(?:base|lista|cadastro)\b/i.test(uMsg));

      // Isolamento estrito de finalidade para categoria 'opt_out' (P0-04):
      if (ehRascunhoOptOut) {
        if (conv.opt_out !== true) {
          return {
            autorizada: false,
            motivo: "opt_out_sem_consentimento_ou_solicitacao",
            detalhe: "Rascunho de opt-out rejeitado: conversa não está em opt-out",
          };
        }
        if (TEM_PITCH_COMERCIAL.test(textoLower)) {
          return {
            autorizada: false,
            motivo: "conteudo_incompativel_com_opt_out",
            detalhe: "Rascunho de opt-out contém oferta comercial indevida",
          };
        }
      }

      // Isolamento estrito de finalidade para categoria 'humano' e fila humana (P0-04):
      if (ehRascunhoHandoff || conv.so_voce === true || conv.estagio === "aguardando_voce") {
        if (TEM_PITCH_COMERCIAL.test(textoLower)) {
          return {
            autorizada: false,
            motivo: "conteudo_incompativel_com_humano",
            detalhe: "Mensagem em contexto de atendimento humano contém tentativa de venda",
          };
        }
      }

      // Proíbe pedido de documentos disfarçado sob categorias 'humano' ou 'saudacao'
      if (PEDE_DOCUMENTOS.test(textoLower) && (ehRascunhoHandoff || categoria === "saudacao")) {
        return {
          autorizada: false,
          motivo: "documentos_em_categoria_invalida",
          detalhe: `Pedido de documentos proibido sob categoria '${categoria}'`,
        };
      }

      if (!ehRascunhoOptOut) {
        if (conv.opt_out === true || ehRecusaContato) {
          return {
            autorizada: false,
            motivo: "opt_out_ou_intervencao_humana_concorrente_pre_post",
            detalhe: "Conversa em opt-out",
          };
        }

        if (!ehRascunhoHandoff) {
          if (
            conv.atender === false ||
            conv.seguir === false ||
            conv.so_voce === true ||
            conv.estagio === "aguardando_voce" ||
            conv.etapa === "perdido"
          ) {
            return {
              autorizada: false,
              motivo: "opt_out_ou_intervencao_humana_concorrente_pre_post",
              detalhe: "Conversa sob controle manual, aguardando humano ou perdida",
            };
          }
        }
      }
    } catch (errConv) {
      log.alerta(`[Persistência Envios] Erro ao validar conversa antes do disparo (Fail-Closed): ${errConv.message}`);
      return {
        autorizada: false,
        motivo: "falha_seguranca_banco",
        detalhe: errConv.message,
      };
    }
  }

  // 2. Validação da tabela de origem (solicitacoes_followup ou rascunhos)
  if (tipoOrigem && idOrigem) {
    const tabelaOrigem = tabelaOrigemPorTipo(tipoOrigem);
    if (tabelaOrigem) {
      try {
        let qOrig = supabase.from(tabelaOrigem).select("id, status").eq("id", idOrigem);
        if (userId && typeof qOrig.eq === "function") qOrig = qOrig.eq("user_id", userId);
        const resOrig =
          typeof qOrig?.maybeSingle === "function"
            ? await qOrig.maybeSingle()
            : typeof qOrig?.limit === "function"
            ? await qOrig.limit(1)
            : await qOrig;

        if (resOrig?.error) {
          log.alerta(`[Persistência Envios] Falha ao consultar origem (Fail-Closed): ${resOrig.error.message}`);
          return {
            autorizada: false,
            motivo: "falha_seguranca_banco",
            detalhe: resOrig.error.message,
          };
        }

        const orig = Array.isArray(resOrig?.data) ? resOrig.data[0] : resOrig?.data;
        if (!orig) {
          return {
            autorizada: false,
            motivo: "origem_nao_encontrada",
          };
        }

        if (tipoOrigem === "followup" && orig.status !== "aprovada") {
          return {
            autorizada: false,
            motivo: "origem_cancelada_pre_post",
            detalhe: `Solicitação de follow-up não está mais aprovada (status: '${orig.status}')`,
          };
        }
        if (tipoOrigem === "rascunho" && orig.status !== "aprovado") {
          return {
            autorizada: false,
            motivo: "origem_descartada_pre_post",
            detalhe: `Rascunho não está mais aprovado (status: '${orig.status}')`,
          };
        }
      } catch (errOrig) {
        log.alerta(`[Persistência Envios] Erro ao validar origem antes do disparo (Fail-Closed): ${errOrig.message}`);
        return {
          autorizada: false,
          motivo: "falha_seguranca_banco",
          detalhe: errOrig.message,
        };
      }
    }
  }

  // 3. Validação do ledger e fencing token
  try {
    const tabelaOp = acessarTabelaOperacoesEnvio(supabase);
    if (tabelaOp) {
      let qLedger = tabelaOp.select("*").eq("chave_operacao", chaveOperacao);
      if (userId && typeof qLedger.eq === "function") qLedger = qLedger.eq("user_id", userId);
      const resLedger =
        typeof qLedger?.maybeSingle === "function"
          ? await qLedger.maybeSingle()
          : typeof qLedger?.limit === "function"
          ? await qLedger.limit(1)
          : await qLedger;

      if (resLedger?.error) {
        log.alerta(`[Persistência Envios] Falha ao consultar ledger (Fail-Closed): ${resLedger.error.message}`);
        return {
          autorizada: false,
          motivo: "falha_seguranca_banco",
          detalhe: resLedger.error.message,
        };
      }

      const op = Array.isArray(resLedger?.data) ? resLedger.data[0] : resLedger?.data;
      if (op) {
        if (op.estado !== ESTADOS_ENVIO.ENVIANDO && op.estado !== ESTADOS_ENVIO.RESERVADO) {
          return {
            autorizada: false,
            motivo: `estado_invalido_${op.estado}`,
            detalhe: `Operação não está mais em reservado/enviando (estado: '${op.estado}')`,
          };
        }

        if (workerId && op.worker_id && op.worker_id !== workerId) {
          return {
            autorizada: false,
            motivo: "fencing_token_mismatch",
            detalhe: `Fencing token divergente (dono atual: '${op.worker_id}', executante: '${workerId}')`,
          };
        }

        const tsLease = op.enviando_em || op.reservado_em || op.atualizado_em;
        if (tsLease) {
          const idadeMs = Date.now() - new Date(tsLease).getTime();
          if (idadeMs > LEASE_OPERACAO_ENVIO_MS) {
            return {
              autorizada: false,
              motivo: "lease_expirada",
              detalhe: `Lease expirada (${Math.round(idadeMs / 1000)}s > ${LEASE_OPERACAO_ENVIO_MS / 1000}s)`,
            };
          }
        }
      }
    }
  } catch (errOp) {
    log.alerta(`[Persistência Envios] Erro ao validar ledger antes do disparo (Fail-Closed): ${errOp.message}`);
    return {
      autorizada: false,
      motivo: "falha_seguranca_banco",
      detalhe: errOp.message,
    };
  }

  // 4. Revalidação final no Ponto de Linearização Pré-Socket (P0-02)
  if (idConversa && categoria !== "opt_out") {
    try {
      let qConvFinal = supabase
        .from("conversas")
        .select("opt_out, atender, seguir, so_voce, estagio, etapa")
        .eq("id", idConversa);
      if (userId && typeof qConvFinal.eq === "function") qConvFinal = qConvFinal.eq("user_id", userId);
      const { data: convFinal } = await qConvFinal.maybeSingle();
      if (convFinal) {
        if (convFinal.opt_out === true) {
          return {
            autorizada: false,
            motivo: "opt_out_ou_intervencao_humana_concorrente_pre_post",
            detalhe: "Opt-out confirmado no ponto de linearização pré-socket",
          };
        }
        if (
          categoria !== "humano" &&
          (convFinal.atender === false ||
            convFinal.seguir === false ||
            convFinal.so_voce === true ||
            convFinal.estagio === "aguardando_voce" ||
            convFinal.etapa === "perdido")
        ) {
          return {
            autorizada: false,
            motivo: "opt_out_ou_intervencao_humana_concorrente_pre_post",
            detalhe: "Controle manual ou cancelamento confirmado no ponto de linearização pré-socket",
          };
        }
      }
    } catch {}
  }

  if (tipoOrigem && idOrigem) {
    const tabFinal = tabelaOrigemPorTipo(tipoOrigem);
    if (tabFinal) {
      try {
        let qOrigFinal = supabase.from(tabFinal).select("id, status").eq("id", idOrigem);
        if (userId && typeof qOrigFinal.eq === "function") qOrigFinal = qOrigFinal.eq("user_id", userId);
        const { data: origFinal } = await qOrigFinal.maybeSingle();
        if (origFinal) {
          if (tipoOrigem === "followup" && origFinal.status !== "aprovada") {
            return {
              autorizada: false,
              motivo: "origem_cancelada_pre_post",
              detalhe: `Solicitação cancelada no ponto de linearização pré-socket ('${origFinal.status}')`,
            };
          }
          if (tipoOrigem === "rascunho" && origFinal.status !== "aprovado") {
            return {
              autorizada: false,
              motivo: "origem_descartada_pre_post",
              detalhe: `Rascunho descartado no ponto de linearização pré-socket ('${origFinal.status}')`,
            };
          }
        }
      } catch {}
    }
  }

  return { autorizada: true };
}

/**
 * Transiciona a operação para `confirmado` após resposta 200 OK do gateway.
 * Se o banco de dados cair exatamente neste momento (após o envio já ter saído no gateway),
 * ativa a quarentena de emergência para impedir que qualquer varredura futura reenvie.
 */
export async function confirmarOperacaoEnvio(
  supabase,
  {
    chaveOperacao,
    userId = null,
    workerId = null,
    idMensagemExterno = null,
    tipoOrigem = null,
    idOrigem = null,
    idConversa = null,
    idConexao = null,
    destino = "",
    texto = "",
  }
) {
  const agora = new Date().toISOString();
  const idMsgLimpo = idMensagemExterno ? String(idMensagemExterno).trim() : "";

  if (!idMsgLimpo) {
    const existenteSemId = supabase && chaveOperacao
      ? await obterOperacaoEnvio(supabase, { chaveOperacao, userId }).catch(() => null)
      : null;
    await registrarOperacaoResultadoIncerto(supabase, {
      chaveOperacao,
      userId,
      idConversa: idConversa || existenteSemId?.id_conversa || null,
      idConexao: idConexao || existenteSemId?.id_conexao || null,
      gateway: existenteSemId?.gateway || null,
      tipoOrigem: tipoOrigem || existenteSemId?.tipo_origem || "manual",
      idOrigem: idOrigem || existenteSemId?.id_origem || null,
      destino: destino || existenteSemId?.destino || "",
      texto: texto || existenteSemId?.texto_envio || "",
      erro: "Gateway respondeu 200 OK sem identificador de mensagem (keyId/id ausente)",
    });
    return {
      ok: false,
      resultadoIncerto: true,
      estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
      idMensagemExterno: null,
      erro: "Gateway respondeu sem identificador de mensagem (keyId ausente)",
    };
  }

  if (!supabase || !chaveOperacao) {
    return { ok: true, estado: ESTADOS_ENVIO.CONFIRMADO, idMensagemExterno: idMsgLimpo };
  }

  try {
    const tabelaOp = acessarTabelaOperacoesEnvio(supabase);
    if (tabelaOp) {
      // Releitura inicial (aciona hook pós-post se houver)
      await obterOperacaoEnvio(supabase, { chaveOperacao, userId });
      // Releitura live obrigatória imediatamente antes do CAS para capturar mutações pós-hook
      const existente = await obterOperacaoEnvio(supabase, { chaveOperacao, userId });

      // Verificação de fencing token obrigatório (BL-02):
      // Se a operação foi reservada por um worker, workerId é estritamente obrigatório e deve bater
      if (existente?.worker_id) {
        if (!workerId || existente.worker_id !== workerId) {
          return {
            ok: false,
            fencingTokenPerdido: true,
            estado: existente?.estado ?? ESTADOS_ENVIO.RESULTADO_INCERTO,
            motivo: `Worker token mismatch ou ausente: esperado '${existente.worker_id}', recebido '${workerId || "nenhum"}'`,
          };
        }
      }

      // Verificação de expiração de lease (BL-02):
      // Não confirma se o worker estiver com lease vencida (> LEASE_OPERACAO_ENVIO_MS)
      const tsLease = existente?.enviando_em || existente?.reservado_em || existente?.atualizado_em;
      if (tsLease) {
        const idadeMs = new Date(agora).getTime() - new Date(tsLease).getTime();
        if (idadeMs > LEASE_OPERACAO_ENVIO_MS) {
          log.alerta(`[Persistência Envios] Confirmação recusada: lease expirada (${Math.round(idadeMs / 1000)}s)`);
          return {
            ok: false,
            leaseExpirada: true,
            estado: existente?.estado ?? ESTADOS_ENVIO.RESULTADO_INCERTO,
            motivo: `Lease do worker expirada (${Math.round(idadeMs / 1000)}s > ${LEASE_OPERACAO_ENVIO_MS / 1000}s)`,
          };
        }
      }

      const historicoAnterior = extrairHistoricoArray(existente?.historico_estados);
      const payloadConfirmado = {
        estado: ESTADOS_ENVIO.CONFIRMADO,
        id_mensagem_externo: idMensagemExterno || existente?.id_mensagem_externo || null,
        confirmado_em: agora,
        requer_revisao_humana: false,
        ultimo_erro: null,
        atualizado_em: agora,
        historico_estados: [
          ...historicoAnterior,
          {
            de: existente?.estado ?? ESTADOS_ENVIO.ENVIANDO,
            para: ESTADOS_ENVIO.CONFIRMADO,
            id_mensagem_externo: idMensagemExterno || null,
            worker_id: workerId || existente?.worker_id || null,
            em: agora,
          },
        ],
      };

      const res = await executarComFallbackJsonb((pl) => {
        let query = tabelaOp
          .update(pl)
          .eq("chave_operacao", chaveOperacao)
          .in("estado", [ESTADOS_ENVIO.ENVIANDO, ESTADOS_ENVIO.RESERVADO]);
        if (existente?.worker_id) {
          query = query.eq("worker_id", workerId || "WORKER_OBRIGATORIO_NAO_FORNECIDO");
        } else if (workerId && typeof query?.eq === "function") {
          query = query.eq("worker_id", workerId);
        }
        if (userId && typeof query?.eq === "function") {
          query = query.eq("user_id", userId);
        }
        return typeof query?.select === "function"
          ? query.select("id, estado, worker_id")
          : query;
      }, payloadConfirmado);

      if (res?.error) {
        throw new Error(res.error.message);
      }

      if (Array.isArray(res?.data) && res.data.length !== 1) {
        return {
          ok: false,
          fencingTokenPerdido: true,
          estado: existente?.estado ?? ESTADOS_ENVIO.RESULTADO_INCERTO,
          motivo: "Worker perdeu a posse da operação antes da confirmação (fencing token mismatch)",
        };
      }
    }

    await atualizarEstadoNaTabelaOrigem(supabase, tipoOrigem, idOrigem, {
      estado_envio: ESTADOS_ENVIO.CONFIRMADO,
      id_mensagem_externo: idMensagemExterno || null,
      erro_envio: null,
    });

    quarentenaEmergenciaPosDisparo.delete(chaveOperacao);
    return { ok: true, estado: ESTADOS_ENVIO.CONFIRMADO, idMensagemExterno };
  } catch (erroBanco) {
    // O envio JÁ SAIU no gateway, mas o banco caiu ao confirmar!
    // Registra em quarentena de emergência para jamais permitir reenvio.
    quarentenaEmergenciaPosDisparo.set(chaveOperacao, {
      idMensagemExterno,
      erro: `Envio entregue ao gateway, mas falha ao persistir confirmação no banco: ${erroBanco.message}`,
      registradoEm: agora,
    });
    log.erro(
      `[Persistência Envios] Queda de banco após envio confirmado (${chaveOperacao}). ` +
        `Operação retida em quarentena para impedir reenvio.`
    );
    return {
      ok: false,
      erroBancoPosEnvio: true,
      estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
      idMensagemExterno,
      erro: erroBanco.message,
    };
  }
}

/**
 * Registra de forma persistente que o envio terminou com resultado desconhecido (`resultado_incerto`).
 * Bloqueia qualquer reenvio automático subsequente, inclusive após reinicialização do motor.
 */
export async function registrarOperacaoResultadoIncerto(
  supabase,
  {
    chaveOperacao,
    userId = null,
    idConversa = null,
    idConexao = null,
    gateway = null,
    tipoOrigem = "manual",
    idOrigem = null,
    destino = "",
    texto = "",
    erro = "Timeout ou resultado desconhecido no gateway",
  }
) {
  const agora = new Date().toISOString();
  const erroFormatado = String(erro || "Timeout no envio").startsWith("[RESULTADO_INCERTO]")
    ? String(erro)
    : `[RESULTADO_INCERTO] ${erro}`;

  // Regra Crítica Monotônica (BL-02): Timeout tardio de worker antigo NUNCA rebaixa confirmação do novo dono!
  const existente = supabase && chaveOperacao
    ? await obterOperacaoEnvio(supabase, { chaveOperacao, userId }).catch(() => null)
    : null;

  if (
    existente?.estado === ESTADOS_ENVIO.CONFIRMADO ||
    existente?.estado === ESTADOS_ENVIO.RECONCILIADO ||
    existente?.estado === ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE
  ) {
    log.alerta(
      `[Persistência Envios] Operação ${chaveOperacao} já está '${existente.estado}'. Tentativa de rebaixamento para resultado_incerto bloqueada.`
    );
    return {
      ok: false,
      estadoNaoRegressivel: true,
      estado: existente.estado,
      chaveOperacao,
    };
  }

  try {
    await garantirRegistroOperacaoIncerta(supabase, {
      chaveOperacao,
      userId,
      idConversa,
      idConexao,
      gateway: gateway || process.env.WHATSAPP_PROVEDOR || process.env.VEZ_GATEWAY || "evolution",
      tipoOrigem,
      idOrigem,
      destino: normalizarDestinoEnvio(destino),
      textoHash: calcularHashTextoEnvio(texto),
      textoLimpo: String(texto ?? "").trim(),
      idWorker: `pid_${typeof process !== "undefined" ? process.pid : "0"}`,
      motivo: erroFormatado,
      existente,
    });

    await atualizarEstadoNaTabelaOrigem(supabase, tipoOrigem, idOrigem, {
      estado_envio: ESTADOS_ENVIO.RESULTADO_INCERTO,
      erro_envio: erroFormatado,
    });

    // Garante registro de auditoria na tabela `mensagens` com status_entrega = 'incerto' sem duplicar
    if (supabase && idConversa && texto) {
      let jaExiste = null;
      try {
        const { data } = await supabase
          .from("mensagens")
          .select("id")
          .eq("id_conversa", idConversa)
          .eq("direcao", "enviada")
          .eq("status_entrega", "incerto")
          .limit(1);
        jaExiste = data;
      } catch {}

      if (!jaExiste?.length) {
        await supabase.from("mensagens").insert({
          user_id: userId,
          id_conversa: idConversa,
          id_whatsapp: chaveOperacao,
          id_mensagem_whatsapp: chaveOperacao,
          status_entrega: "incerto",
          direcao: "enviada",
          texto: String(texto).trim(),
        });
      }
    }
  } catch (errBanco) {
    quarentenaEmergenciaPosDisparo.set(chaveOperacao, {
      erro: `${erroFormatado} | Falha adicional no banco: ${errBanco.message}`,
      registradoEm: agora,
    });
  }

  return {
    estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
    chaveOperacao,
    erro: erroFormatado,
  };
}

/**
 * Registra falha definitiva (não ambígua) ou cancelamento por regra de segurança
 * (ex: opt-out ativo, intervenção humana assumiu a conversa, erro HTTP 400/401/403/422).
 */
export async function registrarFalhaDefinitivaEnvio(
  supabase,
  {
    chaveOperacao,
    userId = null,
    tipoOrigem = null,
    idOrigem = null,
    motivo = "Falha definitiva no envio",
  }
) {
  await persistirEstadoOperacao(supabase, {
    chaveOperacao,
    userId,
    estado: ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE,
    ultimoErro: motivo,
    requerRevisaoHumana: false,
    tipoOrigem,
    idOrigem,
  });

  return {
    estado: ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE,
    chaveOperacao,
    motivo,
  };
}

async function garantirRegistroOperacaoIncerta(
  supabase,
  {
    chaveOperacao,
    userId,
    idConversa,
    idConexao,
    gateway,
    tipoOrigem,
    idOrigem,
    destino,
    textoHash,
    textoLimpo,
    idWorker,
    motivo,
  }
) {
  if (!supabase || !chaveOperacao) return;
  const tabelaOp = acessarTabelaOperacoesEnvio(supabase);
  if (!tabelaOp) return;
  const agora = new Date().toISOString();
  const existente = await obterOperacaoEnvio(supabase, { chaveOperacao, userId });

  if (!existente) {
    const payloadIncerto = {
      user_id: userId,
      id_conversa: idConversa,
      chave_operacao: chaveOperacao,
      tipo_origem: tipoOrigem || "manual",
      id_origem: String(idOrigem || chaveOperacao),
      gateway: String(gateway || "evolution").toLowerCase(),
      id_conexao: idConexao ? String(idConexao) : null,
      destino: destino || "",
      texto_hash: textoHash || calcularHashTextoEnvio(textoLimpo),
      texto_envio: textoLimpo || "",
      estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
      worker_id: idWorker,
      tentativas: 1,
      ultimo_erro: motivo,
      requer_revisao_humana: true,
      incerto_em: agora,
      historico_estados: [
        {
          de: null,
          para: ESTADOS_ENVIO.RESULTADO_INCERTO,
          motivo,
          em: agora,
        },
      ],
      criado_em: agora,
      atualizado_em: agora,
    };
    const res = await executarComFallbackJsonb((pl) => tabelaOp.insert(pl), payloadIncerto);
    if (res?.error && String(res.error.code) !== "23505") {
      throw new Error(res.error.message);
    }
    return;
  }

  await persistirEstadoOperacao(supabase, {
    chaveOperacao,
    userId,
    estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
    ultimoErro: motivo,
    requerRevisaoHumana: true,
    tipoOrigem,
    idOrigem,
    existente,
  });
}

async function persistirEstadoOperacao(
  supabase,
  {
    chaveOperacao,
    userId = null,
    estado,
    ultimoErro = null,
    requerRevisaoHumana = false,
    idMensagemExterno = null,
    resolucaoReconciliacao = null,
    reconciliadoPor = null,
    tipoOrigem = null,
    idOrigem = null,
    existente = null,
  }
) {
  if (!supabase || !chaveOperacao) return;
  const agora = new Date().toISOString();
  const tabelaOp = acessarTabelaOperacoesEnvio(supabase);

  if (tabelaOp) {
    const regAtual = existente || (await obterOperacaoEnvio(supabase, { chaveOperacao, userId }));
    const historicoAnterior = extrairHistoricoArray(regAtual?.historico_estados);

    const camposUpdate = {
      estado,
      ultimo_erro: ultimoErro,
      requer_revisao_humana: Boolean(requerRevisaoHumana),
      atualizado_em: agora,
      historico_estados: [
        ...historicoAnterior,
        {
          de: regAtual?.estado ?? null,
          para: estado,
          motivo: ultimoErro || resolucaoReconciliacao || null,
          em: agora,
        },
      ],
    };

    if (idMensagemExterno) camposUpdate.id_mensagem_externo = idMensagemExterno;
    if (estado === ESTADOS_ENVIO.RESULTADO_INCERTO) camposUpdate.incerto_em = agora;
    if (estado === ESTADOS_ENVIO.CONFIRMADO) camposUpdate.confirmado_em = agora;
    if (estado === ESTADOS_ENVIO.RECONCILIADO) {
      camposUpdate.reconciliado_em = agora;
      camposUpdate.resolucao_reconciliacao = resolucaoReconciliacao || "reconciliado";
      if (reconciliadoPor) camposUpdate.reconciliado_por = reconciliadoPor;
    }

    const res = await executarComFallbackJsonb((pl) => {
      let query = tabelaOp.update(pl).eq("chave_operacao", chaveOperacao);
      if (userId) query = query.eq("user_id", userId);
      if (estado === ESTADOS_ENVIO.RESULTADO_INCERTO) {
        if (typeof query.neq === "function") {
          query = query.neq("estado", ESTADOS_ENVIO.CONFIRMADO).neq("estado", ESTADOS_ENVIO.RECONCILIADO);
        }
      }
      return query;
    }, camposUpdate);
    if (res?.error) {
      throw new Error(res.error.message);
    }
  }

  await atualizarEstadoNaTabelaOrigem(supabase, tipoOrigem, idOrigem, {
    estado_envio: estado,
    ...(idMensagemExterno ? { id_mensagem_externo: idMensagemExterno } : {}),
    ...(ultimoErro ? { erro_envio: ultimoErro } : {}),
  });
}

/**
  ============================================================================
  FASE 2 — ROTINA DE RECONCILIAÇÃO SEGURA E REVISÃO HUMANA
  ============================================================================
  Regras inegociáveis:
  1. Consulta evidências disponíveis no banco (webhooks tardios) e no gateway.
  2. Compara IDs externos e registros internos (destino, texto_hash / texto).
  3. Identifica envios confirmados e marca `reconciliado` (atualizando rascunho/followup).
  4. Mantém resultados realmente desconhecidos BLOQUEADOS (`resultado_incerto`).
  5. NUNCA conclui que uma mensagem não foi enviada apenas por ausência de confirmação.
  6. NUNCA produz um segundo envio automático quando o resultado anterior é desconhecido.
*/

/**
 * Validação obrigatória de compatibilidade da evidência de entrega (Missão 02.6).
 * Toda evidência deve ser estritamente compatível com:
 * - Tenant (userId)
 * - Conexão (idConexao)
 * - Gateway (gateway)
 * - Operação (chaveOperacao)
 * - Destinatário normalizado (destino)
 */
export function validarEvidenciaEntrega(op, evidencia) {
  if (!evidencia || typeof evidencia !== "object") {
    return { valida: false, motivo: "Evidência vazia ou malformada" };
  }

  // 1. Destinatário OBRIGATÓRIO: evidência sem destino é rejeitada
  const destEvidencia =
    evidencia.destino ||
    evidencia.destinatario ||
    evidencia.destinoConfirmado ||
    evidencia.chatId ||
    evidencia.telefone ||
    evidencia.remoteJid;

  if (!destEvidencia) {
    return {
      valida: false,
      motivo: "Evidência de entrega sem destinatário; classificada como insuficiente por segurança",
    };
  }

  const normOp = normalizarDestinoEnvio(op?.destino);
  const normEv = normalizarDestinoEnvio(destEvidencia);
  const digitosOp = normOp.replace(/@.*$/, "").replace(/\D/g, "");
  const digitosEv = normEv.replace(/@.*$/, "").replace(/\D/g, "");

  const bateDestino = digitosOp && digitosEv ? digitosOp === digitosEv : normOp === normEv;
  if (!bateDestino) {
    return {
      valida: false,
      motivo: `Destinatário divergente: operação=${op?.destino} (${digitosOp}), evidência=${destEvidencia} (${digitosEv})`,
    };
  }

  // 2. Tenant obrigatório quando presente na evidência
  const tenantEv = evidencia.userId || evidencia.tenant || evidencia.user_id;
  if (tenantEv && op?.user_id && tenantEv !== op.user_id) {
    return {
      valida: false,
      motivo: `Tenant divergente: operação=${op.user_id}, evidência=${tenantEv}`,
    };
  }

  // 3. Conexão quando presente
  const conexaoEv = evidencia.idConexao || evidencia.id_conexao || evidencia.conexao;
  if (conexaoEv && op?.id_conexao && conexaoEv !== op.id_conexao && conexaoEv !== "default") {
    return {
      valida: false,
      motivo: `Conexão divergente: operação=${op.id_conexao}, evidência=${conexaoEv}`,
    };
  }

  // 4. Gateway quando presente
  const gatewayEv = evidencia.gateway;
  if (gatewayEv && op?.gateway && gatewayEv.toLowerCase() !== op.gateway.toLowerCase()) {
    return {
      valida: false,
      motivo: `Gateway divergente: operação=${op.gateway}, evidência=${gatewayEv}`,
    };
  }

  // 5. Operação quando presente
  const chaveEv = evidencia.chaveOperacao || evidencia.chave_operacao;
  if (chaveEv && op?.chave_operacao && chaveEv !== op.chave_operacao) {
    return {
      valida: false,
      motivo: `Chave de operação divergente: operação=${op.chave_operacao}, evidência=${chaveEv}`,
    };
  }

  return { valida: true };
}

/**
 * Verifica se um idMensagemExterno já está associado a uma OUTRA operação no banco.
 * Garante unicidade estrita: uma mensagem externa nunca pode ser reivindicada por duas operações.
 */
export async function verificarIdExternoEmOutraOperacao(supabase, idExterno, chaveOperacaoAtual, userId = null) {
  if (!supabase || !idExterno) return null;
  try {
    const tabelaOp = acessarTabelaOperacoesEnvio(supabase);
    if (!tabelaOp) return null;

    let q = tabelaOp
      .select("id, chave_operacao, estado, destino, criado_em")
      .eq("id_mensagem_externo", String(idExterno).trim());

    if (userId) {
      q = q.eq("user_id", userId);
    }

    const { data, error } = await q;
    if (error || !Array.isArray(data) || !data.length) return null;

    const outra = data.find((r) => r.chave_operacao !== chaveOperacaoAtual);
    return outra || null;
  } catch {
    return null;
  }
}

export async function reconciliarOperacoesIncertas({
  supabase,
  userId = null,
  consultarEvidenciaGateway = null,
} = {}) {
  if (!supabase) {
    return {
      totalAnalisadas: 0,
      confirmadas: 0,
      mantidasBloqueadas: 0,
      reenviosAutomaticosDisparados: 0,
      detalhes: [],
    };
  }

  const tabelaOp = acessarTabelaOperacoesEnvio(supabase);
  if (!tabelaOp) {
    return {
      totalAnalisadas: 0,
      confirmadas: 0,
      mantidasBloqueadas: 0,
      reenviosAutomaticosDisparados: 0,
      detalhes: [],
    };
  }

  let query = tabelaOp
    .select("*")
    .in("estado", [
      ESTADOS_ENVIO.RESULTADO_INCERTO,
      ESTADOS_ENVIO.RESERVADO,
      ESTADOS_ENVIO.ENVIANDO,
    ]);

  if (userId) {
    query = query.eq("user_id", userId);
  }

  const { data: operacoes, error } = await query;
  if (error || !Array.isArray(operacoes) || operacoes.length === 0) {
    return {
      totalAnalisadas: 0,
      confirmadas: 0,
      mantidasBloqueadas: 0,
      reenviosAutomaticosDisparados: 0,
      detalhes: [],
    };
  }

  let confirmadas = 0;
  let mantidasBloqueadas = 0;
  const detalhes = [];

  for (const op of operacoes) {
    // 1. Se estava em `reservado` ou `enviando`, confere se a lease ainda está ativa (P0-03):
    // Se a lease ainda estiver válida, o worker legítimo está em voo; a reconciliação NÃO pode sequestrar!
    if (op.estado === ESTADOS_ENVIO.RESERVADO || op.estado === ESTADOS_ENVIO.ENVIANDO) {
      const tsLease = op.enviando_em || op.reservado_em || op.atualizado_em;
      const idadeMs = tsLease ? Date.now() - new Date(tsLease).getTime() : Infinity;
      if (idadeMs <= LEASE_OPERACAO_ENVIO_MS) {
        continue;
      }
      const opAtual = await obterOperacaoEnvio(supabase, { chaveOperacao: op.chave_operacao, userId: op.user_id || userId });
      if (opAtual && (opAtual.estado === ESTADOS_ENVIO.CONFIRMADO || opAtual.estado === ESTADOS_ENVIO.RECONCILIADO)) {
        confirmadas++;
        detalhes.push({
          chaveOperacao: opAtual.chave_operacao,
          acao: "confirmado_sem_reenvio",
          estadoFinal: opAtual.estado,
          idMensagemExterno: opAtual.id_mensagem_externo,
          fonteConfirmacao: "outro_worker_concorrente",
        });
        continue;
      }
      await persistirEstadoOperacao(supabase, {
        chaveOperacao: op.chave_operacao,
        userId: op.user_id || userId,
        estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
        ultimoErro: `Operação com lease expirada (${Math.round(idadeMs / 1000)}s) encontrada em '${op.estado}' durante reconciliação; bloqueada por segurança.`,
        requerRevisaoHumana: true,
        tipoOrigem: op.tipo_origem,
        idOrigem: op.id_origem,
        existente: op,
      });
      op.estado = ESTADOS_ENVIO.RESULTADO_INCERTO;
    }

    // 1b. Verifica se a operação foi promovida/confirmada por outro worker concorrentemente no banco
    const opAtualNoBanco = await obterOperacaoEnvio(supabase, { chaveOperacao: op.chave_operacao, userId: op.user_id || userId });
    if (opAtualNoBanco && (opAtualNoBanco.estado === ESTADOS_ENVIO.CONFIRMADO || opAtualNoBanco.estado === ESTADOS_ENVIO.RECONCILIADO)) {
      confirmadas++;
      detalhes.push({
        chaveOperacao: opAtualNoBanco.chave_operacao,
        acao: "confirmado_sem_reenvio",
        estadoFinal: opAtualNoBanco.estado,
        idMensagemExterno: opAtualNoBanco.id_mensagem_externo,
        fonteConfirmacao: "outro_worker_concorrente",
      });
      continue;
    }

    let idExternoConfirmado = op.id_mensagem_externo || null;
    let fonteConfirmacao = null;

    // 2. Se já vinha preenchido no ledger, valida duplicidade imediatamente (BL-04)
    if (idExternoConfirmado) {
      const jaUsadoPorOutra = await verificarIdExternoEmOutraOperacao(
        supabase,
        idExternoConfirmado,
        op.chave_operacao,
        op.user_id || userId
      );
      if (jaUsadoPorOutra) {
        log.alerta(
          `[Reconciliação] ID '${idExternoConfirmado}' pré-gravado em ${op.chave_operacao} já pertence à operação '${jaUsadoPorOutra.chave_operacao}'. Rejeitado e mantido em incerteza.`
        );
        idExternoConfirmado = null;
      } else {
        fonteConfirmacao = "ledger_id_existente";
      }
    }

    // 2b. Verifica evidência interna no banco (`mensagens` recebidas via webhook fromMe com ID inequívoco)
    if (!idExternoConfirmado && op.id_conversa && op.id_mensagem_externo) {
      const evInterna = await buscarEvidenciaEmMensagens(supabase, {
        idConversa: op.id_conversa,
        idMensagemExterno: op.id_mensagem_externo,
      });
      if (evInterna?.tipo === "confirmado" && evInterna.idMensagemExterno) {
        const jaUsadoPorOutra = await verificarIdExternoEmOutraOperacao(
          supabase,
          evInterna.idMensagemExterno,
          op.chave_operacao,
          op.user_id || userId
        );
        if (!jaUsadoPorOutra) {
          idExternoConfirmado = evInterna.idMensagemExterno;
          fonteConfirmacao = "evidencia_interna_webhook";
        } else {
          log.alerta(
            `[Reconciliação] Evidência interna de webhook rejeitada para ${op.chave_operacao}: ID '${evInterna.idMensagemExterno}' já pertence à operação '${jaUsadoPorOutra.chave_operacao}'`
          );
        }
      }
    }

    // 3. Consulta evidências externas diretamente no gateway (quando disponível)
    if (!idExternoConfirmado && typeof consultarEvidenciaGateway === "function") {
      try {
        const evidenciaGateway = await consultarEvidenciaGateway({
          chaveOperacao: op.chave_operacao,
          gateway: op.gateway,
          idConexao: op.id_conexao,
          destino: op.destino,
          texto: op.texto_envio,
          textoHash: op.texto_hash,
          idMensagemExterno: op.id_mensagem_externo,
          reservadoEm: op.reservado_em || op.criado_em,
          userId: op.user_id || userId,
        });

        // Regra crítica (Missão 02.6):
        // 1. Só aceita confirmação se houver prova positiva (`entregueConfirmado === true`).
        // 2. Toda evidência deve ser compatível com destino, tenant, conexão, gateway e operação.
        // 3. NUNCA confirma por texto, destinatário, timestamp ou hash isolados sem ID inequívoco.
        // 4. Um ID externo já utilizado por outra operação jamais pode ser duplicado.
        if (evidenciaGateway?.entregueConfirmado === true) {
          const validacao = validarEvidenciaEntrega(op, evidenciaGateway);
          if (!validacao.valida) {
            log.alerta(
              `[Reconciliação] Evidência do gateway rejeitada para ${op.chave_operacao}: ${validacao.motivo}. Mantendo bloqueado.`
            );
          } else {
            const idCandidato =
              (evidenciaGateway.idMensagemExterno && String(evidenciaGateway.idMensagemExterno).trim()) ||
              (evidenciaGateway.id && String(evidenciaGateway.id).trim()) ||
              null;

            if (!idCandidato) {
              log.alerta(
                `[Reconciliação] Evidência do gateway rejeitada para ${op.chave_operacao}: ausência de ID externo inequívoco. Mantendo bloqueado.`
              );
            } else {
              const jaUsadoPorOutra = await verificarIdExternoEmOutraOperacao(
                supabase,
                idCandidato,
                op.chave_operacao,
                op.user_id || userId
              );

              if (jaUsadoPorOutra) {
                log.alerta(
                  `[Reconciliação] Evidência do gateway rejeitada para ${op.chave_operacao}: ID externo '${idCandidato}' já está vinculado à operação '${jaUsadoPorOutra.chave_operacao}'. Mantendo bloqueado.`
                );
              } else {
                idExternoConfirmado = idCandidato;
                fonteConfirmacao = evidenciaGateway.fonte || "evidencia_gateway";
              }
            }
          }
        }
      } catch (errGateway) {
        log.alerta(
          `[Reconciliação] Falha ao consultar gateway para ${op.chave_operacao}: ${errGateway.message}. Mantendo bloqueado.`
        );
      }
    }

    // 4. Se encontrou prova positiva de entrega -> marca `reconciliado` e sincroniza origem sem reenviar
    if (idExternoConfirmado) {
      const agoraIso = new Date().toISOString();
      await persistirEstadoOperacao(supabase, {
        chaveOperacao: op.chave_operacao,
        userId: op.user_id || userId,
        estado: ESTADOS_ENVIO.RECONCILIADO,
        idMensagemExterno: idExternoConfirmado,
        resolucaoReconciliacao: `Confirmado sem reenvio via ${fonteConfirmacao}`,
        requerRevisaoHumana: false,
        reconciliadoPor: "reconciliador_automatico",
        tipoOrigem: op.tipo_origem,
        idOrigem: op.id_origem,
        existente: op,
      });

      await sincronizarConfirmacaoNaOrigem(supabase, {
        op,
        idMensagemExterno: idExternoConfirmado,
        agoraIso,
      });

      quarentenaEmergenciaPosDisparo.delete(op.chave_operacao);
      confirmadas++;
      detalhes.push({
        chaveOperacao: op.chave_operacao,
        acao: "confirmado_sem_reenvio",
        estadoFinal: ESTADOS_ENVIO.RECONCILIADO,
        idMensagemExterno: idExternoConfirmado,
        fonteConfirmacao,
      });
    } else {
      // 5. Antes de manter bloqueado em resultado_incerto, re-consulta se foi promovido/confirmado concorrentemente!
      const opAtual = await obterOperacaoEnvio(supabase, { chaveOperacao: op.chave_operacao, userId: op.user_id || userId });
      if (opAtual && (opAtual.estado === ESTADOS_ENVIO.CONFIRMADO || opAtual.estado === ESTADOS_ENVIO.RECONCILIADO)) {
        confirmadas++;
        detalhes.push({
          chaveOperacao: opAtual.chave_operacao,
          acao: "confirmado_sem_reenvio",
          estadoFinal: opAtual.estado,
          idMensagemExterno: opAtual.id_mensagem_externo,
          fonteConfirmacao: "outro_worker_concorrente",
        });
        continue;
      }

      // Ausência de confirmação NÃO significa que não foi enviado!
      // Mantém bloqueado em `resultado_incerto` com `requer_revisao_humana = true`.
      await persistirEstadoOperacao(supabase, {
        chaveOperacao: op.chave_operacao,
        userId: op.user_id || userId,
        estado: ESTADOS_ENVIO.RESULTADO_INCERTO,
        ultimoErro:
          op.ultimo_erro ||
          "Ausência de confirmação no gateway; mantido bloqueado para revisão humana.",
        requerRevisaoHumana: true,
        tipoOrigem: op.tipo_origem,
        idOrigem: op.id_origem,
        existente: op,
      });

      mantidasBloqueadas++;
      detalhes.push({
        chaveOperacao: op.chave_operacao,
        acao: "mantido_bloqueado_aguardando_humano",
        estadoFinal: ESTADOS_ENVIO.RESULTADO_INCERTO,
        requerRevisaoHumana: true,
      });
    }
  }

  return {
    totalAnalisadas: operacoes.length,
    confirmadas,
    mantidasBloqueadas,
    // Garantia explícita de projeto: a reconciliação NUNCA dispara reenvios automáticos
    reenviosAutomaticosDisparados: 0,
    detalhes,
  };
}

async function sincronizarConfirmacaoNaOrigem(supabase, { op, idMensagemExterno, agoraIso }) {
  if (!supabase || !op) return;

  if (op.tipo_origem === "rascunho" && op.id_origem) {
    let rascAtual = null;
    try {
      const { data } = await supabase
        .from("rascunhos")
        .select("status, enviado_em")
        .eq("id", op.id_origem)
        .maybeSingle();
      rascAtual = data;
    } catch {}

    const payloadRasc = {
      estado_envio: ESTADOS_ENVIO.RECONCILIADO,
      id_mensagem_externo: idMensagemExterno,
      erro_envio: null,
    };
    // Regra Crítica: NUNCA altera status se for descartado e NUNCA grava enviado_em em rascunho descartado
    if (rascAtual?.status !== "descartado") {
      payloadRasc.enviado_em = rascAtual?.enviado_em || agoraIso;
      // Garante atomicidade em SQL: só altera rascunho se não foi descartado concorrentemente
      let queryRasc = supabase.from("rascunhos").update(payloadRasc).eq("id", op.id_origem);
      if (typeof queryRasc.neq === "function") {
        queryRasc = queryRasc.neq("status", "descartado");
      }
      const resUp = await queryRasc;
      if (Array.isArray(resUp?.data) && resUp.data.length === 0) {
        // Foi descartado concorrentemente entre o select e o update; atualiza somente metadados sem enviado_em
        await supabase.from("rascunhos").update({
          estado_envio: ESTADOS_ENVIO.RECONCILIADO,
          id_mensagem_externo: idMensagemExterno,
        }).eq("id", op.id_origem);
      }
    } else {
      await supabase.from("rascunhos").update(payloadRasc).eq("id", op.id_origem);
    }
  } else if (op.tipo_origem === "followup" && op.id_origem) {
    let folAtual = null;
    try {
      const { data } = await supabase
        .from("solicitacoes_followup")
        .select("status, enviado_em")
        .eq("id", op.id_origem)
        .maybeSingle();
      folAtual = data;
    } catch {}

    const payloadFol = {
      estado_envio: ESTADOS_ENVIO.RECONCILIADO,
      id_mensagem_externo: idMensagemExterno,
      erro_envio: null,
      atualizado_em: agoraIso,
    };
    // Regra Crítica da Missão 02.5 / 02.7: NUNCA sobrescreve 'cancelada' para 'enviada'!
    // Se o follow-up foi cancelado por opt-out ou intervenção humana, preserva 'cancelada'
    // tanto na leitura quanto atomicamente no UPDATE em SQL (evitando corrida entre SELECT e UPDATE).
    if (folAtual?.status !== "cancelada") {
      payloadFol.status = "enviada";
      payloadFol.enviado_em = folAtual?.enviado_em || agoraIso;
      let queryFol = supabase
        .from("solicitacoes_followup")
        .update(payloadFol)
        .eq("id", op.id_origem);
      if (typeof queryFol.neq === "function") {
        queryFol = queryFol.neq("status", "cancelada");
      }
      const resUpFol = await queryFol;
      if (Array.isArray(resUpFol?.data) && resUpFol.data.length === 0) {
        // Foi cancelada concorrentemente no intervalo entre o SELECT e o UPDATE!
        // Preserva 'cancelada' e não preenche enviado_em!
        await supabase
          .from("solicitacoes_followup")
          .update({
            estado_envio: ESTADOS_ENVIO.RECONCILIADO,
            id_mensagem_externo: idMensagemExterno,
            atualizado_em: agoraIso,
          })
          .eq("id", op.id_origem);
      }
    } else {
      await supabase
        .from("solicitacoes_followup")
        .update({
          estado_envio: ESTADOS_ENVIO.RECONCILIADO,
          id_mensagem_externo: idMensagemExterno,
          atualizado_em: agoraIso,
        })
        .eq("id", op.id_origem);
    }
  }

  // Atualiza mensagem 'incerto' para 'enviado' se existir E pertencer inequivocamente a esta operação
  if (op.id_conversa) {
    const { data: msgs } = await supabase
      .from("mensagens")
      .select("id, status_entrega, texto, id_whatsapp, id_mensagem_whatsapp")
      .eq("id_conversa", op.id_conversa)
      .eq("direcao", "enviada");

    const msgIncerta = (msgs ?? []).find(
      (m) =>
        m.status_entrega === "incerto" &&
        (m.id_whatsapp === idMensagemExterno ||
          m.id_mensagem_whatsapp === idMensagemExterno ||
          m.id_whatsapp === op.chave_operacao ||
          m.id_mensagem_whatsapp === op.chave_operacao ||
          (op.id_mensagem_externo && (m.id_whatsapp === op.id_mensagem_externo || m.id_mensagem_whatsapp === op.id_mensagem_externo)) ||
          (!m.id_whatsapp && !m.id_mensagem_whatsapp && m.texto?.trim() === op.texto_envio?.trim()))
    );

    if (msgIncerta) {
      await supabase
        .from("mensagens")
        .update({
          id_whatsapp: idMensagemExterno,
          id_mensagem_whatsapp: idMensagemExterno,
          status_entrega: "enviado",
        })
        .eq("id", msgIncerta.id);
    }
  }
}

/**
 * Permite que um operador humano resolva explicitamente uma operação em `resultado_incerto`
 * após verificar o histórico real da conversa no aparelho/WhatsApp:
 * - `decisao = "confirmar_enviado"`: marca como reconciliado/enviado sem reenviar.
 * - `decisao = "cancelar_envio"`: descarta definitivamente sem reenviar.
 * - `decisao = "autorizar_reenvio_manual"`: libera para `pendente` somente sob ordem humana explícita.
 */
export async function revisarOperacaoHumana({
  supabase,
  chaveOperacao,
  userId = null,
  decisao,
  operadorId = "consultor_humano",
  idMensagemExterno = null,
  justificativa = "",
}) {
  if (!supabase || !chaveOperacao) {
    throw new Error("supabase e chaveOperacao são obrigatórios para revisão humana.");
  }
  if (!operadorId) {
    throw new Error("operadorId é obrigatório para revisão humana.");
  }

  const op = await obterOperacaoEnvio(supabase, { chaveOperacao, userId });
  if (!op) {
    throw new Error(`Operação de envio não encontrada: ${chaveOperacao}`);
  }

  const agoraIso = new Date().toISOString();

  if (decisao === "confirmar_enviado") {
    const idExt = idMensagemExterno || op.id_mensagem_externo || `human_ack_${op.id}`;
    await persistirEstadoOperacao(supabase, {
      chaveOperacao,
      userId: op.user_id || userId,
      estado: ESTADOS_ENVIO.RECONCILIADO,
      idMensagemExterno: idExt,
      resolucaoReconciliacao: `Confirmado por revisão humana (${operadorId}): ${justificativa || "entregue ao cliente"}`,
      requerRevisaoHumana: false,
      reconciliadoPor: operadorId,
      tipoOrigem: op.tipo_origem,
      idOrigem: op.id_origem,
      existente: op,
    });
    await sincronizarConfirmacaoNaOrigem(supabase, {
      op,
      idMensagemExterno: idExt,
      agoraIso,
    });
    quarentenaEmergenciaPosDisparo.delete(chaveOperacao);
    return { ok: true, estado: ESTADOS_ENVIO.RECONCILIADO, reenvioLiberado: false };
  }

  if (decisao === "cancelar_envio") {
    await persistirEstadoOperacao(supabase, {
      chaveOperacao,
      userId: op.user_id || userId,
      estado: ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE,
      ultimoErro: `Cancelado por revisão humana (${operadorId}): ${justificativa || "descartado"}`,
      resolucaoReconciliacao: `Cancelado por revisão humana (${operadorId})`,
      requerRevisaoHumana: false,
      reconciliadoPor: operadorId,
      tipoOrigem: op.tipo_origem,
      idOrigem: op.id_origem,
      existente: op,
    });

    if (op.tipo_origem === "rascunho" && op.id_origem) {
      await supabase
        .from("rascunhos")
        .update({
          status: "descartado",
          enviado_em: agoraIso,
          estado_envio: ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE,
        })
        .eq("id", op.id_origem);
    } else if (op.tipo_origem === "followup" && op.id_origem) {
      await supabase
        .from("solicitacoes_followup")
        .update({
          status: "cancelada",
          rejeicao_motivo: justificativa || "Cancelado em revisão humana pós-timeout",
          estado_envio: ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE,
          atualizado_em: agoraIso,
        })
        .eq("id", op.id_origem);
    }

    quarentenaEmergenciaPosDisparo.delete(chaveOperacao);
    return { ok: true, estado: ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE, reenvioLiberado: false };
  }

  if (decisao === "autorizar_reenvio_manual") {
    await persistirEstadoOperacao(supabase, {
      chaveOperacao,
      userId: op.user_id || userId,
      estado: ESTADOS_ENVIO.PENDENTE,
      ultimoErro: null,
      resolucaoReconciliacao: `Reenvio autorizado manualmente por ${operadorId}: ${justificativa}`,
      requerRevisaoHumana: false,
      reconciliadoPor: operadorId,
      tipoOrigem: op.tipo_origem,
      idOrigem: op.id_origem,
      existente: op,
    });
    quarentenaEmergenciaPosDisparo.delete(chaveOperacao);
    return { ok: true, estado: ESTADOS_ENVIO.PENDENTE, reenvioLiberado: true };
  }

  throw new Error(
    `Decisão de revisão humana inválida: "${decisao}". Use 'confirmar_enviado', 'cancelar_envio' ou 'autorizar_reenvio_manual'.`
  );
}

export function limparQuarentenaEmergenciaParaTestes() {
  quarentenaEmergenciaPosDisparo.clear();
  locksTransacionaisEmCurso.clear();
}
