import { autorizarEnvioAoGrupo, calcularHashDocumentos } from "./aprovacao.js";
import { telefoneAutorizadoNoPiloto, bloquearEnvioGrupoEmPiloto } from "../piloto.js";
import { log } from "../log.js";

/*
  ============================================================================
  ENCAMINHADOR DO DOSSIÊ DE PAGAMENTO — EVOLUTION API
  Dispara o texto aprovado e os documentos para o grupo de WhatsApp oficial
  e atualiza o cliente e o CRM com:
  1. Reserva atômica no banco (concorrência entre workers bloqueada)
  2. Controle individual de idempotência para texto e cada anexo
  3. Verificação estrita de todas as persistências no Supabase
  4. Tratamento explícito de timeout e resultado desconhecido na Evolution
  5. Reconciliação em vez de reenvio cego sob resultado ambíguo
  ============================================================================
*/

/**
 * Detecta se um erro ocorrido na chamada do provedor indica timeout ou resultado desconhecido.
 * Em caso afirmativo, não se pode assumir que a mensagem NÃO foi enviada.
 */
export function ehErroTimeoutOuDesconhecido(err) {
  if (!err) return false;
  const msg = String(err.message || "").toLowerCase();
  const code = String(err.code || "").toUpperCase();
  const name = String(err.name || "");
  return (
    name === "TimeoutError" ||
    name === "AbortError" ||
    code === "ETIMEDOUT" ||
    code === "ECONNRESET" ||
    code === "ECONNABORTED" ||
    code === "EPIPE" ||
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("aborted") ||
    msg.includes("resultado desconhecido") ||
    msg.includes("gateway timeout") ||
    msg.includes("504") ||
    msg.includes("502") ||
    msg.includes("socket hang up")
  );
}

/**
 * Valida a integridade da resposta retornada pela Evolution API.
 */
export function verificarRespostaEnvio(res, tipo) {
  if (res && typeof res === "object") {
    if (
      res.ok === false ||
      res.error ||
      (typeof res.status === "number" && res.status >= 400) ||
      (typeof res.statusCode === "number" && res.statusCode >= 400)
    ) {
      const errDetalhe = res.error || res.message || res.statusText || JSON.stringify(res);
      throw new Error(`Falha no envio de ${tipo}: ${errDetalhe}`);
    }
  }
}

/**
 * Realiza a reserva atômica da operação no Supabase antes de qualquer chamada externa.
 * Garante que dois workers concorrentes não consigam despachar o mesmo dossiê.
 */
export async function reservarOperacaoParaEnvio({ operacao, supabase, workerId = null }) {
  if (!supabase) return operacao;

  const agora = new Date().toISOString();
  const idWorker = workerId || (typeof process !== "undefined" ? process.pid : "worker_desconhecido");
  const tentativaAtual = Number(operacao.tentativas_envio || 0) + 1;
  const historicoAntigo = Array.isArray(operacao.historico_tentativas) ? operacao.historico_tentativas : [];
  const novoHistorico = [
    ...historicoAntigo,
    {
      tentativa: tentativaAtual,
      iniciado_em: agora,
      worker_id: idWorker,
    },
  ];

  let query = supabase
    .from("operacoes_pagamento")
    .update({
      status: "em_encaminhamento",
      tentativas_envio: tentativaAtual,
      ultima_tentativa_em: agora,
      historico_tentativas: novoHistorico,
      atualizado_em: agora,
    })
    .eq("id", operacao.id);

  if (typeof query.in === "function") {
    query = query.in("status", ["aprovado", "erro_envio_parcial"]);
  }
  if (typeof query.select === "function") {
    query = query.select();
  }

  const res = await query;
  if (res?.error) {
    throw new Error(`Falha de persistência ao reservar operação no Supabase: ${res.error.message}`);
  }

  const data = res?.data;
  if (Array.isArray(data)) {
    if (data.length === 0) {
      throw new Error(
        `Concorrência detectada: a operação ${operacao.codigo_operacao || operacao.id} já está em encaminhamento por outro worker ou não possui status elegível ('aprovado' ou 'erro_envio_parcial').`
      );
    }
    return { ...operacao, ...data[0] };
  }

  return {
    ...operacao,
    status: "em_encaminhamento",
    tentativas_envio: tentativaAtual,
    ultima_tentativa_em: agora,
    historico_tentativas: novoHistorico,
  };
}

