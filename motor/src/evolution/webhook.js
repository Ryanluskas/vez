import http from "node:http";
import { criarMemoriaDeEventos } from "../travas.js";
import { idsMensagensEnviadasPorVez } from "../escuta.js";
import { calcularReducaoCapitalCred } from "../lista.js";
import { log } from "../log.js";
import { eventoTemGrupo, extrairGrupoEvolution, extrairGrupoWaha } from "../allana/recepcao.js";

/*
  ============================================================================
  WEBHOOK RECEIVER — EVOLUTION API v2

  Servidor HTTP nativo e resiliente para recepção de eventos da Evolution API.
  - Validação de segurança por token/secret
  - Deduplicação de eventos em janela de memória (idempotência)
  - Isolamento de mensagens de grupo, status e transmissões
  - Integração segura com o orquestrador determinístico Vez
  ============================================================================
*/

const RECADO_POR_TIPO = {
  imageMessage: "[imagem]",
  videoMessage: "[vídeo]",
  audioMessage: "[áudio]",
  documentMessage: "[documento]",
  stickerMessage: "[figurinha]",
  locationMessage: "[localização]",
  contactMessage: "[contato]",
};

export function extrairTextoEvolution(data) {
  if (!data?.message) return "";

  const msg = data.message;
  const textoDireto =
    msg.conversation ||
    msg.extendedTextMessage?.text ||
    msg.imageMessage?.caption ||
    msg.documentMessage?.caption ||
    msg.videoMessage?.caption ||
    "";

  if (textoDireto.trim()) return textoDireto.trim();

  const tipo = data.messageType;
  return RECADO_POR_TIPO[tipo] || "";
}

export function ehDocumentoOuImagem(data) {
  const tipo = data?.messageType || "";
  const msg = data?.message || {};
  return (
    tipo === "imageMessage" ||
    tipo === "documentMessage" ||
    Boolean(msg.imageMessage) ||
    Boolean(msg.documentMessage)
  );
}

export function ehConversaIndividual(remoteJid) {
  const id = String(remoteJid || "");
  if (!id) return false;
  if (id.includes("@g.us") || id === "status@broadcast") return false;
  return id.endsWith("@s.whatsapp.net") || id.endsWith("@c.us") || id.endsWith("@lid");
}

export function normalizarTelefone(remoteJid, msgItem = null) {
  // Se for LID, tenta obter o número real a partir de senderPn ou participantPn
  if (String(remoteJid || "").endsWith("@lid") && msgItem) {
    const key = msgItem.key || {};
    const alternativo =
      key.senderPn ||
      key.participantPn ||
      key.participantAlt ||
      msgItem.senderPn ||
      msgItem.participantPn;
    if (alternativo && !String(alternativo).endsWith("@lid")) {
      return String(alternativo).replace(/@.*$/, "").replace(/\D/g, "");
    }
  }

  const id = String(remoteJid || "");
  return id.replace(/@.*$/, "").replace(/\D/g, "");
}

