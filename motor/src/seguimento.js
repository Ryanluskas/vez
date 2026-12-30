import crypto from "node:crypto";
import {
  decidirFollowup,
  ETAPAS_QUE_ESFRIAM,
  ehMensagemRecusaOuNaoContato,
  MAXIMO_DE_FOLLOWUPS,
  ROTULO_DA_ETAPA,
  horarioDecente,
} from "./funil.js";
import { EVENTOS, observadorMudo } from "./observar.js";
import { telefoneAutorizadoNoPiloto } from "./piloto.js";
import { idsMensagensEnviadasPorVez } from "./escuta.js";
import {
  ESTADOS_ENVIO,
  gerarChaveOperacaoEnvio,
  reservarIntencaoEnvio,
  marcarOperacaoEnviando,
  autorizarTransmissaoEnvio,
  confirmarOperacaoEnvio,
  registrarOperacaoResultadoIncerto,
  registrarFalhaDefinitivaEnvio,
  reconciliarOperacoesIncertas,
} from "./persistencia_envios.js";
import { log } from "./log.js";

/*
  ============================================================================
  O SEGUIMENTO SUPERVISIONADO (FOLLOW-UP COM APROVAÇÃO OBRIGATÓRIA)

  Princípio inegociável da CapitalCred:
  Follow-ups externos SEMPRE dependem de aprovação humana no painel.

  1. A IA identifica conversas frias, sugere o momento ideal, o gancho e o texto.
     Cria uma linha na tabela `solicitacoes_followup` com status 'pendente'.
  2. O consultor visualiza a sugestão no painel, pode editar e aprova com 1 clique.
  3. Quando o status vira 'aprovada', o motor despacha pelo WhatsApp e marca
     'enviada' com timestamp oficial.
  4. Se o cliente responder, recusar ou pedir opt-out antes/durante o envio,
     a solicitação é cancelada e nunca sobrescreve o cancelamento.
  ============================================================================
*/

const VARREDURA_SUGESTOES_MS = 10 * 60 * 1000; // 10 minutos
const VARREDURA_ENVIOS_MS = 20 * 1000; // 20 segundos

