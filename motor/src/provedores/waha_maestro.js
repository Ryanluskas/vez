import { WahaProvedor } from "./waha_provedor.js";
import {
  ESTADOS_ENVIO,
  gerarChaveOperacaoEnvio,
  normalizarDestinoEnvio,
  obterOperacaoEnvio,
  registrarOperacaoResultadoIncerto,
  reconciliarOperacoesIncertas,
} from "../persistencia_envios.js";
import { log } from "../log.js";

/*
  ============================================================================
  MAESTRO WAHA — GESTOR DE SESSÕES WHATSAPP VIA WAHA (NOWEB)

  Mantém o ciclo de vida e a compatibilidade do WAHA com o motor Vez:
  - Gerencia sessões ativas e sincroniza com a tabela `conexoes` no Supabase
  - Fornece a interface `clientePara(idConexao)` com método `sendMessage(destino, texto)`
    compatível com `escuta.js` e `seguimento.js`
  - Persiste resultados desconhecidos (`resultado_incerto`) no banco (`operacoes_envio`)
    para bloquear reenvios automáticos mesmo após reboot do motor
  - Fornece consulta de evidência de entrega (`consultarEvidenciaEntrega`) para reconciliação
  - Preserva paridade com o Maestro Evolution API sem duplicação de lógica comercial
  ============================================================================
*/

const RECONFERIR_MS = 30_000;

