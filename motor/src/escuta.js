import fs from "node:fs";
import path from "node:path";
import { tentar } from "./resiliencia.js";
import { EVENTOS, observadorMudo } from "./observar.js";
import * as respostas from "./respostas.js";
import { telefoneAutorizadoNoPiloto, ehModoPilotoObrigatorio } from "./piloto.js";
import { validarIntegridadeFinanceiraParaAudio } from "./voz/hibrido.js";
import { decidirCanalEnvio, normalizarModoVoz } from "./voz/politica_canal.js";
import {
  ehItemExplicitamenteAprovado,
  ehItemRejeitado,
  inferirFinalidadeComercial,
  selecionarAudioOriginalAprovado,
} from "./voz/biblioteca_originais.js";
import { criarPersistenciaAudio } from "./voz/persistencia_audio.js";
import { ORIGENS_MENSAGEM } from "./persistencia_envios.js";
import {
  ESTADOS_ENVIO,
  LEASE_OPERACAO_ENVIO_MS,
  reservarIntencaoEnvio,
  marcarOperacaoEnviando,
  autorizarTransmissaoEnvio,
  confirmarOperacaoEnvio,
  registrarOperacaoResultadoIncerto,
  registrarFalhaDefinitivaEnvio,
  reconciliarOperacoesIncertas,
} from "./persistencia_envios.js";
import { log } from "./log.js";
import { valorConfiavel } from "./valores.js";
import { estaPausado } from "./operacao/pausa_emergencia.js";

/*
  O motor tambem escuta o painel, nao so o WhatsApp.

  Duas filas de trabalho vem de la:
    1. pendencia que voce acabou de responder  -> vira rascunho no seu tom
    2. rascunho que voce aprovou               -> vai pro WhatsApp do cliente

  Realtime pra ser instantaneo, e uma varredura a cada 15s como rede de
  seguranca: se o socket cair enquanto voce aprova, nada fica preso.
*/

const VARREDURA_MS = 2_000;

export const idsMensagensEnviadasPorVez = new Set();