export async function encaminharDossieAoGrupo({
  operacao: operacaoEntrada,
  documentos = [],
  clienteTelefone,
  instanciaEvolution = null,
  grupoDestinoJid = process.env.GRUPO_PAGAMENTO_JID || null,
  clienteEvolution,
  supabase,
  userId = null,
  workerId = null,
  reconciliado = false,
  permitirGrupoEmPiloto = false,
} = {}) {
  let operacao = operacaoEntrada;

  // 0. Trava de Piloto Controlado: impede encaminhamento de dossiês/documentos para grupo real
  const bloqueioPilotoGrupo = bloquearEnvioGrupoEmPiloto({ permitirGrupoEmPiloto });
  if (bloqueioPilotoGrupo.bloqueado) {
    log.erro(bloqueioPilotoGrupo.motivo);
    throw new Error(bloqueioPilotoGrupo.motivo);
  }

  // 1. Validação estrita de formato do JID do grupo de destino (@g.us obrigatório, rejeita placeholders)
  const grupo = grupoDestinoJid || operacao?.grupo_destino_jid;
  if (!grupo || !grupo.includes("@g.us")) {
    throw new Error(`JID do grupo de pagamento inválido: "${grupo}". Deve ser um grupo do WhatsApp (@g.us).`);
  }
  if (
    grupo.includes("substitua") ||
    grupo.includes("exemplo") ||
    grupo.startsWith("120363000000000000")
  ) {
    throw new Error(
      `JID do grupo de pagamento inválido: "${grupo}". Deve ser um grupo do WhatsApp (@g.us). Não use identificadores de exemplo.`
    );
  }

  // 2. Verificação de reconciliação obrigatória sob resultado desconhecido prévio
  if (operacao?.pendente_reconciliacao && !reconciliado) {
    const msg = `[Dossiê ${operacao.codigo_operacao}] Operação com envio anterior em timeout ou resultado desconhecido na Evolution API. Requer conferência no grupo antes de retentar.`;
    log.erro(msg);
    throw new Error(msg);
  }

  // 3. Verificação de barreira de aprovação humana, integridade HMAC e isolamento multi-tenant (fail-closed)
  const checagem = autorizarEnvioAoGrupo({ operacao, userId });
  if (!checagem.autorizado) {
    log.erro(`[Dossiê ${operacao?.codigo_operacao}] Envio barrado: ${checagem.motivo}`);
    throw new Error(`Envio não autorizado: ${checagem.motivo}`);
  }

  // 4. Validação de integridade dos anexos contra o hash aprovado
  if (operacao.documentos_hash && operacao.documentos_hash !== "sem_documentos") {
    const hashAtual = calcularHashDocumentos(documentos);
    if (hashAtual !== operacao.documentos_hash) {
      const msg = "Violação de integridade documental: os anexos fornecidos para envio divergem dos documentos aprovados.";
      log.erro(`[Dossiê ${operacao?.codigo_operacao}] ${msg}`);
      throw new Error(`Envio não autorizado: ${msg}`);
    }
  }

  // 5. Reserva atômica no banco de dados (impede que 2 workers processem simultaneamente)
  if (supabase) {
    operacao = await reservarOperacaoParaEnvio({ operacao, supabase, workerId });
  }

  const instancia =
    instanciaEvolution ||
    operacao.instancia_evolution ||
    process.env.EVOLUTION_INSTANCIA ||
    null;

  if (clienteEvolution && !instancia) {
    throw new Error("Instância Evolution não configurada para o encaminhamento do dossiê.");
  }

  log.info(`[Dossiê ${operacao.codigo_operacao}] Encaminhando para o grupo ${grupo}...`);

  const documentosEnviados = new Set(
    Array.isArray(operacao.documentos_enviados) ? operacao.documentos_enviados : []
  );
  let textoPagamentoEnviado = Boolean(operacao.texto_pagamento_enviado);

  // 6. Disparo do texto aprovado (com controle idempotente e detecção de timeout)
  if (clienteEvolution?.enviarTexto && !textoPagamentoEnviado) {
    try {
      const resTexto = await clienteEvolution.enviarTexto({
        nomeInstancia: instancia,
        instancia,
        numero: grupo,
        para: grupo,
        texto: operacao.texto_pagamento,
      });
      verificarRespostaEnvio(resTexto, "texto do dossiê");
      textoPagamentoEnviado = true;

      // Persistência obrigatória imediata do texto enviado
      if (supabase) {
        const { error: erroPersistTexto } = await supabase
          .from("operacoes_pagamento")
          .update({
            texto_pagamento_enviado: true,
            pendente_reconciliacao: false,
            grupo_destino_jid: grupo,
            atualizado_em: new Date().toISOString(),
          })
          .eq("id", operacao.id);

        if (erroPersistTexto) {
          throw new Error(
            `Falha crítica de persistência no Supabase após envio do texto: ${erroPersistTexto.message}`
          );
        }
      }
    } catch (errTexto) {
      const ehTimeout = ehErroTimeoutOuDesconhecido(errTexto);
      const agora = new Date().toISOString();
      const detalheErro = ehTimeout
        ? `Timeout no envio de texto do dossiê: resultado desconhecido na Evolution API (${errTexto.message})`
        : `Falha no envio de texto do dossiê: ${errTexto.message}`;

      log.erro(`[Dossiê ${operacao.codigo_operacao}] ${detalheErro}`);

      if (supabase) {
        await supabase
          .from("operacoes_pagamento")
          .update({
            status: "erro_envio_parcial",
            pendente_reconciliacao: ehTimeout,
            texto_pagamento_enviado: false,
            erro_envio: detalheErro,
            grupo_destino_jid: grupo,
            atualizado_em: agora,
          })
          .eq("id", operacao.id);
      }

      const erroLancado = new Error(detalheErro);
      erroLancado.resultadoDesconhecido = ehTimeout;
      erroLancado.pendenteReconciliacao = ehTimeout;
      throw erroLancado;
    }
  }

  // 7. Disparo de cada anexo com rastreamento incremental e idempotente
  const falhasAnexos = [];
  let temResultadoDesconhecidoAnexo = false;

  for (let idx = 0; idx < documentos.length; idx++) {
    const doc = documentos[idx];
    const chaveDoc = String(doc.id || doc.arquivo_nome || doc.tipo_documento || `doc_${idx}`);
    if (documentosEnviados.has(chaveDoc)) {
      continue;
    }

    const midia = doc.arquivo_base64_ou_url || doc.arquivo_url || doc.url;
    if (midia && clienteEvolution?.enviarMedia) {
      const legenda = `Operação ${operacao.codigo_operacao} — ${doc.tipo_documento || doc.tipo || "documento"}`;
      const nomeArquivo = doc.arquivo_nome || doc.nome || "documento.pdf";
      const mimetype = doc.mimetype || "application/pdf";
      try {
        const resMedia = await clienteEvolution.enviarMedia({
          nomeInstancia: instancia,
          instancia,
          numero: grupo,
          para: grupo,
          mediaUrlOuBase64: midia,
          urlOuBase64: midia,
          mediatype: mimetype.startsWith("image/") ? "image" : "document",
          mimetype,
          fileName: nomeArquivo,
          nomeArquivo,
          caption: legenda,
          legenda,
        });
        verificarRespostaEnvio(resMedia, `anexo "${nomeArquivo}"`);
        documentosEnviados.add(chaveDoc);

        // Persistência incremental imediata do anexo confirmado
        if (supabase) {
          const { error: erroPersistDoc } = await supabase
            .from("operacoes_pagamento")
            .update({
              documentos_enviados: Array.from(documentosEnviados),
              atualizado_em: new Date().toISOString(),
            })
            .eq("id", operacao.id);

          if (erroPersistDoc) {
            throw new Error(
              `Falha crítica de persistência no Supabase após anexo "${nomeArquivo}": ${erroPersistDoc.message}`
            );
          }
        }
      } catch (err) {
        const timeoutDoc = ehErroTimeoutOuDesconhecido(err);
        if (timeoutDoc) {
          temResultadoDesconhecidoAnexo = true;
        }
        const descFalha = `${nomeArquivo}: ${timeoutDoc ? "Timeout/Desconhecido — " : ""}${err.message}`;
        log.erro(`[Dossiê] Falha ao enviar anexo "${nomeArquivo}": ${err.message}`);
        falhasAnexos.push(descFalha);
        // Interrompe o envio de anexos subsequentes para manter a ordem e consistência
        break;
      }
    }
  }

  const agora = new Date().toISOString();

  // 8. Se houve falha em anexo, salva 'erro_envio_parcial' e NÃO marca como 'encaminhado'
  if (falhasAnexos.length > 0) {
    if (supabase) {
      const { error: erroUpdateParcial } = await supabase
        .from("operacoes_pagamento")
        .update({
          status: "erro_envio_parcial",
          pendente_reconciliacao: temResultadoDesconhecidoAnexo,
          texto_pagamento_enviado: textoPagamentoEnviado,
          documentos_enviados: Array.from(documentosEnviados),
          erro_envio: falhasAnexos.join("; "),
          grupo_destino_jid: grupo,
          atualizado_em: agora,
        })
        .eq("id", operacao.id);

      if (erroUpdateParcial) {
        log.erro(`Falha ao registrar status de erro parcial: ${erroUpdateParcial.message}`);
      }
    }

    return {
      ok: false,
      status: "erro_envio_parcial",
      resultadoDesconhecido: temResultadoDesconhecidoAnexo,
      pendenteReconciliacao: temResultadoDesconhecidoAnexo,
      documentosEnviados: Array.from(documentosEnviados),
      falhas: falhasAnexos,
    };
  }

  // 9. Atualização final atômica: marca 'encaminhado' e consome a aprovação
  if (supabase) {
    const { error: erroFinal } = await supabase
      .from("operacoes_pagamento")
      .update({
        status: "encaminhado",
        encaminhado_em: agora,
        aprovacao_consumida_em: agora,
        texto_pagamento_enviado: textoPagamentoEnviado,
        documentos_enviados: Array.from(documentosEnviados),
        pendente_reconciliacao: false,
        erro_envio: null,
        grupo_destino_jid: grupo,
        atualizado_em: agora,
      })
      .eq("id", operacao.id);

    if (erroFinal) {
      throw new Error(`Falha de persistência no Supabase ao finalizar encaminhamento: ${erroFinal.message}`);
    }

    // 10. Atualiza a conversa do cliente no CRM
    const { error: erroConversa } = await supabase
      .from("conversas")
      .update({
        etapa: "contrato_encaminhado",
        estagio: "aguardando_gerente",
        so_voce: true,
        atualizado_em: agora,
      })
      .eq("id", operacao.id_conversa);

    if (erroConversa) {
      log.erro(`Falha ao atualizar conversa ${operacao.id_conversa}: ${erroConversa.message}`);
    }
  }

  // 11. Atualiza o cliente no WhatsApp com mensagem de status (se autorizado no piloto)
  if (clienteTelefone && clienteEvolution?.enviarTexto) {
    if (telefoneAutorizadoNoPiloto(clienteTelefone)) {
      const msgCliente =
        "Seu contrato e documentos já foram encaminhados para processamento pelo banco. Assim que houver atualização, te aviso por aqui.";
      try {
        await clienteEvolution.enviarTexto({
          nomeInstancia: instancia,
          instancia,
          numero: clienteTelefone,
          para: clienteTelefone,
          texto: msgCliente,
        });
      } catch (errNotif) {
        log.erro(`[Dossiê] Falha ao notificar cliente ${clienteTelefone}: ${errNotif.message}`);
      }
    } else {
      log.info(`[Piloto] Notificação de status para cliente ${clienteTelefone} omitida (fora da allowlist).`);
    }
  }

  log.destaque(`[Dossiê ${operacao.codigo_operacao}] ✅ Enviado ao grupo de pagamento com sucesso!`);
  return {
    ok: true,
    status: "encaminhado",
    documentosEnviados: Array.from(documentosEnviados),
  };
}