export function criarMaestroWaha({
  supabase,
  userId,
  serverUrl = process.env.WAHA_SERVER_URL || "http://localhost:3000",
  apiKey = process.env.WAHA_API_KEY || "",
  session = process.env.WAHA_SESSION || "default",
  aoMudarEstado = () => {},
  provedorPadrao: provedorCustom = null,
}) {
  // idConexao -> { conexao, session, estado, provedor }
  const instanciasLigadas = new Map();
  // Cache em memória complementar ao banco: chaveEnvio (destino::texto) -> { destino, texto, registradoEm }
  const enviosIncertos = new Map();
  let relogio = null;

  // Provedor padrão para a sessão configurada
  const provedorPadrao = provedorCustom || new WahaProvedor({ serverUrl, apiKey, session });

  function gerarChaveEnvio(destino, texto) {
    const destLimpo = provedorPadrao._formatarChatId(destino) || String(destino || "").trim();
    const txtLimpo = String(texto || "").trim();
    return `${destLimpo}::${txtLimpo}`;
  }

  async function listarConexoes() {
    try {
      let { data, error } = await supabase
        .from("conexoes")
        .select("id, apelido, ativa, estado, evolution_instancia, waha_session, tipo_provedor, gateway_tipo, telefone")
        .order("apelido");

      if (error && (error.message.includes("gateway_tipo") || error.message.includes("waha_session"))) {
        const resLegado = await supabase
          .from("conexoes")
          .select("id, apelido, ativa, estado, telefone")
          .order("apelido");
        return resLegado.data ?? [];
      }

      if (error) {
        log.erro(`[WAHA Maestro] Erro ao ler conexões: ${error.message}`);
        return null;
      }

      // Isolamento estrito de conexões: seleciona apenas conexões WAHA ou sem gateway explícito quando WAHA está ativo.
      // Nunca absorve conexões marcadas explicitamente como 'evolution' ou 'whatsapp_web'.
      const gatewayAtivo = (process.env.WHATSAPP_PROVEDOR || process.env.VEZ_GATEWAY || "").toLowerCase().trim();
      const wahaConexoes = (data ?? []).filter((c) => {
        const g = (c.gateway_tipo || c.tipo_provedor || "").toLowerCase().trim();
        if (g === "evolution" || g === "whatsapp_web" || g === "playwright" || g === "wwebjs") {
          return false;
        }
        return g === "waha" || (!g && gatewayAtivo === "waha");
      });

      return wahaConexoes;
    } catch {
      return [];
    }
  }

  async function sincronizarConexao(conexao) {
    const apelido = conexao.apelido || "WAHA";
    const nomeSessao =
      conexao.waha_session ||
      conexao.evolution_instancia ||
      conexao.apelido ||
      session ||
      "default";

    if (!conexao.ativa) {
      instanciasLigadas.delete(conexao.id);
      return;
    }

    try {
      const provedor = new WahaProvedor({ serverUrl, apiKey, session: nomeSessao });
      const online = await provedor.estaOnline();

      if (!online) {
        log.alerta(`[WAHA Maestro] Servidor WAHA não responde em ${serverUrl} para a sessão "${nomeSessao}".`);
        return;
      }

      // Consulta status da sessão no WAHA
      const res = await fetch(`${serverUrl.replace(/\/+$/, "")}/api/sessions/${encodeURIComponent(nomeSessao)}`, {
        headers: provedor._headers(),
        signal: AbortSignal.timeout(5000),
      }).catch(() => null);

      if (!res || res.status === 404) {
        // Se a sessão não existe no WAHA, solicita inicialização
        await provedor.iniciar();
        return;
      }

      const dados = await res.json().catch(() => ({}));
      const statusWaha = dados?.status;

      if (statusWaha === "WORKING") {
        instanciasLigadas.set(conexao.id, {
          conexao,
          session: nomeSessao,
          estado: "conectado",
          provedor,
        });

        await supabase
          .from("conexoes")
          .update({
            estado: "conectado",
            qr: null,
            detalhe: "Conectado via WAHA (NOWEB).",
            visto_em: new Date().toISOString(),
          })
          .eq("id", conexao.id);

        aoMudarEstado("ligado", apelido);
      } else if (statusWaha === "SCAN_QR_CODE") {
        instanciasLigadas.delete(conexao.id);
        const qrCode = await provedor.obterQrCode();
        if (qrCode) {
          await supabase
            .from("conexoes")
            .update({
              estado: "aguardando_qr",
              qr: qrCode,
              detalhe: `Abra o WhatsApp e escaneie o QR Code do WAHA para a sessão "${apelido}".`,
              visto_em: new Date().toISOString(),
            })
            .eq("id", conexao.id);
        }
      } else {
        instanciasLigadas.delete(conexao.id);
      }
    } catch (err) {
      log.alerta(`[WAHA Maestro] Instância "${nomeSessao}": ${err.message}`);
    }
  }

  async function reconferir() {
    const conexoes = await listarConexoes();
    if (!conexoes || !conexoes.length) {
      // Se não há conexões WAHA cadastradas no banco, verifica se a sessão padrão está efetivamente WORKING
      const online = await provedorPadrao.estaOnline();
      if (!online) {
        instanciasLigadas.delete("default");
        return;
      }

      const resSessao = await fetch(
        `${serverUrl.replace(/\/+$/, "")}/api/sessions/${encodeURIComponent(session)}`,
        {
          headers: provedorPadrao._headers(),
          signal: AbortSignal.timeout(5000),
        }
      ).catch(() => null);

      if (resSessao && resSessao.ok) {
        const dadosSessao = await resSessao.json().catch(() => ({}));
        if (dadosSessao?.status === "WORKING") {
          instanciasLigadas.set("default", {
            conexao: { id: "default", apelido: "WAHA Default" },
            session,
            estado: "conectado",
            provedor: provedorPadrao,
          });
          return;
        }
      }

      instanciasLigadas.delete("default");
      return;
    }

    for (const conexao of conexoes) {
      await sincronizarConexao(conexao);
    }
  }

  /**
   * Consulta evidência real de entrega no histórico do chat do WAHA.
   * Só retorna `entregueConfirmado: true` quando há prova positiva da mensagem enviada (`fromMe === true`).
   * Ausência de confirmação NUNCA implica não envio.
   */
  async function consultarEvidenciaEntrega({
    destino,
    texto,
    idMensagemExterno = null,
    reservadoEm = null,
    idConexao = null,
    userId = null,
    chaveOperacao = null,
  } = {}) {
    const item = idConexao ? instanciasLigadas.get(idConexao) : instanciasLigadas.get("default");
    const provedor = item?.provedor || provedorPadrao;
    const destinoNormalizado = normalizarDestinoEnvio(destino);

    // Regra da Missão 02.6: Uma operação NÃO pode ser confirmada apenas por coincidência
    // de texto, timestamp, destinatário, hash do texto ou proximidade temporal.
    // O WAHA não possui campo de correlação customizado na chamada /api/sendText.
    // Portanto, SEM um idMensagemExterno inequívoco, o WAHA NÃO tem capacidade de correlacionar
    // com segurança uma mensagem no chat a uma operação específica.
    if (!idMensagemExterno) {
      return {
        entregueConfirmado: false,
        ausenciaConfirmacao: true,
        destino: destinoNormalizado,
        idConexao: idConexao || "default",
        gateway: "waha",
        chaveOperacao: chaveOperacao || null,
        userId: userId || null,
        motivo: "WAHA não fornece ID de correlação para operação sem idMensagemExterno; mantido em resultado_incerto para revisão humana.",
      };
    }

    const consulta = await provedor.consultarMensagensChat(destino, { limit: 50 });
    if (!consulta.ok || !Array.isArray(consulta.mensagens)) {
      return {
        entregueConfirmado: false,
        ausenciaConfirmacao: true,
        destino: destinoNormalizado,
        idConexao: idConexao || "default",
        gateway: "waha",
        chaveOperacao: chaveOperacao || null,
        userId: userId || null,
        motivo: consulta.erro || "Histórico indisponível no WAHA",
      };
    }

    // Busca ESTRITAMENTE pelo ID inequívoco que seja fromMe
    const encontrada = consulta.mensagens.find((m) => {
      if (!m.fromMe) return false;
      return m.id && String(m.id).trim() === String(idMensagemExterno).trim();
    });

    if (encontrada) {
      return {
        entregueConfirmado: true,
        idMensagemExterno: encontrada.id,
        destino: destinoNormalizado,
        idConexao: idConexao || "default",
        gateway: "waha",
        chaveOperacao: chaveOperacao || null,
        userId: userId || null,
        fonte: "waha_chat_history_id_match",
      };
    }

    return {
      entregueConfirmado: false,
      ausenciaConfirmacao: true,
      destino: destinoNormalizado,
      idConexao: idConexao || "default",
      gateway: "waha",
      chaveOperacao: chaveOperacao || null,
      userId: userId || null,
      motivo: `ID ${idMensagemExterno} não encontrado no histórico de mensagens enviadas do chat ${destinoNormalizado}`,
    };
  }

  return {
    async ligar() {
      log.info(`[WAHA Maestro] Iniciando gerenciador de sessões WAHA em ${serverUrl}...`);
      const online = await provedorPadrao.estaOnline();
      if (!online) {
        log.alerta(
          `[WAHA Maestro] Servidor WAHA não respondeu em ${serverUrl}. ` +
            `Certifique-se de que o contêiner 'waha' está ativo no Docker.`
        );
      } else {
        log.destaque(`[WAHA Maestro] Conectado ao servidor WAHA em ${serverUrl}.`);
      }

      await reconferir();
      relogio = setInterval(() => {
        reconferir().catch((e) => log.erro(`[WAHA Maestro] ${e.message}`));
      }, RECONFERIR_MS);
      relogio.unref?.();
    },

    clientePara(idConexao) {
      // Proíbe troca automática para outro número: sem idConexao explícito, falha fechado.
      if (!idConexao) return null;
      const item = instanciasLigadas.get(idConexao) ?? null;

      if (!item || item.estado !== "conectado") {
        return null;
      }

      const provedor = item.provedor || provedorPadrao;
      return {
        async sendMessage(destino, texto, opcoes = {}) {
          if (!destino || !texto) {
            throw new Error("[WAHA Maestro] Destino ou texto ausente para disparo.");
          }

          const chaveEnvio = gerarChaveEnvio(destino, texto);
          const chaveOperacaoDireta = gerarChaveOperacaoEnvio({
            tipoOrigem: "manual",
            destino,
            texto,
          });

          // 1. Verifica bloqueio em memória ou persistido no banco (sobrevive a reboot)
          let bloqueadoNoBanco = false;
          if (!enviosIncertos.has(chaveEnvio) && supabase) {
            const opPersistida = await obterOperacaoEnvio(supabase, {
              chaveOperacao: chaveOperacaoDireta,
              userId,
            }).catch(() => null);
            if (opPersistida && opPersistida.estado === ESTADOS_ENVIO.RESULTADO_INCERTO) {
              bloqueadoNoBanco = true;
              enviosIncertos.set(chaveEnvio, {
                destino,
                texto,
                registradoEm: Date.now(),
              });
            }
          }

          if (enviosIncertos.has(chaveEnvio) || bloqueadoNoBanco) {
            const erroBloqueio = new Error(
              "[WAHA Maestro] Reenvio bloqueado: envio anterior para este destinatário terminou com resultado incerto (timeout) e aguarda reconciliação."
            );
            erroBloqueio.resultadoIncerto = true;
            erroBloqueio.bloqueadoPorIncerteza = true;
            throw erroBloqueio;
          }

          const resultado = await provedor.enviarTexto(destino, texto, {
            operacaoEnvio: opcoes?.operacaoEnvio ?? null,
          });
          if (!resultado.ok) {
            const erro = new Error(resultado.erro || "Falha no envio via WAHA.");
            if (resultado.resultadoIncerto) {
              erro.resultadoIncerto = true;
              enviosIncertos.set(chaveEnvio, {
                destino,
                texto,
                registradoEm: Date.now(),
              });
              if (supabase) {
                // Só cria registro 'manual:...' se a operação ainda não estiver rastreada por rascunho/followup
                try {
                  const destNorm = provedor._formatarChatId(destino) || String(destino).trim();
                  const { data: jaRastreadas } = await supabase
                    .from("operacoes_envio")
                    .select("id, chave_operacao")
                    .eq("destino", destNorm);
                  const jaExisteParaMesmoTexto = (jaRastreadas ?? []).some(
                    (r) => r.chave_operacao && r.chave_operacao !== chaveOperacaoDireta
                  );
                  if (!jaExisteParaMesmoTexto) {
                    await registrarOperacaoResultadoIncerto(supabase, {
                      chaveOperacao: chaveOperacaoDireta,
                      userId,
                      idConexao: item.conexao?.id || null,
                      gateway: "waha",
                      tipoOrigem: "manual",
                      idOrigem: chaveOperacaoDireta,
                      destino,
                      texto,
                      erro: resultado.erro || "Timeout no envio via WAHA",
                    });
                  }
                } catch {}
              }
            }
            throw erro;
          }

          return {
            id: resultado.idMensagem,
            keyId: resultado.idMensagem,
            key: { id: resultado.idMensagem },
          };
        },
        info: {
          wid: { user: item.conexao?.telefone || null },
        },
        session: item.session,
      };
    },

    qualquerCliente() {
      for (const [idConexao, item] of instanciasLigadas.entries()) {
        if (item.estado === "conectado") {
          return this.clientePara(idConexao);
        }
      }
      return null;
    },

    quantosLigados() {
      return instanciasLigadas.size;
    },

    notificarMudancaDeInstancia(nomeInstancia, estado) {
      for (const [idConexao, item] of instanciasLigadas.entries()) {
        if (item.session === nomeInstancia) {
          item.estado = estado;
          if (estado !== "conectado") {
            instanciasLigadas.delete(idConexao);
          }
          return Promise.resolve();
        }
      }
      if (estado === "conectado") {
        return reconferir().catch(() => {});
      }
      return Promise.resolve();
    },

    async desligarTudo() {
      if (relogio) clearInterval(relogio);
      relogio = null;
      instanciasLigadas.clear();
      enviosIncertos.clear();
      log.info("[WAHA Maestro] Encerrado.");
    },

    consultarEvidenciaEntrega,

    async reconciliarEnviosIncertos() {
      const resultado = await reconciliarOperacoesIncertas({
        supabase,
        userId,
        consultarEvidenciaGateway: consultarEvidenciaEntrega,
      });
      for (const det of resultado.detalhes) {
        if (det.acao === "confirmado_sem_reenvio") {
          // Limpa cache em memória das operações reconciliadas com prova positiva
          for (const [chave, val] of enviosIncertos.entries()) {
            const chaveOp = gerarChaveOperacaoEnvio({
              tipoOrigem: "manual",
              destino: val.destino,
              texto: val.texto,
            });
            if (chaveOp === det.chaveOperacao) {
              enviosIncertos.delete(chave);
            }
          }
        }
      }
      return resultado;
    },

    reconciliarEnvioIncerto(destino, texto) {
      const chaveEnvio = gerarChaveEnvio(destino, texto);
      return enviosIncertos.delete(chaveEnvio);
    },

    temEnvioIncerto(destino, texto) {
      const chaveEnvio = gerarChaveEnvio(destino, texto);
      return enviosIncertos.has(chaveEnvio);
    },

    limparEnviosIncertos() {
      enviosIncertos.clear();
    },

    provedorPadrao,
  };
}