export function criarEscuta({
  supabase,
  fluxo,
  maestro,
  userId,
  workerId = null,
  observador = observadorMudo(),
}) {
  // Ids em processamento agora. Sem isso, o realtime e a varredura podem
  // pegar a mesma linha ao mesmo tempo e a cliente recebe a mensagem duas vezes.
  const naMao = new Set();
  // Rascunhos cujo envio terminou em timeout (resultadoIncerto) ficam em quarentena
  // para impedir reenvio automático cego a cada 2s até reconciliação.
  const rascunhosResultadoIncerto = new Set();
  // Persistência de áudio e estado de canal (sobrevive à reinicialização do motor - P0-5).
  const persistenciaAudio = criarPersistenciaAudio();

  async function comTrava(id, tarefa) {
    if (naMao.has(id)) return;
    naMao.add(id);
    try {
      await tarefa();
    } catch (erro) {
      log.erro(erro.message);
    } finally {
      naMao.delete(id);
    }
  }

  /* ---------- 1. pendencias respondidas -> rascunho ---------- */

  /*
    ==================================================================
    A FILA PARAVA DE FUNCIONAR NA DÉCIMA RESPOSTA

    Bug encontrado numa conversa real, e ele mata o produto em silêncio.

    Esta varredura pegava as 10 pendências respondidas MAIS ANTIGAS e
    pulava as que já tinham virado rascunho. Só que "já virou rascunho"
    não mudava nada no banco: a linha continuava 'respondida' para
    sempre, e continuava ocupando a janela das 10 mais antigas.

    Ou seja: assim que o consultor acumulava 10 respostas dadas na Fila,
    a janela ficava cheia de trabalho JÁ FEITO e nenhuma resposta nova
    chegava ao cliente. Nunca mais. Sem erro no log e sem alerta — ele
    responde no painel, o painel mostra tudo certo, e o cliente não
    recebe nada.

    Duas mudanças:

      MAIS NOVA PRIMEIRO. A resposta que o consultor acabou de dar é a
      que o cliente está esperando agora. Antiga que não processou já
      perdeu a hora; nova que não processa é cliente no vácuo.

      JANELA MAIOR. 10 era pequeno demais pra absorver o histórico. Com
      60 e a ordem invertida, precisaria de 60 respostas presas ao mesmo
      tempo pra travar de novo.

    O conserto definitivo é a pendência saber que terminou — um estado
    'concluida' em vez de ficar 'respondida' pra sempre. Está escrito em
    banco/21_pendencia_concluida.sql e espera aprovação, porque mexe no
    esquema do banco de produção.
    ==================================================================
  */
  async function varrerPendenciasRespondidas() {
    let query = supabase
      .from("pendencias")
      .select("id, id_conversa, pergunta, resposta, categoria")
      .eq("status", "respondida")
      .not("resposta", "is", null);

    if (userId) {
      query = query.eq("user_id", userId);
    }

    const { data, error } = await query
      .order("respondida_em", { ascending: false })
      .limit(60);

    if (error || !data?.length) return;

    let feitas = 0;

    for (const pendencia of data) {
      // Ja virou rascunho? Entao essa ja foi tratada.
      const { count } = await supabase
        .from("rascunhos")
        .select("id", { count: "exact", head: true })
        .eq("id_pendencia", pendencia.id);

      if ((count ?? 0) > 0) continue;

      await comTrava(pendencia.id, () =>
        fluxo.transformarRespostaEmRascunho(pendencia)
      );

      // Nao segura a varredura inteira num lote grande de atrasadas.
      if (++feitas >= 10) return;
    }
  }

  /* ---------- 2. rascunhos aprovados -> WhatsApp ---------- */

  async function varrerRascunhosAprovados() {
    let query = supabase
      .from("rascunhos")
      .select("id, id_conversa, id_pendencia, texto_sugerido, categoria, automatico, origem, estado_envio, erro_envio, enviado_em, reservado_em, atualizado_em, worker_envio")
      .eq("status", "aprovado")
      .is("enviado_em", null);

    if (userId) {
      query = query.eq("user_id", userId);
    }

    const { data, error } = await query
      .order("criado_em", { ascending: true })
      .limit(10);

    if (error || !data?.length) return;

    for (const rascunho of data) {
      if (rascunhosResultadoIncerto.has(rascunho.id)) {
        continue;
      }
      if (
        rascunho.estado_envio === ESTADOS_ENVIO.RESULTADO_INCERTO ||
        String(rascunho.erro_envio || "").includes("[RESULTADO_INCERTO]")
      ) {
        rascunhosResultadoIncerto.add(rascunho.id);
        continue;
      }
      if (
        rascunho.estado_envio === ESTADOS_ENVIO.CONFIRMADO ||
        rascunho.estado_envio === ESTADOS_ENVIO.RECONCILIADO ||
        rascunho.estado_envio === ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE
      ) {
        continue;
      }
      // Se outro worker está ativamente reservando em pré-voo e a lease está válida, não interfere (BL-02)
      if (rascunho.estado_envio === ESTADOS_ENVIO.RESERVADO) {
        const tsRef = rascunho.reservado_em || rascunho.atualizado_em;
        const idadeMs = tsRef ? Date.now() - new Date(tsRef).getTime() : 0;
        if (idadeMs < LEASE_OPERACAO_ENVIO_MS) {
          continue;
        }
      }
      await comTrava(rascunho.id, () => enviar(rascunho));
    }
  }

  async function enviar(rascunho) {
    let query = supabase
      .from("conversas")
      .select("id, telefone, nome, id_conexao, id_chat, opt_out, atender, so_voce, estagio")
      .eq("id", rascunho.id_conversa);

    if (userId) {
      query = query.eq("user_id", userId);
    }

    const { data: conversa } = await query.maybeSingle();

    if (!conversa) throw new Error("rascunho aprovado sem conversa; pulei");

    // Botão de Emergência persistente: nunca envia nada durante pausa manual (global/instância/conversa/cliente).
    const pausaAtiva = estaPausado({
      instancia: conversa.id_conexao,
      conversa: conversa.id,
      cliente: conversa.telefone,
      modulo: "envio",
    });
    if (pausaAtiva.pausado) {
      log.info(`[Pausa Emergência:${pausaAtiva.escopo}] Envio do rascunho ${rascunho.id} segurado (${pausaAtiva.motivo}).`);
      return;
    }

    // Conformidade LGPD estrita no disparo: nunca envia mensagens para contato em opt-out (exceto a confirmação única de descadastramento)
    if (conversa.opt_out === true && rascunho.categoria !== "opt_out") {
      log.info(`[LGPD Opt-Out] Rascunho descartado na fila de envio para ${conversa.nome ?? conversa.telefone} (opt_out ativo).`);
      await supabase
        .from("rascunhos")
        .update({ enviado_em: new Date().toISOString(), status: "descartado" })
        .eq("id", rascunho.id);
      await registrarFalhaDefinitivaEnvio(supabase, {
        chaveOperacao: `rascunho:${rascunho.id}`,
        userId,
        tipoOrigem: "rascunho",
        idOrigem: rascunho.id,
        motivo: "opt_out_ativo",
      }).catch(() => {});
      return;
    }

    // Intervenção humana durante envio pendente: se o consultor assumiu a conversa (so_voce=true),
    // rascunhos automáticos pendentes são cancelados antes de sair para não atropelar o humano.
    if (
      conversa.so_voce === true &&
      rascunho.automatico === true &&
      rascunho.categoria !== "opt_out" &&
      rascunho.categoria !== "humano" &&
      !respostas.ehAvisoDeQueVaiVerificar(rascunho.texto_sugerido)
    ) {
      log.info(
        `[Intervenção Humana] Rascunho automático descartado para ${conversa.nome ?? conversa.telefone}: consultor assumiu a conversa (so_voce=true).`
      );
      await supabase
        .from("rascunhos")
        .update({ enviado_em: new Date().toISOString(), status: "descartado" })
        .eq("id", rascunho.id);
      await registrarFalhaDefinitivaEnvio(supabase, {
        chaveOperacao: `rascunho:${rascunho.id}`,
        userId,
        tipoOrigem: "rascunho",
        idOrigem: rascunho.id,
        motivo: "intervencao_humana_ativa",
      }).catch(() => {});
      return;
    }

    // Filtro de Piloto Controlado: se for envio automático ou modo piloto obrigatório e o número não for autorizado, descarta
    if ((rascunho.automatico || ehModoPilotoObrigatorio()) && !telefoneAutorizadoNoPiloto(conversa.telefone)) {
      log.info(`[Piloto Restrito] Rascunho automático descartado para ${conversa.nome ?? conversa.telefone}: fora da allowlist.`);
      await supabase
        .from("rascunhos")
        .update({ enviado_em: new Date().toISOString(), status: "descartado" })
        .eq("id", rascunho.id);
      await registrarFalhaDefinitivaEnvio(supabase, {
        chaveOperacao: `rascunho:${rascunho.id}`,
        userId,
        tipoOrigem: "rascunho",
        idOrigem: rascunho.id,
        motivo: "fora_allowlist_piloto",
      }).catch(() => {});
      return;
    }

    /*
      Proibida troca automática de instância (P0-2): toda conversa permanece
      vinculada à sua instância original. Se offline, mantém o rascunho pendente
      aguardando reconexão em vez de disparar por outro número.
    */
    const whatsapp = conversa.id_conexao ? maestro.clientePara(conversa.id_conexao) : null;

    if (!whatsapp) {
      log.alerta(
        `[Escuta] Instância original ${conversa.id_conexao ?? "ausente"} offline; rascunho ${rascunho.id} mantido pendente aguardando reconexão.`
      );
      return;
    }

    /*
      Enviar pelo id original da conversa. Reconstruir "telefone@c.us" nao
      alcanca contato que so existe como @lid — e hoje sao 97% deles.
    */
    const destino = conversa.id_chat ?? `${conversa.telefone}@c.us`;

    // FASE 1 (Missão 02.3 / 02.4): Persiste intenção (`reservado` -> `enviando`) ANTES do envio externo.
    // Impede duplicidade após reboot, queda de processo entre reserva e envio, ou concorrência entre workers.
    const reserva = await reservarIntencaoEnvio({
      supabase,
      userId,
      workerId,
      tipoOrigem: "rascunho",
      idOrigem: rascunho.id,
      idConversa: conversa.id,
      idConexao: conversa.id_conexao,
      destino,
      texto: rascunho.texto_sugerido,
      estadoOrigemAtual: rascunho.estado_envio,
      erroOrigemAtual: rascunho.erro_envio,
      enviadoEmOrigem: rascunho.enviado_em,
      origemAutoria: rascunho.automatico ? ORIGENS_MENSAGEM.VEZ_AUTOMATICO : ORIGENS_MENSAGEM.VEZ_APROVADO,
      idMensagemEntrada: rascunho.id_pendencia || rascunho.id_mensagem_entrada || null,
      finalidadeComercial: rascunho.categoria || null,
    });

    if (!reserva.permitido) {
      if (reserva.resultadoIncerto) {
        rascunhosResultadoIncerto.add(rascunho.id);
        log.alerta(
          `[Escuta] Reenvio bloqueado por persistência (${reserva.motivo}): rascunho ${rascunho.id} aguarda reconciliação.`
        );
      }
      return;
    }

    // Revalidação pré-disparo (Fase 2): garante que opt-out ou handoff ocorrido entre a leitura inicial e a reserva seja respeitado
    try {
      let qConv = supabase
        .from("conversas")
        .select("id, opt_out, atender, so_voce, estagio")
        .eq("id", conversa.id);
      if (userId && typeof qConv.eq === "function") qConv = qConv.eq("user_id", userId);
      const { data: convRecente } = await qConv.maybeSingle();

      if (convRecente?.opt_out === true && rascunho.categoria !== "opt_out") {
        await supabase
          .from("rascunhos")
          .update({ status: "descartado" })
          .eq("id", rascunho.id);
        await registrarFalhaDefinitivaEnvio(supabase, {
          chaveOperacao: reserva.chaveOperacao,
          userId,
          tipoOrigem: "rascunho",
          idOrigem: rascunho.id,
          motivo: "opt_out_concorrente_pre_disparo",
        }).catch(() => {});
        return;
      }

      if (
        convRecente?.so_voce === true &&
        rascunho.automatico === true &&
        rascunho.categoria !== "opt_out" &&
        rascunho.categoria !== "humano" &&
        !respostas.ehAvisoDeQueVaiVerificar(rascunho.texto_sugerido)
      ) {
        await supabase
          .from("rascunhos")
          .update({ status: "descartado" })
          .eq("id", rascunho.id);
        await registrarFalhaDefinitivaEnvio(supabase, {
          chaveOperacao: reserva.chaveOperacao,
          userId,
          tipoOrigem: "rascunho",
          idOrigem: rascunho.id,
          motivo: "intervencao_humana_concorrente_pre_disparo",
        }).catch(() => {});
        return;
      }
    } catch {}

    const emVoo = await marcarOperacaoEnviando(supabase, {
      chaveOperacao: reserva.chaveOperacao,
      userId,
      workerId: reserva.workerId,
      tipoOrigem: "rascunho",
      idOrigem: rascunho.id,
    });

    if (!emVoo?.ok) {
      return;
    }

    // Revalidação atômica imediatamente antes do POST de rede (Missão 02.5 / 02.7 - Prevenção de corrida com opt-out)
    let convPrePost = null;
    let rascPrePost = null;
    try {
      let qC = supabase.from("conversas").select("opt_out, atender, seguir, so_voce, estagio, etapa").eq("id", conversa.id);
      if (userId && typeof qC.eq === "function") qC = qC.eq("user_id", userId);
      const { data: c } = await qC.maybeSingle();
      convPrePost = c;

      const { data: r } = await supabase.from("rascunhos").select("id, status").eq("id", rascunho.id).maybeSingle();
      rascPrePost = r;
    } catch {}

    const authPrePost = await autorizarTransmissaoEnvio(supabase, {
      chaveOperacao: reserva.chaveOperacao,
      workerId: reserva.workerId,
      idConversa: conversa.id,
      tipoOrigem: "rascunho",
      idOrigem: rascunho.id,
      userId,
      categoria: rascunho.categoria,
      texto: rascunho.texto_sugerido,
    });

    // Se o rascunho for de solicitação de documentos (ou o texto contiver pedido de documentos), valida vigência da simulação em memória (P0-06).
    // Tutoriais puramente orientativos (categoria "orientacao" sem verbo de solicitação) explicam onde o cliente encontra o arquivo sem exigir envio.
    const pedeVerboEnvio =
      /\b(?:manda|mande|mandar|envie|envia|enviar|anexe|anexar|encaminhe|encaminhar|preciso\s+(?:de|que)|me\s+passa)\b/i.test(
        rascunho.texto_sugerido
      );
    const pedeDocumentos =
      rascunho.categoria === "documentos" ||
      (rascunho.categoria !== "orientacao" &&
        /\b(?:contracheque|rg|cnh|document(?:o|os)|holerite)\b/i.test(rascunho.texto_sugerido)) ||
      (rascunho.categoria === "orientacao" &&
        pedeVerboEnvio &&
        /\b(?:contracheque|rg|cnh|document(?:o|os)|holerite)\b/i.test(rascunho.texto_sugerido));

    if (pedeDocumentos) {
      let memConversa = null;
      try {
        const { data: memData } = await supabase
          .from("memoria")
          .select("simulacao")
          .eq("id_conversa", conversa.id)
          .maybeSingle();
        memConversa = memData;
      } catch {}
      const conf = valorConfiavel(memConversa);
      if (!conf.tem) {
        log.alerta(`[Escuta] Rascunho com pedido de documentos para ${conversa.telefone} descartado: simulação ausente ou não confiável (${conf.porque}).`);
        await supabase.from("rascunhos").update({ status: "descartado" }).eq("id", rascunho.id);
        await registrarFalhaDefinitivaEnvio(supabase, {
          chaveOperacao: reserva.chaveOperacao,
          userId,
          tipoOrigem: "rascunho",
          idOrigem: rascunho.id,
          motivo: `simulacao_invalida_ou_expirada: ${conf.porque}`,
        }).catch(() => {});
        return;
      }
    }

    const ehRascunhoOptOut = rascunho.categoria === "opt_out";
    const ehRascunhoHandoff = rascunho.categoria === "humano";
    const canceladoPrePost =
      !authPrePost.autorizada ||
      (!ehRascunhoOptOut && convPrePost?.opt_out === true) ||
      (!ehRascunhoOptOut && convPrePost?.atender === false) ||
      (convPrePost?.so_voce === true && rascunho.automatico === true && !ehRascunhoOptOut && !ehRascunhoHandoff) ||
      rascPrePost?.status === "descartado";

    if (canceladoPrePost) {
      log.alerta(`[Escuta] Opt-out ou cancelamento concorrente detectado antes do POST para ${conversa.telefone}. Disparo abortado com zero requisições.`);
      if (authPrePost.motivo !== "fencing_token_mismatch") {
        await registrarFalhaDefinitivaEnvio(supabase, {
          chaveOperacao: reserva.chaveOperacao,
          userId,
          tipoOrigem: "rascunho",
          idOrigem: rascunho.id,
          motivo: authPrePost.motivo || "opt_out_ou_intervencao_humana_concorrente_pre_post",
        }).catch(() => {});

        await supabase
          .from("rascunhos")
          .update({ status: "descartado" })
          .eq("id", rascunho.id);
      }

      return;
    }

    /*
      Envia após registrar a intenção. Se houver timeout ou falha ambígua pós-POST,
      marca resultado_incerto no banco para bloquear qualquer tentativa futura até reconciliação.
    */
    const opEnvioPreSocket = {
      userId,
      idConversa: conversa.id,
      chaveOperacao: reserva.chaveOperacao,
      tipoOrigem: "rascunho",
      idOrigem: rascunho.id,
      workerId: reserva.workerId,
    };

    async function tentarSintetizarAudioParaWhatsapp() {
      const textoLimpo = String(rascunho.texto_sugerido || "").trim();
      const modoVoz = normalizarModoVoz(process.env.VEZ_VOZ_MODO);
      const estadoCanal = persistenciaAudio.lerEstadoCanal(conversa.id);
      const idMensagemEntrada = rascunho.id_pendencia || rascunho.id_mensagem_entrada || null;
      const conversaCtx = {
        ...conversa,
        opt_out: convPrePost?.opt_out ?? conversa.opt_out,
        atender: convPrePost?.atender ?? conversa.atender,
        so_voce: convPrePost?.so_voce ?? conversa.so_voce,
        estagio: convPrePost?.estagio ?? conversa.estagio,
        etapa: convPrePost?.etapa ?? conversa.etapa,
      };

      // Bloqueio persistente contra duplicidade de áudio (sobrevive a reinício - P0-5)
      const checkDupAudio = persistenciaAudio.verificarDuplicidadeAudio({
        idConversa: conversa.id,
        idMensagemEntrada,
        texto: textoLimpo,
      });
      if (checkDupAudio.bloqueado) {
        log.info(`[Vez Voice] Envio bloqueado (${checkDupAudio.motivo}) → ${conversa.nome ?? conversa.telefone}`);
        return { bloqueadoDuplicidade: true, motivo: checkDupAudio.motivo };
      }

      const vozUrl = (process.env.VEZ_VOZ_URL || "http://127.0.0.1:8090").replace(/\/+$/, "");
      const vozAtiva = process.env.VEZ_VOZ_ATIVA === "1";
      const finalidadeComercial = inferirFinalidadeComercial({
        categoria: rascunho.categoria || "",
        texto: textoLimpo,
        etapa: conversaCtx.etapa || "",
      });

      // Consulta biblioteca tanto no modo `seletivo` quanto em `somente_originais`
      let originalHumano = null;
      let sinteticoAprovado = null;
      let audioSinteticoRejeitado = false;
      let servicoVozDisponivel = false;
      const vozId = process.env.GEMINI_TTS_VOICE_ID || "voice_5e26whak38o9";
      const textoNorm = textoLimpo.toLowerCase().replace(/\s+/g, " ");

      if (vozAtiva && modoVoz !== "desligado") {
        try {
          const rBib = await fetch(`${vozUrl}/biblioteca?categoria=todos`, {
            signal: AbortSignal.timeout(4_000),
          });
          if (rBib.ok) {
            servicoVozDisponivel = true;
            const bib = await rBib.json();
            const itens = Array.isArray(bib?.itens) ? bib.itens : [];

            originalHumano = selecionarAudioOriginalAprovado(itens, {
              textoAlvo: textoLimpo,
              finalidadeAlvo: finalidadeComercial,
              nomeCliente: conversa.nome || "",
            });

            if (!originalHumano) {
              audioSinteticoRejeitado = itens.some(
                (i) =>
                  i.categoria !== "original" &&
                  ehItemRejeitado(i) &&
                  String(i.texto || "").trim().toLowerCase().replace(/\s+/g, " ") === textoNorm &&
                  (!i.voz || i.voz === vozId)
              );
              sinteticoAprovado =
                itens.find(
                  (i) =>
                    i.categoria !== "original" &&
                    ehItemExplicitamenteAprovado(i) &&
                    String(i.texto || "").trim().toLowerCase().replace(/\s+/g, " ") === textoNorm
                ) || null;
            }
          }
        } catch {
          servicoVozDisponivel = false;
        }
      }

      const decisaoCanal = decidirCanalEnvio({
        rascunho,
        conversa: conversaCtx,
        estadoCanal,
        modoVoz,
        vozAtiva,
        temOriginalConsultor: Boolean(originalHumano),
        temOriginalAprovado: Boolean(originalHumano),
        temSinteticoAprovado: Boolean(sinteticoAprovado),
        audioSinteticoRejeitado,
        exigirSinteticoAprovado: process.env.VEZ_EXIGIR_AUDIO_APROVADO !== "0",
        servicoVozDisponivel,
        finalidadeComercial,
      });

      if (decisaoCanal.canal !== "audio") {
        if (vozAtiva) {
          log.info(`[Vez Voice] Texto escolhido (${decisaoCanal.motivo}) → ${conversa.nome ?? conversa.telefone}`);
        }
        return null;
      }

      if (typeof whatsapp.sendAudio !== "function") {
        log.info(`[Vez Voice] Texto escolhido (provedor_sem_audio) → ${conversa.nome ?? conversa.telefone}`);
        return null;
      }

      const chaveAudio = checkDupAudio.fingerprint;

      let simulacaoAtual = null;
      try {
        const { data: memVoz } = await supabase
          .from("memoria")
          .select("simulacao")
          .eq("id_conversa", conversa.id)
          .maybeSingle();
        simulacaoAtual = memVoz?.simulacao || null;
      } catch {}

      const checkFin = validarIntegridadeFinanceiraParaAudio(textoLimpo, simulacaoAtual);
      if (!checkFin.ok) {
        log.alerta(`[Vez Voice] Áudio ignorado por segurança financeira (${checkFin.motivo}); enviando por texto.`);
        return null;
      }

      // Reserva síncrona + persistente ANTES de carregar/sintetizar (evita 2 gerações simultâneas)
      const audioCandidatoId = originalHumano?.id || sinteticoAprovado?.id || vozId;
      const reservaAud = persistenciaAudio.reservarAudio({
        idConversa: conversa.id,
        idMensagemEntrada,
        audioId: audioCandidatoId,
        texto: textoLimpo,
        finalidadeComercial,
      });
      if (!reservaAud.reservado) {
        log.info(`[Vez Voice] Envio bloqueado (${reservaAud.motivo}) → ${conversa.nome ?? conversa.telefone}`);
        return { bloqueadoDuplicidade: true, motivo: reservaAud.motivo };
      }

      async function carregarBase64DeItem(item, { prefereWav = false } = {}) {
        let audioBase64 = null;
        let formato = "ogg";
        if (prefereWav && item?.caminho_wav) {
          const absWav = path.isAbsolute(item.caminho_wav)
            ? item.caminho_wav
            : path.resolve(process.cwd(), "..", "voz", item.caminho_wav);
          if (fs.existsSync(absWav)) {
            audioBase64 = fs.readFileSync(absWav).toString("base64");
            formato = "wav";
          }
        }
        if (!audioBase64 && item?.caminho_ogg) {
          const absOgg = path.isAbsolute(item.caminho_ogg)
            ? item.caminho_ogg
            : path.resolve(process.cwd(), "..", "voz", item.caminho_ogg);
          if (fs.existsSync(absOgg)) {
            audioBase64 = fs.readFileSync(absOgg).toString("base64");
            formato = "ogg";
          }
        }
        if (!audioBase64 && item?.url_ogg) {
          const fullUrl = item.url_ogg.startsWith("http")
            ? item.url_ogg
            : `${vozUrl}${item.url_ogg.startsWith("/") ? "" : "/"}${item.url_ogg}`;
          const rAudio = await fetch(fullUrl, { signal: AbortSignal.timeout(10_000) });
          if (rAudio.ok) {
            audioBase64 = Buffer.from(await rAudio.arrayBuffer()).toString("base64");
            formato = "ogg";
          }
        }
        // Fallback WAV somente se não houver OGG (ex.: gravação original antiga)
        if (!audioBase64 && item?.caminho_wav) {
          const absWav = path.isAbsolute(item.caminho_wav)
            ? item.caminho_wav
            : path.resolve(process.cwd(), "..", "voz", item.caminho_wav);
          if (fs.existsSync(absWav)) {
            audioBase64 = fs.readFileSync(absWav).toString("base64");
            formato = "wav";
          }
        }
        return audioBase64 ? { audioBase64, formato } : null;
      }

      const prefereWav = process.env.EVOLUTION_AUDIO_SINGLE_PASS === "wav";

      // 1. Gravação real aprovada do Ryan (prioridade máxima em seletivo e somente_originais)
      if (originalHumano) {
        try {
          const carregado = await carregarBase64DeItem(originalHumano, { prefereWav });
          if (carregado) {
            return {
              ...carregado,
              vozId: "original_ryan",
              audioId: originalHumano.id,
              chaveAudio,
              idMensagemEntrada,
              duracaoSeg: originalHumano.duracao_seg ?? null,
              cacheHit: true,
              finalidadeComercial,
            };
          }
        } catch {}
        persistenciaAudio.liberarReservaFalhaPreEnvio({
          idConversa: conversa.id,
          idMensagemEntrada,
          texto: textoLimpo,
          motivo: "falha_leitura_original_aprovado",
        });
        return null;
      }

      // 2. Áudio sintético explicitamente aprovado em biblioteca (zero custo de síntese)
      if (sinteticoAprovado) {
        try {
          const carregado = await carregarBase64DeItem(sinteticoAprovado, { prefereWav });
          if (carregado) {
            return {
              ...carregado,
              vozId: sinteticoAprovado.voz || vozId,
              audioId: sinteticoAprovado.id,
              chaveAudio,
              idMensagemEntrada,
              duracaoSeg: sinteticoAprovado.duracao_seg ?? null,
              cacheHit: true,
              finalidadeComercial,
            };
          }
        } catch {}
      }

      // 3. Síntese dinâmica (passa finalidadeComercial; falha pré-envio libera reserva e usa texto)
      try {
        const rGen = await fetch(`${vozUrl}/gerar`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            texto: textoLimpo,
            motor: "gemini_tts",
            voz: vozId,
            converter_whatsapp: true,
            usar_cache: true,
            auto_otimizar: false,
            categoria: "motor_atendimento",
            finalidade_comercial: finalidadeComercial,
          }),
          signal: AbortSignal.timeout(45_000),
        });
        if (!rGen.ok) {
          log.alerta(`[Vez Voice] HTTP ${rGen.status} ao sintetizar; usando texto.`);
          persistenciaAudio.liberarReservaFalhaPreEnvio({
            idConversa: conversa.id,
            idMensagemEntrada,
            texto: textoLimpo,
            motivo: `http_${rGen.status}_sintese`,
          });
          return null;
        }
        const gen = await rGen.json();
        const item = gen?.item || gen;
        if (ehItemRejeitado(item)) {
          log.alerta(`[Vez Voice] Áudio sintetizado marcado como rejeitado; usando texto.`);
          persistenciaAudio.liberarReservaFalhaPreEnvio({
            idConversa: conversa.id,
            idMensagemEntrada,
            texto: textoLimpo,
            motivo: "sintetico_rejeitado",
          });
          return null;
        }
        const carregado = await carregarBase64DeItem(item, { prefereWav });
        if (!carregado) {
          log.alerta(`[Vez Voice] Áudio não encontrado na resposta; usando texto.`);
          persistenciaAudio.liberarReservaFalhaPreEnvio({
            idConversa: conversa.id,
            idMensagemEntrada,
            texto: textoLimpo,
            motivo: "arquivo_audio_ausente",
          });
          return null;
        }
        return {
          ...carregado,
          vozId,
          audioId: item?.id || null,
          chaveAudio,
          idMensagemEntrada,
          duracaoSeg: item?.duracao_seg ?? null,
          cacheHit: Boolean(gen?.cache_hit),
          finalidadeComercial,
        };
      } catch (err) {
        log.alerta(`[Vez Voice] Falha/timeout na síntese (${err.message}); enviando por texto.`);
        persistenciaAudio.liberarReservaFalhaPreEnvio({
          idConversa: conversa.id,
          idMensagemEntrada,
          texto: textoLimpo,
          motivo: "falha_ou_timeout_sintese_pre_envio",
        });
        return null;
      }
    }

    const audioPronto = await tentarSintetizarAudioParaWhatsapp();
    if (audioPronto?.bloqueadoDuplicidade) {
      log.alerta(`[Vez Voice] Rascunho ${rascunho.id} descartado para impedir reenvio duplicado de áudio/texto (${audioPronto.motivo}).`);
      await registrarFalhaDefinitivaEnvio(supabase, {
        chaveOperacao: reserva.chaveOperacao,
        userId,
        tipoOrigem: "rascunho",
        idOrigem: rascunho.id,
        motivo: audioPronto.motivo,
      }).catch(() => {});
      await supabase
        .from("rascunhos")
        .update({ status: "descartado", erro_envio: audioPronto.motivo })
        .eq("id", rascunho.id);
      return;
    }

    // Impede que texto duplique acidentalmente um áudio já em trânsito, enviado ou incerto
    if (!audioPronto) {
      const checkTxtDup = persistenciaAudio.verificarTextoDuplicandoAudio({
        idConversa: conversa.id,
        idMensagemEntrada: rascunho.id_pendencia || rascunho.id_mensagem_entrada || null,
        texto: rascunho.texto_sugerido,
      });
      if (checkTxtDup.bloqueado) {
        log.alerta(`[Vez Voice] Texto bloqueado para não duplicar áudio (${checkTxtDup.motivo}) → rascunho ${rascunho.id}.`);
        await registrarFalhaDefinitivaEnvio(supabase, {
          chaveOperacao: reserva.chaveOperacao,
          userId,
          tipoOrigem: "rascunho",
          idOrigem: rascunho.id,
          motivo: checkTxtDup.motivo,
        }).catch(() => {});
        await supabase
          .from("rascunhos")
          .update({ status: "descartado", erro_envio: checkTxtDup.motivo })
          .eq("id", rascunho.id);
        return;
      }
    }

    if (audioPronto) {
      persistenciaAudio.registrarTentativa({
        idConversa: conversa.id,
        tipo: "audio",
        idMensagemEntrada: audioPronto.idMensagemEntrada || null,
        audioId: audioPronto.audioId || audioPronto.vozId,
        texto: rascunho.texto_sugerido,
        finalidadeComercial: rascunho.categoria || null,
        estadoEntrega: "enviando",
      });
    }

    let envio = audioPronto
      ? await tentar(
          () =>
            whatsapp.sendAudio(destino, audioPronto.audioBase64, {
              textoReferencia: rascunho.texto_sugerido,
              operacaoEnvio: opEnvioPreSocket,
              formato: audioPronto.formato,
            }),
          {
            nome: `envio de áudio para ${conversa.nome ?? conversa.telefone}`,
            tentativas: 1,
          }
        )
      : await tentar(() => whatsapp.sendMessage(destino, rascunho.texto_sugerido, { operacaoEnvio: opEnvioPreSocket }), {
          nome: `envio para ${conversa.nome ?? conversa.telefone}`,
          tentativas: 2,
        });

    if (audioPronto && envio.ok) {
      const keyAud = envio?.valor?.keyId || envio?.valor?.key?.id || envio?.valor?.id || null;
      persistenciaAudio.registrarTentativa({
        idConversa: conversa.id,
        tipo: "audio",
        idMensagemEntrada: audioPronto.idMensagemEntrada || null,
        audioId: audioPronto.audioId || audioPronto.vozId,
        texto: rascunho.texto_sugerido,
        finalidadeComercial: rascunho.categoria || null,
        estadoEntrega: keyAud ? "confirmado" : "resultado_incerto",
        idMensagemExterno: keyAud,
      });
      log.destaque(
        `[Vez Voice] 🎙 PTT enviado (${audioPronto.duracaoSeg ?? "?"}s, voz=${audioPronto.vozId}, fmt=${audioPronto.formato}, cache=${audioPronto.cacheHit}) → ${conversa.nome ?? conversa.telefone}`
      );
    } else if (audioPronto && !envio.ok) {
      // NUNCA reenvia como texto após falha/timeout no sendAudio (evita duplicidade áudio+texto)
      persistenciaAudio.registrarTentativa({
        idConversa: conversa.id,
        tipo: "audio",
        idMensagemEntrada: audioPronto.idMensagemEntrada || null,
        audioId: audioPronto.audioId || audioPronto.vozId,
        texto: rascunho.texto_sugerido,
        finalidadeComercial: rascunho.categoria || null,
        estadoEntrega: "resultado_incerto",
      });
    } else if (!audioPronto && envio.ok) {
      const keyTxt = envio?.valor?.keyId || envio?.valor?.key?.id || envio?.valor?.id || null;
      persistenciaAudio.registrarTentativa({
        idConversa: conversa.id,
        tipo: "texto",
        texto: rascunho.texto_sugerido,
        finalidadeComercial: rascunho.categoria || null,
        estadoEntrega: keyTxt ? "confirmado" : "resultado_incerto",
        idMensagemExterno: keyTxt,
      });
    }

    if (!envio.ok) {
      const erroStr = String(envio.erro || "");
      const ehDefinitivo =
        !envio.resultadoIncerto &&
        !envio.causa?.resultadoIncerto &&
        /\b(?:400|401|403|404|422)\b|unauthorized|forbidden|bad request/i.test(erroStr);
      const ehFalhaPreConexao =
        !envio.resultadoIncerto &&
        !envio.causa?.resultadoIncerto &&
        /\b(?:ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH)\b/i.test(erroStr);

      if (ehDefinitivo) {
        await registrarFalhaDefinitivaEnvio(supabase, {
          chaveOperacao: reserva.chaveOperacao,
          userId,
          tipoOrigem: "rascunho",
          idOrigem: rascunho.id,
          motivo: envio.erro,
        }).catch(() => {});
      } else if (ehFalhaPreConexao) {
        // Somente falhas comprovadamente pré-conexão TCP/DNS podem retornar para 'pendente'
        try {
          await supabase
            .from("operacoes_envio")
            .update({
              estado: ESTADOS_ENVIO.PENDENTE,
              ultimo_erro: envio.erro,
              atualizado_em: new Date().toISOString(),
            })
            .eq("chave_operacao", reserva.chaveOperacao);
        } catch {}
        try {
          await supabase
            .from("rascunhos")
            .update({ estado_envio: ESTADOS_ENVIO.PENDENTE })
            .eq("id", rascunho.id);
        } catch {}
      } else {
        // Qualquer timeout, 408/500/502/503/504, queda de socket ou falha ambígua após invocar sendMessage
        // NUNCA retorna para 'pendente': entra em quarentena persistente ('resultado_incerto')
        rascunhosResultadoIncerto.add(rascunho.id);
        log.alerta(
          `[Escuta] Envio com resultado incerto para ${conversa.nome ?? conversa.telefone}. ` +
            `Rascunho ${rascunho.id} colocado em quarentena persistente para evitar duplicidade; aguarda reconciliação.`
        );
        await registrarOperacaoResultadoIncerto(supabase, {
          chaveOperacao: reserva.chaveOperacao,
          userId,
          idConversa: conversa.id,
          idConexao: conversa.id_conexao,
          gateway: reserva.gateway,
          tipoOrigem: "rascunho",
          idOrigem: rascunho.id,
          destino,
          texto: rascunho.texto_sugerido,
          erro: envio.erro,
        });
        observador.registrar(EVENTOS.ERRO, {
          idConversa: conversa.id,
          ok: false,
          resultadoIncerto: true,
          detalhe: `envio com resultado incerto (quarentena): ${envio.erro}`,
        });
        return;
      }

      observador.registrar(EVENTOS.ERRO, {
        idConversa: conversa.id,
        ok: false,
        detalhe: `não consegui enviar: ${envio.erro}`,
      });
      throw new Error(`envio falhou: ${envio.erro}`);
    }

    const agora = new Date().toISOString();
    const keyId = envio?.valor?.keyId || envio?.valor?.key?.id || envio?.valor?.id || null;

    if (!keyId) {
      rascunhosResultadoIncerto.add(rascunho.id);
      await registrarOperacaoResultadoIncerto(supabase, {
        chaveOperacao: reserva.chaveOperacao,
        userId,
        idConversa: conversa.id,
        idConexao: conversa.id_conexao,
        gateway: reserva.gateway,
        tipoOrigem: "rascunho",
        idOrigem: rascunho.id,
        destino,
        texto: rascunho.texto_sugerido,
        erro: "Gateway respondeu 200 OK sem identificador de mensagem (keyId/id ausente)",
      });
      observador.registrar(EVENTOS.ERRO, {
        idConversa: conversa.id,
        ok: false,
        resultadoIncerto: true,
        detalhe: "gateway respondeu sem keyId; rascunho retido em resultado_incerto",
      });
      return;
    }

    idsMensagensEnviadasPorVez.add(keyId);

    const confirmacao = await confirmarOperacaoEnvio(supabase, {
      chaveOperacao: reserva.chaveOperacao,
      userId,
      workerId: reserva.workerId,
      idMensagemExterno: keyId,
      tipoOrigem: "rascunho",
      idOrigem: rascunho.id,
      idConversa: conversa.id,
      idConexao: conversa.id_conexao,
      destino,
      texto: rascunho.texto_sugerido,
    });

    if (!confirmacao?.ok) {
      log.alerta(`[Escuta] Confirmação rejeitada (${confirmacao?.motivo || "não confirmada"}) para rascunho ${rascunho.id}; abortando sincronização.`);
      return;
    }

    if (confirmacao?.erroBancoPosEnvio || confirmacao?.resultadoIncerto) {
      rascunhosResultadoIncerto.add(rascunho.id);
    }

    // Revalidação pós-envio: se houve opt-out durante o voo, mantém o rascunho descartado e não grava enviado_em
    let convPosVoo = null;
    try {
      let qPos = supabase.from("conversas").select("opt_out, so_voce, atender").eq("id", conversa.id);
      if (userId && typeof qPos.eq === "function") qPos = qPos.eq("user_id", userId);
      const { data: cPos } = await qPos.maybeSingle();
      convPosVoo = cPos;
    } catch {}

    if (convPosVoo?.opt_out === true && rascunho.categoria !== "opt_out") {
      log.alerta(`[Escuta] Opt-out concorrente detectado pós-disparo para rascunho ${rascunho.id}. Preservando status descartado e gravando trilha de auditoria.`);
      await supabase.from("rascunhos").update({ status: "descartado" }).eq("id", rascunho.id);
      try {
        await supabase.from("mensagens").insert({
          user_id: userId,
          id_conversa: conversa.id,
          id_whatsapp: keyId,
          id_mensagem_whatsapp: keyId,
          status_entrega: "enviado",
          direcao: "enviada",
          texto: rascunho.texto_sugerido,
        });
      } catch {}
      return;
    }

    let queryUpdateRascunho = supabase
      .from("rascunhos")
      .update({ enviado_em: agora })
      .eq("id", rascunho.id);

    if (typeof queryUpdateRascunho?.eq === "function") {
      queryUpdateRascunho = queryUpdateRascunho.eq("status", "aprovado");
    }

    const resUpdateRascunho = await queryUpdateRascunho.then(
      (r) => r,
      (err) => ({ error: err })
    );

    if (resUpdateRascunho?.error) {
      rascunhosResultadoIncerto.add(rascunho.id);
      log.erro(
        `[Escuta] Queda de banco ao atualizar enviado_em do rascunho ${rascunho.id}. ` +
          `Bloqueado em quarentena para evitar reenvio.`
      );
      return;
    }

    await supabase.from("mensagens").insert({
      user_id: userId,
      id_conversa: conversa.id,
      id_whatsapp: keyId,
      id_mensagem_whatsapp: keyId,
      status_entrega: "enviado",
      direcao: "enviada",
      texto: rascunho.texto_sugerido,
    });

    /*
      Enviar não significa que o caso foi resolvido.

      O aviso de "já te respondo" também sai por aqui, e ele acontece
      JUSTAMENTE quando a conversa acabou de ser congelada pra você. Marcar
      'respondido' ali apagava o "travada com você" — a pendência continuava
      na Fila, mas a conversa sumia do filtro em Conversas.

      Com pendência aberta, opt-out concorrente ou handoff ativo, o estágio fica preservado.
    */
    const { count: esperandoVoce } = await supabase
      .from("pendencias")
      .select("id", { count: "exact", head: true })
      .eq("id_conversa", conversa.id)
      .eq("status", "aberta");

    let conversaPosEnvio = null;
    try {
      const { data: cPos } = await supabase
        .from("conversas")
        .select("opt_out, so_voce, estagio")
        .eq("id", conversa.id)
        .maybeSingle();
      conversaPosEnvio = cPos;
    } catch {}

    const preservarEstagio =
      (esperandoVoce ?? 0) > 0 ||
      conversaPosEnvio?.opt_out === true ||
      conversaPosEnvio?.so_voce === true ||
      conversaPosEnvio?.estagio === "aguardando_voce";

    if (conversaPosEnvio?.opt_out === true && rascunho.categoria !== "opt_out") {
      // Se o cliente pediu opt-out durante o voo HTTP, não sobrescreve o estado de encerramento da conversa
      return;
    }

    await supabase
      .from("conversas")
      .update({
        ...(preservarEstagio ? {} : { estagio: "respondido" }),
        ultima_mensagem: rascunho.texto_sugerido,
        atualizado_em: agora,
      })
      .eq("id", conversa.id);

    observador.registrar(EVENTOS.ENVIADA, {
      idConversa: conversa.id,
      detalhe: rascunho.automatico
        ? `${rascunho.categoria} · sem passar por você`
        : `${rascunho.categoria} · você aprovou`,
    });

    log.destaque(`✓ Enviado para ${conversa.nome ?? conversa.telefone}`);

    /*
      Acabamos de mandar a lista de documentos: a bola passa pro cliente e o
      relogio do follow-up comeca a correr. E o unico jeito automatico de
      saber que a conversa entrou nessa etapa.
    */
    if (rascunho.categoria === "documentos") {
      await fluxo.marcarEsperandoDocumentos(conversa.id);
      log.info(`${conversa.nome ?? conversa.telefone} agora está esperando documentos.`);
    }

    const eleLeuOTexto = !rascunho.automatico && rascunho.origem !== "consultor";
    if (eleLeuOTexto) await guardarExemplo(rascunho, conversa);
  }

  async function guardarExemplo(rascunho, conversa) {
    let mensagemCliente = null;

    if (rascunho.id_pendencia) {
      const { data } = await supabase
        .from("pendencias")
        .select("pergunta")
        .eq("id", rascunho.id_pendencia)
        .single();
      mensagemCliente = data?.pergunta ?? null;
    } else {
      const { data } = await supabase
        .from("mensagens")
        .select("texto")
        .eq("id_conversa", conversa.id)
        .eq("direcao", "recebida")
        .order("criado_em", { ascending: false })
        .limit(1)
        .maybeSingle();
      mensagemCliente = data?.texto ?? null;
    }

    await fluxo.guardarComoExemploBom({
      categoria: rascunho.categoria,
      mensagemCliente,
      respostaAprovada: rascunho.texto_sugerido,
    });
  }

  /* ---------- 3. voce demorou? entao avisa o cliente ---------- */

  const DEMORA_QUE_MERECE_AVISO = 60_000;

  async function varrerPendenciasDemoradas() {
    const limite = new Date(Date.now() - DEMORA_QUE_MERECE_AVISO).toISOString();

    let query = supabase
      .from("pendencias")
      .select("id, id_conversa, criado_em")
      .eq("status", "aberta")
      .lt("criado_em", limite);

    if (userId) {
      query = query.eq("user_id", userId);
    }

    const { data, error } = await query
      .order("criado_em", { ascending: true })
      .limit(20);

    if (error || !data?.length) return;

    for (const pendencia of data) {
      const { data: recentes } = await supabase
        .from("rascunhos")
        .select("texto_sugerido")
        .eq("id_conversa", pendencia.id_conversa)
        .gte("criado_em", pendencia.criado_em)
        .limit(20);

      const jaAvisei = (recentes ?? []).some((r) =>
        respostas.ehAvisoDeQueVaiVerificar(r.texto_sugerido)
      );

      if (jaAvisei) continue;

      await fluxo.avisarSeVoceDemorou({ idConversa: pendencia.id_conversa });
    }
  }

  /* ---------- ligar ---------- */

  async function varrerTudo() {
    try {
      await varrerPendenciasRespondidas();
      await varrerPendenciasDemoradas();
      await varrerRascunhosAprovados();
    } catch (erro) {
      log.erro(`varredura: ${erro.message}`);
    }
  }

  return {
    varrer: varrerRascunhosAprovados,
    varrerTudo,
    varrerRascunhosAprovados,
    varrerPendenciasRespondidas,
    rascunhosEmQuarentena() {
      return Array.from(rascunhosResultadoIncerto);
    },
    liberarQuarentenaRascunho(idRascunho) {
      return rascunhosResultadoIncerto.delete(idRascunho);
    },
    async reconciliarEnvios(consultarEvidenciaGateway = null) {
      const fnEvidencia =
        consultarEvidenciaGateway ||
        (typeof maestro?.consultarEvidenciaEntrega === "function"
          ? (op) => maestro.consultarEvidenciaEntrega(op)
          : null);
      const res = await reconciliarOperacoesIncertas({
        supabase,
        userId,
        consultarEvidenciaGateway: fnEvidencia,
      });
      for (const det of res.detalhes) {
        if (
          det.acao === "confirmado_sem_reenvio" &&
          det.chaveOperacao?.startsWith("rascunho:")
        ) {
          const idRasc = det.chaveOperacao.slice("rascunho:".length);
          rascunhosResultadoIncerto.delete(idRasc);
        }
      }
      return res;
    },
    ligar() {
      const canal = supabase
        .channel("vez:motor")
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "pendencias" },
          () => varrerPendenciasRespondidas().catch((e) => log.erro(e.message))
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "rascunhos" },
          () => varrerRascunhosAprovados().catch((e) => log.erro(e.message))
        )
        .subscribe();

      const relogio = setInterval(varrerTudo, VARREDURA_MS);
      relogio.unref?.();

      // Uma varredura no boot: pega o que voce aprovou com o motor desligado.
      varrerTudo();

      return () => {
        clearInterval(relogio);
        supabase.removeChannel(canal);
      };
    },
  };
}