export function criarServidorWebhook({
  fluxo,
  supabase,
  porta = Number(process.env.VEZ_WEBHOOK_PORT) || 3333,
  webhookSecret = process.env.VEZ_WEBHOOK_SECRET || null,
  aoAtualizarEstado = () => {},
  allana = null,
  identidadeInterna = async () => false,
}) {
  const jaVi = criarMemoriaDeEventos();
  const filasPorChat = new Map();
  let servidor = null;

  function extrairIdSeguro(rawId) {
    if (!rawId) return "";
    if (typeof rawId === "string") return rawId.trim();
    if (typeof rawId === "object") {
      return String(rawId._serialized || rawId.id || "").trim();
    }
    return String(rawId).trim();
  }

  async function executarEmFilaPorChat(chaveChat, tarefa) {
    const chave = String(chaveChat || "global");
    const anterior = filasPorChat.get(chave) || Promise.resolve();
    const atual = anterior
      .catch(() => {})
      .then(tarefa)
      .finally(() => {
        if (filasPorChat.get(chave) === atual) {
          filasPorChat.delete(chave);
        }
      });
    filasPorChat.set(chave, atual);
    return atual;
  }

  async function processarEvento(corpo) {
    if (!corpo || typeof corpo !== "object") return;

    const evento = String(corpo.event || corpo.type || "").toLowerCase();

    /* ================================================================
       EVENTOS WAHA (WhatsApp HTTP API — Homologação e Transição)
       ================================================================ */
    if (corpo.session && (corpo.payload || evento.startsWith("session."))) {
      const sessaoWaha = String(corpo.session);

      // 1. Status de sessão do WAHA (session.status)
      if (evento === "session.status") {
        const statusWaha = corpo.payload?.status;
        const estadoVez =
          statusWaha === "WORKING"
            ? "conectado"
            : statusWaha === "STARTING"
              ? "iniciando"
              : statusWaha === "SCAN_QR_CODE"
                ? "aguardando_qr"
                : "desligado";

        log.info(`[WAHA Webhook] Sessão "${sessaoWaha}": ${estadoVez} (${statusWaha})`);
        try {
          await supabase
            .from("conexoes")
            .update({
              estado: estadoVez,
              qr: estadoVez === "conectado" ? null : undefined,
              detalhe: `WAHA (${statusWaha})`,
              visto_em: new Date().toISOString(),
            })
            .or(`evolution_instancia.eq.${sessaoWaha},apelido.eq.${sessaoWaha}`);
        } catch {}
        aoAtualizarEstado(sessaoWaha, estadoVez, null);
        return;
      }

      // 1.5. Confirmação de entrega/leitura do WAHA (message.ack)
      if (evento === "message.ack") {
        const p = corpo.payload;
        const idAck = extrairIdSeguro(p?.id);
        if (!idAck) return;

        const ackNum = Number(p?.ack);
        const ackName = String(p?.ackName || "").toUpperCase();
        let statusEntrega = "enviado";
        if (ackNum === 2 || ackName.includes("DEVICE") || ackName.includes("DELIVER")) {
          statusEntrega = "entregue";
        } else if (ackNum >= 3 || ackName.includes("READ") || ackName.includes("PLAYED")) {
          statusEntrega = "lido";
        } else if (ackNum < 0 || ackName.includes("ERROR") || ackName.includes("FAIL")) {
          statusEntrega = "falha";
        }

        const ESTADOS_ANTERIORES_PERMITIDOS = {
          enviado: ["pendente", "incerto"],
          entregue: ["pendente", "incerto", "enviado"],
          lido: ["pendente", "incerto", "enviado", "entregue"],
          falha: ["pendente", "incerto"],
        };
        const permitidos = ESTADOS_ANTERIORES_PERMITIDOS[statusEntrega] || ["pendente", "incerto"];

        try {
          // Regra Crítica Monotônica (BL-05): Update com filtro atômico in("status_entrega", permitidos)
          // impede que um SERVER_ACK concorrente rebaixe 'lido' ou 'entregue' para 'enviado'.
          await supabase
            .from("mensagens")
            .update({ status_entrega: statusEntrega })
            .eq("id_whatsapp", idAck)
            .in("status_entrega", permitidos);
        } catch {}
        return;
      }

      // 2. Mensagens do WAHA (message / message.any)
      if (evento === "message" || evento === "message.any") {
        const p = corpo.payload;
        if (!p) return;

        const fromMe = Boolean(p.fromMe);
        const remoteJid = String(p.chatId || (fromMe ? p.to : p.from) || p.from || "");
        const grupo = [p.chatId, p.from, p.to, p._data?.key?.remoteJid].find((id) => String(id ?? "").endsWith("@g.us"));
        if (grupo) {
          if (allana && webhookSecret) await allana.receber(extrairGrupoWaha(p, grupo, sessaoWaha));
          return;
        }
        if (!ehConversaIndividual(remoteJid)) return;
        if (await identidadeInterna(remoteJid, p._data?.key?.remoteJidAlt, p._data?.key?.senderPn)) return;

        const idMensagem = extrairIdSeguro(p.id);
        const corrId = idMensagem ? idMensagem.slice(-8) : `waha_${Date.now()}`;

        // Deduplicação atômica imediata antes de enfileirar (bloqueia entregas simultâneas idênticas)
        if (idMensagem && !jaVi.novo(idMensagem)) {
          log.info(`[WAHA Webhook] Evento repetido ${idMensagem}; ignorado em memória.`);
          return;
        }

        await executarEmFilaPorChat(remoteJid, () =>
          log.comContexto({ correlationId: corrId }, async () => {
            const telefone = normalizarTelefone(remoteJid, p);
            if (!telefone) return;

          let texto = String(p.body ?? "").trim();
          const temMidia = Boolean(p.hasMedia);
          if (!texto && temMidia) {
            const tipoMidia = p.media?.mimetype || p._data?.mimetype || "";
            if (tipoMidia.includes("image")) texto = "[imagem]";
            else if (tipoMidia.includes("pdf") || tipoMidia.includes("document")) texto = "[documento]";
            else if (tipoMidia.includes("audio")) texto = "[áudio]";
            else texto = "[arquivo]";
          }

          const nomeBruto = p._data?.notifyName || p.author || null;
          const nome =
            nomeBruto && !/^\+?[\d\s()-]+$/.test(nomeBruto) ? nomeBruto.trim() : null;

          // Localiza a conexão correspondente a esta sessão WAHA
          let conexao = null;
          try {
            const { data } = await supabase
              .from("conexoes")
              .select("id, apelido, ativa")
              .or(`waha_session.eq.${sessaoWaha},evolution_instancia.eq.${sessaoWaha},apelido.eq.${sessaoWaha}`)
              .maybeSingle();
            if (data) conexao = data;
          } catch {}

          if (!conexao) {
            try {
              const { data } = await supabase
                .from("conexoes")
                .select("id, apelido, ativa")
                .or(`evolution_instancia.eq.${sessaoWaha},apelido.eq.${sessaoWaha}`)
                .maybeSingle();
              conexao = data;
            } catch {}
          }

          const idConexao = conexao?.id || null;
          const apelido = conexao?.apelido || sessaoWaha || "WAHA";

          if (conexao && conexao.ativa === false) {
            log.info(`[${apelido}] Conexão pausada (ativa: false); ignorando evento.`);
            return;
          }

          const timestampMsg = p.timestamp ? Number(p.timestamp) * 1000 : Date.now();

          // Contrato rigoroso com fluxo.registrar:
          // idConexao, idChat, idMensagem, telefone, nome, texto, direcao, timestamp
          const conversa = await fluxo.registrar({
            idConexao,
            idChat: remoteJid,
            idMensagem: idMensagem || null,
            telefone,
            nome,
            texto: texto || (temMidia ? "[documento]" : "[mensagem]"),
            direcao: fromMe ? "enviada" : "recebida",
            timestamp: timestampMsg,
          });

          if (!conversa) return;

          log.info(
            `[${apelido}] ${fromMe ? "→" : "←"} ${nome ?? telefone}: ${texto.slice(0, 50)}${
              texto.length > 50 ? "…" : ""
            }`
          );

          // Se já tratada anteriormente no banco de dados (persistência deduplicada por 23505), não reprocessa
          if (conversa.jaVista) return;

          // Se enviada pelo próprio consultor no WhatsApp
          if (fromMe) {
            const ultimaMsgAntes =
              conversa.ultima_mensagem_anterior !== undefined
                ? conversa.ultima_mensagem_anterior
                : conversa.ultima_mensagem;
            const ehEnvioDoVez =
              (idMensagem && idsMensagensEnviadasPorVez.has(idMensagem)) ||
              (ultimaMsgAntes && texto && ultimaMsgAntes.trim() === texto.trim());

            if (ehEnvioDoVez) {
              log.info(`[${apelido}] Mensagem disparada pelo próprio Vez (${idMensagem || "texto"}); mantendo autonomia.`);
              return;
            }

            // Se o consultor digitou uma simulação no WhatsApp (ex: "Libera 7600" ou "libera 8000"):
            const matchSimulacao = (texto || "").match(/\b(?:libera|libera[cç][aã]o|valor)\s*[:=]?\s*(?:r\$)?\s*(\d+[\d.,]*)/i);
            if (matchSimulacao && fluxo?.memoria) {
              const calculo = calcularReducaoCapitalCred(matchSimulacao[1]);
              if (calculo && calculo.cliente > 0) {
                await fluxo.memoria.guardarSimulacao(conversa.id, {
                  valor: calculo.clienteFormatado,
                  de: "consultor",
                });
                log.destaque(
                  `[${apelido}] 💰 Simulação informada pelo consultor: Total ${matchSimulacao[1]} -> Cliente ${calculo.clienteFormatado} (${calculo.regra}). Gravado na memória.`
                );

                try {
                  await supabase
                    .from("pendencias")
                    .update({
                      status: "respondida",
                      resposta: calculo.clienteFormatado,
                      respondida_em: new Date().toISOString(),
                    })
                    .eq("id_conversa", conversa.id)
                    .eq("status", "aberta");
                } catch {}

                try {
                  const primeiroNomeCliente = conversa.nome ? conversa.nome.trim().split(/\s+/)[0] : "";
                  const saudacao = primeiroNomeCliente ? `${primeiroNomeCliente}, ` : "";
                  const propostaOficial = `${saudacao}conferi sua simulação aqui no sistema e o valor disponível para liberação é de ${calculo.clienteFormatado}. Ficou bom para você? Quer seguir com essa proposta?`;

                  await fluxo.abrirRascunho({
                    idConversa: conversa.id,
                    texto: propostaOficial,
                    categoria: "valor",
                    origem: "consultor",
                  });
                } catch {}

                return;
              }
            }

            // Se for início de contato, prospecção ou primeiro atendimento, o envio de abertura do consultor NÃO trava o bot
            const ehInicioOuProspeccao =
              conversa.etapa === "novo_contato" ||
              conversa.etapa === "primeiro_atendimento" ||
              conversa.etapa === "prospeccao" ||
              conversa.etapa === "novo" ||
              conversa.etapa === "perdido";

            if (!ehInicioOuProspeccao && !conversa.so_voce) {
              await supabase
                .from("conversas")
                .update({
                  so_voce: true,
                  estagio: "aguardando_cliente",
                  atualizado_em: new Date().toISOString(),
                })
                .eq("id", conversa.id);
              conversa.so_voce = true;

              log.destaque(
                `[${apelido}] 👤 ${nome ?? telefone}: consultor assumiu conversa via WAHA. Robô pausado para este cliente.`
              );
            }
            return;
          }

          if (temMidia && conversa.atender !== false) {
            await fluxo.marcarDocumentoRecebido(conversa);
            log.destaque(`[${apelido}] 📄 ${nome ?? telefone} enviou documento.`);
            return;
          }

          if (texto) {
            await fluxo.processarRecebida(conversa, texto, nome);
          }
        })
        );
        return;
      }

      return;
    }

    const nomeInstancia = corpo.instance;
    const dados = corpo.data;

    if (!dados) return;

    /* ---- 1. QRCODE_UPDATED / qrcode.updated ---- */
    if (evento.includes("qrcode")) {
      const base64 = dados.qrcode?.base64 || dados.base64 || null;
      if (base64 && nomeInstancia) {
        log.info(`[Webhook] QR Code atualizado para a instância "${nomeInstancia}".`);
        await supabase
          .from("conexoes")
          .update({
            estado: "aguardando_qr",
            qr: base64,
            detalhe: "Leia o QR Code com seu WhatsApp para conectar.",
            visto_em: new Date().toISOString(),
          })
          .eq("evolution_instancia", nomeInstancia);
        aoAtualizarEstado(nomeInstancia, "aguardando_qr", base64);
      }
      return;
    }

    /* ---- 2. CONNECTION_UPDATE / connection.update ---- */
    if (evento.includes("connection")) {
      const estado = dados.state || (dados.statusReason === 200 ? "open" : "close");
      const estadoVez =
        estado === "open"
          ? "conectado"
          : estado === "connecting"
            ? "iniciando"
            : "desligado";

      log.info(`[Webhook] Conexão da instância "${nomeInstancia}": ${estadoVez} (${estado})`);

      if (nomeInstancia) {
        await supabase
          .from("conexoes")
          .update({
            estado: estadoVez,
            qr: estadoVez === "conectado" ? null : undefined,
            detalhe:
              estadoVez === "conectado"
                ? "Conectado via Evolution API."
                : "Desconectado da Evolution API.",
            visto_em: new Date().toISOString(),
          })
          .eq("evolution_instancia", nomeInstancia);
        aoAtualizarEstado(nomeInstancia, estadoVez, null);
      }
      return;
    }

    /* ---- 3. MESSAGES_UPDATE / messages.update (ACKs de Entrega e Leitura) ---- */
    if (evento.includes("messages.update") || evento.includes("message_update")) {
      const updates = Array.isArray(dados) ? dados : [dados];
      const PESO_ENTREGA = { pendente: 0, incerto: 0, falha: 0, enviado: 1, entregue: 2, lido: 3 };

      for (const item of updates) {
        const keyId = item?.keyId || item?.key?.id;
        const statusRaw = String(item?.status || item?.update?.status || "").toUpperCase();
        if (!keyId || !statusRaw) continue;

        let statusEntrega = "enviado";
        if (statusRaw.includes("DELIVERY") || statusRaw === "DELIVERED") {
          statusEntrega = "entregue";
        } else if (statusRaw.includes("READ")) {
          statusEntrega = "lido";
        } else if (statusRaw.includes("ERROR") || statusRaw.includes("FAIL")) {
          statusEntrega = "falha";
        }

        const ESTADOS_ANTERIORES_PERMITIDOS = {
          enviado: ["pendente", "incerto"],
          entregue: ["pendente", "incerto", "enviado"],
          lido: ["pendente", "incerto", "enviado", "entregue"],
          falha: ["pendente", "incerto"],
        };
        const permitidos = ESTADOS_ANTERIORES_PERMITIDOS[statusEntrega] || ["pendente", "incerto"];

        try {
          // Regra Crítica Monotônica (BL-05): Update com filtro atômico in("status_entrega", permitidos)
          // impede que um SERVER_ACK concorrente rebaixe 'lido' ou 'entregue' para 'enviado'.
          await supabase
            .from("mensagens")
            .update({ status_entrega: statusEntrega })
            .eq("id_mensagem_whatsapp", keyId)
            .in("status_entrega", permitidos);
        } catch {}
      }
      return;
    }

    /* ---- 4. MESSAGES_UPSERT / messages.upsert ---- */
    if (evento.includes("messages")) {
      const msgItems = Array.isArray(dados) ? dados : [dados];

      for (const msgItem of msgItems) {
        if (!msgItem?.key) continue;

        const { remoteJid, fromMe, id: idMensagem } = msgItem.key;
        if (String(remoteJid ?? "").endsWith("@g.us")) {
          if (allana && webhookSecret) await allana.receber(extrairGrupoEvolution(msgItem, nomeInstancia));
          continue;
        }
        if (!ehConversaIndividual(remoteJid)) continue;
        if (await identidadeInterna(remoteJid, msgItem.key.senderPn, msgItem.key.participantPn, msgItem.key.remoteJidAlt, msgItem.key.participantAlt)) continue;

        const corrId = idMensagem ? idMensagem.slice(-8) : `msg_${Date.now()}`;
        await log.comContexto({ correlationId: corrId }, async () => {
          // Deduplicação estrita de eventos da Evolution (idempotência)
          if (idMensagem && !jaVi.novo(idMensagem)) {
            log.info(`[Webhook] Evento repetido ${idMensagem}; ignorado.`);
            return;
          }

          const telefone = normalizarTelefone(remoteJid, msgItem);
          if (!telefone) return;

          const texto = extrairTextoEvolution(msgItem);
          const nomeBruto = msgItem.pushName || null;
          const nome =
            nomeBruto && !/^\+?[\d\s()-]+$/.test(nomeBruto) ? nomeBruto.trim() : null;

          // Localiza a conexão correspondente a esta instância
          const { data: conexao } = await supabase
            .from("conexoes")
            .select("id, apelido, ativa")
            .eq("evolution_instancia", nomeInstancia)
            .maybeSingle();

          const idConexao = conexao?.id || null;
          const apelido = conexao?.apelido || nomeInstancia || "WhatsApp";

          if (conexao && conexao.ativa === false) {
            log.info(`[${apelido}] Conexão pausada (ativa: false); ignorando evento.`);
            return;
          }

          const timestampMsg = msgItem.messageTimestamp
            ? Number(msgItem.messageTimestamp) * 1000
            : Date.now();

          const conversa = await fluxo.registrar({
            idConexao,
            idChat: remoteJid,
            idMensagem: idMensagem || null,
            telefone,
            nome,
            texto: texto || (ehDocumentoOuImagem(msgItem) ? "[documento]" : "[mensagem]"),
            direcao: fromMe ? "enviada" : "recebida",
            timestamp: timestampMsg,
          });

          log.info(
            `[${apelido}] ${fromMe ? "→" : "←"} ${nome ?? telefone}: ${texto.slice(0, 50)}${
              texto.length > 50 ? "…" : ""
            }`
          );

          // Se já tratada anteriormente, não reprocessa
          if (conversa.jaVista) return;

          // Se enviada pelo próprio consultor no WhatsApp, assume o controle apenas em conversas já avançadas.
          // Se foi enviada pelo Vez (robô / rascunho aprovado) ou for início/prospecção, não toma controle da conversa.
          if (fromMe) {
            const ultimaMsgAntes =
              conversa.ultima_mensagem_anterior !== undefined
                ? conversa.ultima_mensagem_anterior
                : conversa.ultima_mensagem;
            const ehEnvioDoVez =
              (idMensagem && idsMensagensEnviadasPorVez.has(idMensagem)) ||
              (ultimaMsgAntes && texto && ultimaMsgAntes.trim() === texto.trim());

            if (ehEnvioDoVez) {
              log.info(`[${apelido}] Mensagem disparada pelo próprio Vez (${idMensagem || "texto"}); mantendo autonomia.`);
              return;
            }

            // Se o consultor digitou uma simulação no WhatsApp (ex: "Libera 7600" ou "libera 8000"):
            // Calcula a redução determinística da CapitalCred e alimenta a memória sem silenciar o robô
            const matchSimulacao = (texto || "").match(/\b(?:libera|libera[cç][aã]o|valor)\s*[:=]?\s*(?:r\$)?\s*(\d+[\d.,]*)/i);
            if (matchSimulacao && fluxo?.memoria) {
              const calculo = calcularReducaoCapitalCred(matchSimulacao[1]);
              if (calculo && calculo.cliente > 0) {
                await fluxo.memoria.guardarSimulacao(conversa.id, {
                  valor: calculo.clienteFormatado,
                  de: "consultor",
                });
                log.destaque(
                  `[${apelido}] 💰 Simulação informada pelo consultor: Total ${matchSimulacao[1]} -> Cliente ${calculo.clienteFormatado} (${calculo.regra}). Gravado na memória.`
                );

                // Se houver pendência aberta, encerra
                try {
                  await supabase
                    .from("pendencias")
                    .update({
                      status: "respondida",
                      resposta: calculo.clienteFormatado,
                      respondida_em: new Date().toISOString(),
                    })
                    .eq("id_conversa", conversa.id)
                    .eq("status", "aberta");
                } catch {}

                // Envia a proposta com o valor apurado pelo consultor sem inventar condições não informadas
                try {
                  const primeiroNomeCliente = conversa.nome ? conversa.nome.trim().split(/\s+/)[0] : "";
                  const saudacao = primeiroNomeCliente ? `${primeiroNomeCliente}, ` : "";
                  const propostaOficial = `${saudacao}conferi sua simulação aqui no sistema e o valor disponível para liberação é de ${calculo.clienteFormatado}. Ficou bom para você? Quer seguir com essa proposta?`;

                  await fluxo.abrirRascunho({
                    idConversa: conversa.id,
                    texto: propostaOficial,
                    categoria: "valor",
                    origem: "consultor",
                  });
                } catch {}

                // Não bloqueia em so_voce; deixa o funil seguir para o aceite e documentos
                return;
              }
            }

            // Se for início de contato, prospecção ou primeiro atendimento, o envio de abertura do consultor NÃO trava o bot
            const ehInicioOuProspeccao =
              conversa.etapa === "novo_contato" ||
              conversa.etapa === "primeiro_atendimento" ||
              conversa.etapa === "prospeccao" ||
              conversa.etapa === "novo" ||
              conversa.etapa === "perdido";

            if (!ehInicioOuProspeccao && !conversa.so_voce) {
              await supabase
                .from("conversas")
                .update({
                  so_voce: true,
                  estagio: "aguardando_cliente",
                  atualizado_em: new Date().toISOString(),
                })
                .eq("id", conversa.id);
              conversa.so_voce = true;
              log.info(`[${apelido}] 👤 Consultor interagiu manualmente no WhatsApp; controle assumido (so_voce: true).`);
            }
            return;
          }

          // Mensagem com documento/imagem do cliente
          if (ehDocumentoOuImagem(msgItem) && conversa.atender !== false) {
            await fluxo.marcarDocumentoRecebido(conversa);
            log.destaque(`[${apelido}] 📄 ${nome ?? telefone} enviou documento.`);
            return;
          }

          if (texto) {
            await fluxo.processarRecebida(conversa, texto, nome);
          }
        });
      }
    }
  }

  function iniciar() {
    servidor = http.createServer(async (req, res) => {
      // Endpoint de saúde
      if (req.method === "GET" && (req.url === "/health" || req.url === "/")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ status: "ok", servico: "vez-webhook" }));
        return;
      }

      if (req.method !== "POST" || !req.url?.startsWith("/webhook")) {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ erro: "Rota não encontrada" }));
        return;
      }

      // Validação de segurança por token (webhook secret)
      if (webhookSecret) {
        const secretRecebido =
          req.headers["x-webhook-secret"] ||
          req.headers["apikey"] ||
          new URL(req.url, `http://${req.headers.host}`).searchParams.get("secret");

        if (secretRecebido !== webhookSecret) {
          log.alerta("[Webhook] Requisição rejeitada: secret inválido ou ausente.");
          res.writeHead(401, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ erro: "Não autorizado" }));
          return;
        }
      }

      let corpoBruto = "";
      req.on("data", (chunk) => {
        corpoBruto += chunk;
        if (corpoBruto.length > 5_000_000) {
          // Proteção contra payloads gigantescos
          req.destroy();
        }
      });

      req.on("end", async () => {
        try {
          const json = JSON.parse(corpoBruto);
          if (allana && webhookSecret && eventoTemGrupo(json)) {
            await processarEvento(json);
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ recebido: true }));
            return;
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ recebido: true }));
          await processarEvento(json);
        } catch (erro) {
          if (!res.headersSent) {
            res.writeHead(erro instanceof SyntaxError ? 400 : 503, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ recebido: false }));
          }
          log.erro("[Webhook] Falha no processamento do evento.");
        }
      });
    });

    servidor.listen(porta, () => {
      log.info(`[Webhook] Servidor ativo ouvindo na porta ${porta}`);
    });

    return servidor;
  }

  return {
    iniciar,
    parar() {
      if (servidor) {
        servidor.close();
        servidor = null;
      }
    },
    processarEvento,
  };
}