export function criarSeguimento({
  supabase,
  maestro,
  userId,
  workerId = null,
  observador = observadorMudo(),
}) {
  // Cache em memória complementar ao estado persistente no banco (`operacoes_envio` e `solicitacoes_followup.estado_envio`).
  const followupsResultadoIncerto = new Set();

  /*
    ----------------------------------------------------------------------------
    FASE 1: Identificar inatividade e SUGERIR follow-up (NUNCA envia diretamente)
    ----------------------------------------------------------------------------
  */
  async function varrerSugestoes(agora = new Date()) {
    // Fora do horário comercial nem consulta o banco
    if (!horarioDecente(agora)) return { sugeridas: 0 };

    let query = supabase
      .from("conversas")
      .select(
        "id, telefone, nome, etapa, estagio, atender, seguir, opt_out, so_voce, ultima_mensagem, ultima_direcao, followups_enviados, ultimo_followup_em, ultima_recebida_em, id_conexao, id_chat"
      )
      .eq("atender", true)
      .eq("seguir", true)
      .lt("followups_enviados", MAXIMO_DE_FOLLOWUPS)
      .in("etapa", ETAPAS_QUE_ESFRIAM);

    if (userId && typeof query.eq === "function") {
      query = query.eq("user_id", userId);
    }

    const { data, error } = await query.limit(50);

    if (error) {
      log.erro(`Varredura de sugestões de follow-up parada: ${error.message}`);
      return { sugeridas: 0, erro: error.message };
    }

    let sugeridas = 0;

    for (const conversa of data ?? []) {
      if (conversa.opt_out === true || conversa.so_voce === true) {
        continue;
      }
      if (ehMensagemRecusaOuNaoContato(conversa.ultima_mensagem)) {
        continue;
      }
      // Filtro estrito de Piloto Controlado: se o telefone não estiver autorizado, não gera sugestão
      if (!telefoneAutorizadoNoPiloto(conversa.telefone)) {
        continue;
      }

      const decisao = decidirFollowup(conversa, agora, {
        ultimaRespostaCliente: conversa.ultima_mensagem,
      });
      if (!decisao.seguir) continue;

      // Confere se já existe uma solicitação pendente ou aprovada aguardando envio
      const { count } = await supabase
        .from("solicitacoes_followup")
        .select("id", { count: "exact", head: true })
        .eq("id_conversa", conversa.id)
        .in("status", ["pendente", "aprovada"]);

      if ((count ?? 0) > 0) continue;

      const motivo = `Inatividade na etapa "${
        ROTULO_DA_ETAPA[conversa.etapa] ?? conversa.etapa
      }" (tentativa ${decisao.tentativa} de ${MAXIMO_DE_FOLLOWUPS})`;

      const { error: erroInsert } = await supabase
        .from("solicitacoes_followup")
        .insert({
          user_id: userId,
          id_conversa: conversa.id,
          id_conexao: conversa.id_conexao ?? null,
          mensagem_sugerida: decisao.texto,
          motivo,
          estagio_comercial: conversa.etapa,
          tentativa: decisao.tentativa,
          momento_recomendado: agora.toISOString(),
          status: "pendente",
        });

      if (erroInsert) {
        log.erro(`Erro ao criar sugestão de follow-up para ${conversa.telefone}: ${erroInsert.message}`);
        continue;
      }

      sugeridas++;
      observador.registrar(EVENTOS.SEGUIMENTO, {
        idConversa: conversa.id,
        detalhe: `sugestão de follow-up gerada: tentativa ${decisao.tentativa}/${MAXIMO_DE_FOLLOWUPS}`,
      });

      log.info(
        `💡 Sugestão de follow-up gerada para aprovação (${decisao.tentativa}/${MAXIMO_DE_FOLLOWUPS}) → ${
          conversa.nome ?? conversa.telefone
        }`
      );
    }

    return { sugeridas };
  }

  /*
    ----------------------------------------------------------------------------
    FASE 2: Enviar follow-ups APROVADOS pelo consultor humano no painel
    ----------------------------------------------------------------------------
  */
  async function varrerEnviosAprovados(agora = new Date()) {
    if (!horarioDecente(agora)) return { enviados: 0 };

    let query = supabase
      .from("solicitacoes_followup")
      .select(
        "id, id_conversa, id_conexao, mensagem_sugerida, mensagem_aprovada, tentativa, hash_aprovacao, aprovado_em, criado_em, estado_envio, erro_envio, enviado_em, reservado_em, atualizado_em, worker_envio"
      )
      .eq("status", "aprovada")
      .is("enviado_em", null);

    if (userId && typeof query.eq === "function") {
      query = query.eq("user_id", userId);
    }

    const { data: aprovadas, error } = await query
      .order("criado_em", { ascending: true })
      .limit(10);

    if (error || !aprovadas?.length) return { enviados: 0 };

    let enviados = 0;

    for (const solicitacao of aprovadas) {
      if (
        followupsResultadoIncerto.has(solicitacao.id) ||
        solicitacao.estado_envio === ESTADOS_ENVIO.RESULTADO_INCERTO ||
        String(solicitacao.erro_envio || "").includes("[RESULTADO_INCERTO]")
      ) {
        followupsResultadoIncerto.add(solicitacao.id);
        continue;
      }

      if (
        solicitacao.estado_envio === ESTADOS_ENVIO.CONFIRMADO ||
        solicitacao.estado_envio === ESTADOS_ENVIO.RECONCILIADO ||
        solicitacao.estado_envio === ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE
      ) {
        continue;
      }

      // Se a solicitação foi interrompida em voo ('reservado' ou 'enviando') num processo anterior,
      // só converte para resultado_incerto se a reserva tiver expirado (> 60 segundos).
      // Evita tratar worker ativo concorrente como órfão prematuro (Missão 02.5).
      if (
        solicitacao.estado_envio === ESTADOS_ENVIO.RESERVADO ||
        solicitacao.estado_envio === ESTADOS_ENVIO.ENVIANDO
      ) {
        const TEMPO_EXPIRACAO_RESERVA_MS = 60 * 1000;
        const timestampReserva = solicitacao.reservado_em || solicitacao.atualizado_em;
        const idadeReservaMs = timestampReserva ? agora.getTime() - new Date(timestampReserva).getTime() : 0;
        const ehOrfaoLegitimo = idadeReservaMs > TEMPO_EXPIRACAO_RESERVA_MS;

        if (!ehOrfaoLegitimo) {
          // Outro worker está ativamente processando a operação dentro da janela de validade da reserva
          continue;
        }

        const chaveInterrompida = gerarChaveOperacaoEnvio({
          tipoOrigem: "followup",
          idOrigem: solicitacao.id,
        });
        await registrarOperacaoResultadoIncerto(supabase, {
          chaveOperacao: chaveInterrompida,
          userId,
          idConversa: solicitacao.id_conversa,
          idConexao: solicitacao.id_conexao,
          tipoOrigem: "followup",
          idOrigem: solicitacao.id,
          texto: solicitacao.mensagem_aprovada || solicitacao.mensagem_sugerida || "",
          erro: `Follow-up órfão encontrado em '${solicitacao.estado_envio}' (idade ${Math.round(idadeReservaMs / 1000)}s > 60s); bloqueado para reconciliação.`,
        });
        followupsResultadoIncerto.add(solicitacao.id);
        continue;
      }

      // 1. Expiração da aprovação: autorizações com mais de 24h não devem ser disparadas
      const vinteQuatroHorasMs = 24 * 60 * 60 * 1000;
      if (
        solicitacao.aprovado_em &&
        agora.getTime() - new Date(solicitacao.aprovado_em).getTime() > vinteQuatroHorasMs
      ) {
        await supabase
          .from("solicitacoes_followup")
          .update({
            status: "expirada",
            rejeicao_motivo: "Aprovação expirou após 24 horas sem envio",
            atualizado_em: agora.toISOString(),
          })
          .eq("id", solicitacao.id);
        log.alerta(`Follow-up expirado (>24h) para conversa ${solicitacao.id_conversa}`);
        continue;
      }

      const { data: conversa } = await supabase
        .from("conversas")
        .select(
          "id, telefone, nome, id_conexao, id_chat, ultima_recebida_em, ultima_mensagem, ultima_direcao, atender, seguir, opt_out, estagio, etapa, so_voce"
        )
        .eq("id", solicitacao.id_conversa)
        .maybeSingle();

      const chaveOperacaoFollowup = gerarChaveOperacaoEnvio({
        tipoOrigem: "followup",
        idOrigem: solicitacao.id,
      });

      if (
        !conversa ||
        conversa.opt_out === true ||
        conversa.atender === false ||
        conversa.seguir === false ||
        conversa.etapa === "perdido" ||
        ehMensagemRecusaOuNaoContato(conversa.ultima_mensagem)
      ) {
        const motivoCancelamento = ehMensagemRecusaOuNaoContato(conversa?.ultima_mensagem)
          ? "Cliente recusou ou solicitou não contato"
          : "Conversa foi desativada, silenciada ou solicitou opt-out";
        await registrarFalhaDefinitivaEnvio(supabase, {
          chaveOperacao: chaveOperacaoFollowup,
          userId,
          tipoOrigem: "followup",
          idOrigem: solicitacao.id,
          motivo: motivoCancelamento,
        }).catch(() => {});

        await supabase
          .from("solicitacoes_followup")
          .update({
            status: "cancelada",
            rejeicao_motivo: motivoCancelamento,
            atualizado_em: agora.toISOString(),
          })
          .eq("id", solicitacao.id);
        continue;
      }

      // 1b. Filtro estrito de Piloto Controlado: impede disparo de follow-up para número fora da allowlist
      if (!telefoneAutorizadoNoPiloto(conversa.telefone)) {
        const motivoPiloto = "Telefone fora da allowlist do piloto controlado";
        await registrarFalhaDefinitivaEnvio(supabase, {
          chaveOperacao: chaveOperacaoFollowup,
          userId,
          tipoOrigem: "followup",
          idOrigem: solicitacao.id,
          motivo: motivoPiloto,
        }).catch(() => {});

        await supabase
          .from("solicitacoes_followup")
          .update({
            status: "cancelada",
            rejeicao_motivo: motivoPiloto,
            atualizado_em: agora.toISOString(),
          })
          .eq("id", solicitacao.id);
        log.info(`[Piloto] Follow-up cancelado: ${conversa.nome ?? conversa.telefone} fora da allowlist.`);
        continue;
      }

      // 2. Intervenção humana ativa: se a conversa está com o consultor ou tem rascunho esperando, não manda follow-up
      if (
        conversa.estagio === "aguardando_voce" ||
        conversa.estagio === "rascunho_pronto" ||
        conversa.so_voce === true
      ) {
        const motivoHumano = "Conversa em atendimento manual ativo pelo consultor";
        await registrarFalhaDefinitivaEnvio(supabase, {
          chaveOperacao: chaveOperacaoFollowup,
          userId,
          tipoOrigem: "followup",
          idOrigem: solicitacao.id,
          motivo: motivoHumano,
        }).catch(() => {});

        await supabase
          .from("solicitacoes_followup")
          .update({
            status: "cancelada",
            rejeicao_motivo: motivoHumano,
            atualizado_em: agora.toISOString(),
          })
          .eq("id", solicitacao.id);
        log.info(`Follow-up cancelado: ${conversa.nome ?? conversa.telefone} em atendimento humano.`);
        continue;
      }

      // 3. Se o cliente respondeu depois que o follow-up foi sugerido, cancela
      if (
        conversa.ultima_recebida_em &&
        new Date(conversa.ultima_recebida_em).getTime() > new Date(solicitacao.criado_em).getTime()
      ) {
        const motivoRespondeu = "Cliente já respondeu antes do disparo";
        await registrarFalhaDefinitivaEnvio(supabase, {
          chaveOperacao: chaveOperacaoFollowup,
          userId,
          tipoOrigem: "followup",
          idOrigem: solicitacao.id,
          motivo: motivoRespondeu,
        }).catch(() => {});

        await supabase
          .from("solicitacoes_followup")
          .update({
            status: "cancelada",
            rejeicao_motivo: motivoRespondeu,
            atualizado_em: agora.toISOString(),
          })
          .eq("id", solicitacao.id);
        log.info(`Follow-up cancelado: ${conversa.nome ?? conversa.telefone} já respondeu.`);
        continue;
      }

      const textoParaEnviar = (solicitacao.mensagem_aprovada || solicitacao.mensagem_sugerida || "").trim();

      // 4. Integridade Criptográfica: se houver hash_aprovacao registrado, o texto deve ser idêntico
      if (solicitacao.hash_aprovacao) {
        const hashAtual = crypto.createHash("sha256").update(textoParaEnviar).digest("hex");
        if (hashAtual !== solicitacao.hash_aprovacao) {
          log.erro(`[Follow-up] Violação de integridade criptográfica para ${conversa.nome ?? conversa.telefone}. Envio abortado.`);
          await supabase
            .from("solicitacoes_followup")
            .update({
              status: "rejeitada",
              rejeicao_motivo: "Violação de integridade: texto alterado após aprovação humana",
              erro_envio: "Hash SHA-256 não confere com o texto aprovado",
              atualizado_em: agora.toISOString(),
            })
            .eq("id", solicitacao.id);
          continue;
        }
      }

      const idConexaoAlvo = solicitacao.id_conexao || conversa.id_conexao;
      const whatsapp =
        maestro.clientePara(idConexaoAlvo) ?? maestro.qualquerCliente?.();

      if (!whatsapp) {
        log.alerta(
          `Nenhum WhatsApp conectado para disparar follow-up aprovado de ${
            conversa.nome ?? conversa.telefone
          }`
        );
        continue;
      }
      const destino = conversa.id_chat ?? `${conversa.telefone}@c.us`;

      // 5. Persistência de intenção (Write-Ahead Intent) ANTES do disparo externo
      let reserva;
      try {
        reserva = await reservarIntencaoEnvio({
          supabase,
          userId,
          workerId,
          tipoOrigem: "followup",
          idOrigem: solicitacao.id,
          idConversa: conversa.id,
          idConexao: idConexaoAlvo,
          destino,
          texto: textoParaEnviar,
          estadoOrigemAtual: solicitacao.estado_envio || null,
          erroOrigemAtual: solicitacao.erro_envio || null,
          enviadoEmOrigem: solicitacao.enviado_em || null,
        });
      } catch (erroReserva) {
        log.erro(
          `[Follow-up] Falha ao persistir reserva de envio para ${conversa.telefone} (abortando disparo): ${erroReserva.message}`
        );
        continue;
      }

      if (!reserva.permitido) {
        if (reserva.resultadoIncerto) {
          followupsResultadoIncerto.add(solicitacao.id);
        }
        continue;
      }

      try {
        // Revalidação imediatamente antes do disparo HTTP (Fase 2 - Prevenção de corrida com opt-out/handoff)
        let conversaPreDisparo = null;
        let solicitacaoPreDisparo = null;
        try {
          const { data: cPre } = await supabase
            .from("conversas")
            .select("opt_out, atender, seguir, so_voce, estagio, etapa, ultima_mensagem, ultima_recebida_em")
            .eq("id", conversa.id)
            .maybeSingle();
          conversaPreDisparo = cPre;

          const { data: sPre } = await supabase
            .from("solicitacoes_followup")
            .select("status, enviado_em")
            .eq("id", solicitacao.id)
            .maybeSingle();
          solicitacaoPreDisparo = sPre;
        } catch {}

        if (
          (solicitacaoPreDisparo && solicitacaoPreDisparo.status && solicitacaoPreDisparo.status !== "aprovada") ||
          conversaPreDisparo?.opt_out === true ||
          conversaPreDisparo?.atender === false ||
          conversaPreDisparo?.seguir === false ||
          conversaPreDisparo?.so_voce === true ||
          conversaPreDisparo?.estagio === "aguardando_voce" ||
          conversaPreDisparo?.etapa === "perdido" ||
          ehMensagemRecusaOuNaoContato(conversaPreDisparo?.ultima_mensagem)
        ) {
          const motivoAborto = "Cancelado antes do disparo por opt-out, recusa ou intervenção humana concorrente";
          await registrarFalhaDefinitivaEnvio(supabase, {
            chaveOperacao: reserva.chaveOperacao,
            userId,
            tipoOrigem: "followup",
            idOrigem: solicitacao.id,
            motivo: motivoAborto,
          }).catch(() => {});

          if (!solicitacaoPreDisparo || solicitacaoPreDisparo.status === "aprovada") {
            await supabase
              .from("solicitacoes_followup")
              .update({
                status: "cancelada",
                rejeicao_motivo: motivoAborto,
                atualizado_em: new Date().toISOString(),
              })
              .eq("id", solicitacao.id);
          }
          continue;
        }

        const emVoo = await marcarOperacaoEnviando(supabase, {
          chaveOperacao: reserva.chaveOperacao,
          userId,
          workerId: reserva.workerId,
          tipoOrigem: "followup",
          idOrigem: solicitacao.id,
        });

        if (!emVoo?.ok) {
          continue;
        }

        // Revalidação atômica imediatamente antes do POST de rede (Missão 02.5 / 02.7 - Prevenção de corrida com opt-out)
        let convPrePost = null;
        let solPrePost = null;
        try {
          const qC = supabase
            .from("conversas")
            .select("opt_out, atender, seguir, so_voce, estagio, etapa")
            .eq("id", conversa.id);
          const resC = typeof qC?.maybeSingle === "function" ? await qC.maybeSingle() : typeof qC?.limit === "function" ? await qC.limit(1) : await qC;
          convPrePost = Array.isArray(resC?.data) ? resC.data[0] : resC?.data;

          const qS = supabase
            .from("solicitacoes_followup")
            .select("id, status")
            .eq("id", solicitacao.id);
          const resS = typeof qS?.maybeSingle === "function" ? await qS.maybeSingle() : typeof qS?.limit === "function" ? await qS.limit(1) : await qS;
          solPrePost = Array.isArray(resS?.data) ? resS.data[0] : resS?.data;
        } catch {}

        // Autorização transacional estrita (bloqueia se houve opt-out commitado entre o select e o post)
        const authPrePost = await autorizarTransmissaoEnvio(supabase, {
          chaveOperacao: reserva.chaveOperacao,
          workerId: reserva.workerId,
          idConversa: conversa.id,
          tipoOrigem: "followup",
          idOrigem: solicitacao.id,
          userId,
          texto: textoParaEnviar,
        });

        const canceladoPrePost =
          !authPrePost.autorizada ||
          (solPrePost && solPrePost.status && solPrePost.status !== "aprovada") ||
          convPrePost?.opt_out === true ||
          convPrePost?.atender === false ||
          convPrePost?.seguir === false ||
          convPrePost?.so_voce === true ||
          convPrePost?.estagio === "aguardando_voce" ||
          convPrePost?.etapa === "perdido" ||
          ehMensagemRecusaOuNaoContato(convPrePost?.ultima_mensagem);

        if (canceladoPrePost) {
          log.alerta(
            `[Follow-up] Opt-out ou cancelamento concorrente detectado antes do POST para ${conversa.telefone}. Disparo abortado com zero requisições.`
          );
          if (authPrePost.motivo !== "fencing_token_mismatch") {
            await registrarFalhaDefinitivaEnvio(supabase, {
              chaveOperacao: reserva.chaveOperacao,
              userId,
              tipoOrigem: "followup",
              idOrigem: solicitacao.id,
              motivo: authPrePost.motivo || "opt_out_ou_intervencao_humana_concorrente_pre_post",
            }).catch(() => {});

            await supabase
              .from("solicitacoes_followup")
              .update({
                status: "cancelada",
                rejeicao_motivo: "Cancelado imediatamente antes do POST por opt-out ou intervenção concorrente",
                atualizado_em: new Date().toISOString(),
              })
              .eq("id", solicitacao.id);
          }

          continue;
        }

        const opEnvioPreSocket = {
          userId,
          idConversa: conversa.id,
          chaveOperacao: reserva.chaveOperacao,
          tipoOrigem: "followup",
          idOrigem: solicitacao.id,
          workerId: reserva.workerId,
        };
        let resEnvio = null;
        try {
          resEnvio = await whatsapp.sendMessage(destino, textoParaEnviar, { operacaoEnvio: opEnvioPreSocket });
        } catch (primeiroErro) {
          if (
            !primeiroErro?.resultadoIncerto &&
            (String(primeiroErro.message).includes("does not exist") ||
              String(primeiroErro.message).includes("404")) &&
            maestro.qualquerCliente
          ) {
            const fallbackWhatsapp = maestro.qualquerCliente();
            if (fallbackWhatsapp && fallbackWhatsapp !== whatsapp) {
              log.info(`[Follow-up] Instância falhou com 404. Tentando com conexão ativa...`);
              resEnvio = await fallbackWhatsapp.sendMessage(destino, textoParaEnviar, { operacaoEnvio: opEnvioPreSocket });
            } else {
              throw primeiroErro;
            }
          } else {
            throw primeiroErro;
          }
        }
        const agoraIso = new Date().toISOString();
        const keyId = resEnvio?.keyId || resEnvio?.key?.id || resEnvio?.id || null;

        if (!keyId) {
          const erroSemKey = new Error(
            "[RESULTADO_INCERTO] Gateway respondeu 200 OK sem identificador de mensagem (keyId/id ausente)"
          );
          erroSemKey.resultadoIncerto = true;
          throw erroSemKey;
        }

        idsMensagensEnviadasPorVez.add(keyId);

        const confirmacao = await confirmarOperacaoEnvio(supabase, {
          chaveOperacao: reserva.chaveOperacao,
          userId,
          workerId: reserva.workerId,
          idMensagemExterno: keyId,
          tipoOrigem: "followup",
          idOrigem: solicitacao.id,
          idConversa: conversa.id,
          idConexao: idConexaoAlvo,
          destino,
          texto: textoParaEnviar,
        });

        if (!confirmacao?.ok) {
          log.alerta(`[Follow-up] Confirmação rejeitada (${confirmacao?.motivo || "não confirmada"}) para ${solicitacao.id}; abortando sincronização.`);
          continue;
        }

        try {
          // Revalidação pós-envio (Fase 2 - E03): verifica se houve opt-out, cancelamento ou intervenção humana durante o voo HTTP
          let conversaPosDisparo = null;
          let solicitacaoPosDisparo = null;
          try {
            const { data: cPos } = await supabase
              .from("conversas")
              .select("opt_out, atender, seguir, so_voce, estagio, etapa, ultima_mensagem")
              .eq("id", conversa.id)
              .maybeSingle();
            conversaPosDisparo = cPos;

            const { data: sPos } = await supabase
              .from("solicitacoes_followup")
              .select("status, rejeicao_motivo")
              .eq("id", solicitacao.id)
              .maybeSingle();
            solicitacaoPosDisparo = sPos;
          } catch {}

          const canceladoConcorrentemente =
            (solicitacaoPosDisparo && solicitacaoPosDisparo.status && solicitacaoPosDisparo.status !== "aprovada") ||
            conversaPosDisparo?.opt_out === true ||
            conversaPosDisparo?.atender === false ||
            conversaPosDisparo?.seguir === false ||
            conversaPosDisparo?.so_voce === true ||
            conversaPosDisparo?.estagio === "aguardando_voce" ||
            conversaPosDisparo?.etapa === "perdido";

          if (canceladoConcorrentemente) {
            // NUNCA sobrescreve 'cancelada' ou opt_out concorrente para 'enviada'
            if (solicitacaoPosDisparo?.status !== "cancelada") {
              await supabase
                .from("solicitacoes_followup")
                .update({
                  status: "cancelada",
                  rejeicao_motivo:
                    solicitacaoPosDisparo?.rejeicao_motivo ||
                    "Cancelamento ou opt-out concorrente detectado durante o disparo",
                  atualizado_em: agoraIso,
                })
                .eq("id", solicitacao.id);
            }
            // Garante trilha de auditoria: o envio físico ocorreu no gateway, portanto mensagens deve registrar (Fase 1 / BL-01)
            try {
              await supabase.from("mensagens").insert({
                user_id: userId,
                id_conversa: conversa.id,
                id_whatsapp: keyId,
                id_mensagem_whatsapp: keyId,
                status_entrega: "enviado",
                direcao: "enviada",
                texto: textoParaEnviar,
              });
            } catch {}
            log.alerta(
              `[Follow-up] Cancelamento/opt-out concorrente preservado para solicitação ${solicitacao.id} (status mantido como 'cancelada' e mensagem registrada em auditoria).`
            );
            continue;
          }

          let queryUpdateSol = supabase
            .from("solicitacoes_followup")
            .update({
              status: "enviada",
              enviado_em: agoraIso,
              atualizado_em: agoraIso,
            })
            .eq("id", solicitacao.id);

          if (typeof queryUpdateSol?.eq === "function") {
            queryUpdateSol = queryUpdateSol.eq("status", "aprovada");
          }
          if (typeof queryUpdateSol?.select === "function") {
            queryUpdateSol = queryUpdateSol.select("id, status");
          }

          const resUpdateSol = await queryUpdateSol;

          if (resUpdateSol?.error) {
            throw new Error(resUpdateSol.error.message);
          }

          if (Array.isArray(resUpdateSol?.data) && resUpdateSol.data.length === 0) {
            log.alerta(
              `[Follow-up] Solicitação ${solicitacao.id} não estava mais 'aprovada' no commit pós-envio; preservando estado concorrente.`
            );
            continue;
          }

          await supabase
            .from("conversas")
            .update({
              followups_enviados: solicitacao.tentativa,
              ultimo_followup_em: agoraIso,
              ultima_mensagem: textoParaEnviar,
              atualizado_em: agoraIso,
              ...(solicitacao.tentativa >= MAXIMO_DE_FOLLOWUPS ? { etapa: "perdido" } : {}),
            })
            .eq("id", conversa.id);

          await supabase.from("mensagens").insert({
            user_id: userId,
            id_conversa: conversa.id,
            id_whatsapp: keyId,
            id_mensagem_whatsapp: keyId,
            status_entrega: "enviado",
            direcao: "enviada",
            texto: textoParaEnviar,
          });
        } catch (erroBancoPosDisparo) {
          followupsResultadoIncerto.add(solicitacao.id);
          await registrarOperacaoResultadoIncerto(supabase, {
            chaveOperacao: reserva.chaveOperacao,
            userId,
            idConversa: conversa.id,
            idConexao: idConexaoAlvo,
            tipoOrigem: "followup",
            idOrigem: solicitacao.id,
            destino,
            texto: textoParaEnviar,
            erro: `Envio entregue ao gateway (${keyId || "sem_id"}), mas banco falhou ao gravar pós-envio: ${erroBancoPosDisparo.message}`,
          });
          log.erro(
            `[Follow-up] Queda de banco após disparo (${solicitacao.id}). Operação bloqueada em resultado_incerto.`
          );
          continue;
        }

        if (confirmacao?.erroBancoPosEnvio || confirmacao?.resultadoIncerto) {
          followupsResultadoIncerto.add(solicitacao.id);
        }

        observador.registrar(EVENTOS.SEGUIMENTO, {
          idConversa: conversa.id,
          detalhe: `follow-up aprovado enviado (tentativa ${solicitacao.tentativa} de ${MAXIMO_DE_FOLLOWUPS})`,
        });

        log.info(
          `↻ Follow-up supervisionado enviado (${solicitacao.tentativa}/${MAXIMO_DE_FOLLOWUPS}) → ${
            conversa.nome ?? conversa.telefone
          }`
        );
        enviados++;
      } catch (erro) {
        const erroStr = String(erro?.message || "");
        const ehDefinitivo =
          !erro?.resultadoIncerto &&
          /\b(?:400|401|403|404|422)\b|unauthorized|forbidden|bad request/i.test(erroStr);
        const ehIncerto = Boolean(erro?.resultadoIncerto || !ehDefinitivo);

        if (ehIncerto) {
          followupsResultadoIncerto.add(solicitacao.id);
          await registrarOperacaoResultadoIncerto(supabase, {
            chaveOperacao: reserva.chaveOperacao,
            userId,
            idConversa: conversa.id,
            idConexao: idConexaoAlvo,
            tipoOrigem: "followup",
            idOrigem: solicitacao.id,
            destino,
            texto: textoParaEnviar,
            erro: erro.message,
          });
        } else {
          await registrarFalhaDefinitivaEnvio(supabase, {
            chaveOperacao: reserva.chaveOperacao,
            userId,
            tipoOrigem: "followup",
            idOrigem: solicitacao.id,
            motivo: erro.message,
          }).catch(() => {});
        }

        const erroFormatado = ehIncerto
          ? String(erro.message || "").startsWith("[RESULTADO_INCERTO]")
            ? erro.message
            : `[RESULTADO_INCERTO] ${erro.message}`
          : erro.message;

        await supabase
          .from("solicitacoes_followup")
          .update({
            erro_envio: erroFormatado,
            atualizado_em: new Date().toISOString(),
          })
          .eq("id", solicitacao.id);

        observador.registrar(EVENTOS.ERRO, {
          idConversa: conversa.id,
          ok: false,
          resultadoIncerto: ehIncerto,
          detalhe: `falha no envio de follow-up aprovado: ${erro.message}`,
        });
        log.erro(`Falha no envio de follow-up para ${conversa.telefone}: ${erro.message}`);
      }
    }

    return { enviados };
  }

  return {
    varrerSugestoes,
    varrerEnviosAprovados,
    reconciliarEnvios(consultarEvidenciaGateway = null) {
      return reconciliarOperacoesIncertas({
        supabase,
        userId,
        consultarEvidenciaGateway:
          consultarEvidenciaGateway || maestro?.consultarEvidenciaEntrega || null,
      });
    },
    followupsEmQuarentena() {
      return Array.from(followupsResultadoIncerto);
    },
    liberarQuarentenaFollowup(idSolicitacao) {
      return followupsResultadoIncerto.delete(idSolicitacao);
    },
    ligar() {
      const relogioSugestoes = setInterval(() => {
        varrerSugestoes().catch((e) =>
          log.erro(`varredura de sugestões de follow-up: ${e.message}`)
        );
      }, VARREDURA_SUGESTOES_MS);

      const relogioEnvios = setInterval(() => {
        varrerEnviosAprovados().catch((e) =>
          log.erro(`varredura de envios de follow-up aprovados: ${e.message}`)
        );
      }, VARREDURA_ENVIOS_MS);

      relogioSugestoes.unref?.();
      relogioEnvios.unref?.();

      return () => {
        clearInterval(relogioSugestoes);
        clearInterval(relogioEnvios);
      };
    },
  };
}
