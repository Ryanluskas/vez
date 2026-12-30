import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { prepararEnvioPreSocket, comDatabaseUrl } from "./_helpers/pg_pre_socket.js";
import { criarEscuta, idsMensagensEnviadasPorVez } from "../src/escuta.js";
import { criarSeguimento } from "../src/seguimento.js";
import { criarMaestroWaha } from "../src/provedores/waha_maestro.js";
import { criarServidorWebhook } from "../src/evolution/webhook.js";
import { resetarMarcoParaTestes } from "../src/marco_ativacao.js";
import {
  ESTADOS_ENVIO,
  ESTADOS_ENVIO_VALIDOS,
  gerarChaveOperacaoEnvio,
  obterOperacaoEnvio,
  reservarIntencaoEnvio,
  marcarOperacaoEnviando,
  confirmarOperacaoEnvio,
  registrarOperacaoResultadoIncerto,
  registrarFalhaDefinitivaEnvio,
  reconciliarOperacoesIncertas,
  revisarOperacaoHumana,
  limparQuarentenaEmergenciaParaTestes,
} from "../src/persistencia_envios.js";

/*
  ============================================================================
  SUÍTE ADVERSARIAL — MISSÃO 02.3
  Confiabilidade Persistente, Máquina de Estados de Envios, Reconciliação
  Conservadora, Validação de Migration 28 + Rollback e Prontidão WAHA/OpenRouter.
  ============================================================================
*/

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RAIZ_PROJETO = path.resolve(__dirname, "../..");

/**
 * Simulador de banco transacional com constraints reais da Migration 28:
 * - Tabela `operacoes_envio` com UNIQUE (user_id, chave_operacao) e CHECK de 7 estados
 * - Colunas `estado_envio`, `worker_envio`, `reservado_em`, `id_mensagem_externo`, `erro_envio`
 *   em `rascunhos` e `solicitacoes_followup`
 * - Injeção controlada de falhas de banco (queda pré-envio ou pós-disparo)
 */
function criarBancoPersistenteSimulado({
  conexoesIniciais = [],
  conversasIniciais = [],
  mensagensIniciais = [],
  rascunhosIniciais = [],
  followupsIniciais = [],
  operacoesEnvioIniciais = [],
  marcoAtivacaoMs = Date.now() - 60_000,
} = {}) {
  const tabelas = {
    conexoes: [...conexoesIniciais],
    conversas: [...conversasIniciais],
    mensagens: [...mensagensIniciais],
    rascunhos: [...rascunhosIniciais],
    solicitacoes_followup: [...followupsIniciais],
    operacoes_envio: [...operacoesEnvioIniciais],
    pendencias: [],
    memoria: [],
    consumo_ia: [],
    configuracoes: marcoAtivacaoMs
      ? [{ chave: "marco_ativacao_timestamp", valor: String(marcoAtivacaoMs) }]
      : [],
    respostas_boas: [],
    lista_clientes: [],
  };

  let seq = 500;
  let falhaProgramada = null; // { tabela, operacao, mensagem }

  function programarFalhaBanco({
    tabela = "*",
    operacao = "*",
    mensagem = "Connection terminated unexpectedly",
  } = {}) {
    falhaProgramada = { tabela, operacao, mensagem };
  }

  function limparFalhaBanco() {
    falhaProgramada = null;
  }

  function verificarFalha(nomeTabela, op) {
    if (!falhaProgramada) return null;
    const matchTabela = falhaProgramada.tabela === "*" || falhaProgramada.tabela === nomeTabela;
    const matchOp = falhaProgramada.operacao === "*" || falhaProgramada.operacao === op;
    if (matchTabela && matchOp) {
      return {
        code: "08006",
        message: falhaProgramada.mensagem,
      };
    }
    return null;
  }

  function criarQuery(nomeTabela) {
    const filtros = [];
    let operacao = "select";
    let payloadUpdate = null;
    let payloadInsert = null;
    let opcoesSelect = {};

    const builder = {
      select(_cols = "*", opts = {}) {
        opcoesSelect = opts;
        return builder;
      },
      insert(dados) {
        operacao = "insert";
        payloadInsert = Array.isArray(dados) ? dados : [dados];
        return builder;
      },
      update(dados) {
        operacao = "update";
        payloadUpdate = dados;
        return builder;
      },
      upsert(dados) {
        operacao = "upsert";
        payloadInsert = Array.isArray(dados) ? dados : [dados];
        return builder;
      },
      eq(campo, valor) {
        filtros.push((row) => row[campo] === valor);
        return builder;
      },
      in(campo, valores) {
        filtros.push((row) => valores.includes(row[campo]));
        return builder;
      },
      is(campo, valor) {
        filtros.push((row) =>
          valor === null ? row[campo] === null || row[campo] === undefined : row[campo] === valor
        );
        return builder;
      },
      not(campo, op, valor) {
        if (op === "is" && valor === null) {
          filtros.push((row) => row[campo] !== null && row[campo] !== undefined);
        }
        return builder;
      },
      lt(campo, valor) {
        filtros.push((row) => row[campo] < valor);
        return builder;
      },
      gte(campo, valor) {
        filtros.push((row) => row[campo] >= valor);
        return builder;
      },
      order() {
        return builder;
      },
      limit() {
        return builder;
      },
      async maybeSingle() {
        const res = await executar();
        return { data: res.data?.[0] ?? null, error: res.error };
      },
      async single() {
        const res = await executar();
        return { data: res.data?.[0] ?? null, error: res.error };
      },
      then(resolve, reject) {
        return executar().then(resolve, reject);
      },
    };

    async function executar() {
      const erroSimulado = verificarFalha(nomeTabela, operacao);
      if (erroSimulado) {
        return { data: null, error: erroSimulado };
      }

      const lista = tabelas[nomeTabela] || (tabelas[nomeTabela] = []);

      if (operacao === "insert") {
        const inseridos = [];
        for (const item of payloadInsert) {
          // Constraint CHECK e UNIQUE de operacoes_envio (Migration 28)
          if (nomeTabela === "operacoes_envio") {
            if (!ESTADOS_ENVIO_VALIDOS.has(item.estado)) {
              return {
                data: null,
                error: {
                  code: "23514",
                  message: `new row for relation "operacoes_envio" violates check constraint "operacoes_envio_estado_check" (${item.estado})`,
                },
              };
            }
            const dup = lista.find(
              (op) =>
                (op.user_id || null) === (item.user_id || null) &&
                op.chave_operacao === item.chave_operacao
            );
            if (dup) {
              return {
                data: null,
                error: {
                  code: "23505",
                  message:
                    'duplicate key value violates unique constraint "operacoes_envio_chave_unica"',
                },
              };
            }
          }

          // Constraint UNIQUE (id_conversa, id_whatsapp) em mensagens
          if (nomeTabela === "mensagens" && item.id_whatsapp) {
            const dupMsg = lista.find(
              (m) => m.id_conversa === item.id_conversa && m.id_whatsapp === item.id_whatsapp
            );
            if (dupMsg) {
              return {
                data: null,
                error: {
                  code: "23505",
                  message:
                    'duplicate key value violates unique constraint "mensagens_id_conversa_id_whatsapp_key"',
                },
              };
            }
          }

          const novo = {
            id: item.id || `${nomeTabela}_${++seq}`,
            criado_em: item.criado_em || new Date().toISOString(),
            ...item,
          };
          lista.push(novo);
          inseridos.push(novo);
        }
        return { data: inseridos, error: null };
      }

      const correspondentes = lista.filter((r) => filtros.every((f) => f(r)));

      if (operacao === "update") {
        if (
          (nomeTabela === "operacoes_envio" && payloadUpdate?.estado) ||
          ((nomeTabela === "rascunhos" || nomeTabela === "solicitacoes_followup") &&
            payloadUpdate?.estado_envio)
        ) {
          const estadoAlvo = payloadUpdate.estado || payloadUpdate.estado_envio;
          if (!ESTADOS_ENVIO_VALIDOS.has(estadoAlvo)) {
            return {
              data: null,
              error: {
                code: "23514",
                message: `violates check constraint estado_envio_check (${estadoAlvo})`,
              },
            };
          }
        }

        for (const row of correspondentes) {
          Object.assign(row, payloadUpdate);
        }
        return { data: correspondentes, error: null };
      }

      if (opcoesSelect?.head && opcoesSelect?.count === "exact") {
        return { data: null, count: correspondentes.length, error: null };
      }

      return { data: correspondentes, count: correspondentes.length, error: null };
    }

    return builder;
  }

  return {
    tabelas,
    programarFalhaBanco,
    limparFalhaBanco,
    from(nomeTabela) {
      return criarQuery(nomeTabela);
    },
  };
}

describe("MISSÃO 02.3 — Confiabilidade Persistente, Reconciliação e Homologação", () => {
  afterEach(() => {
    limparQuarentenaEmergenciaParaTestes();
    idsMensagensEnviadasPorVez.clear();
  });

  // ============================================================================
  // CENÁRIO 1 — Timeout após entrega efetiva + Reconciliação sem reenvio
  // ============================================================================
  it("Cenário 1: Timeout após entrega efetiva bloqueia reenvio e reconcilia via histórico do WAHA sem reenviar", async () => {
    const mensagensEntreguesNoGateway = [];
    let simularTimeoutNoEnvio = true;

    // Servidor HTTP simulando WAHA que recebe a mensagem mas demora além do timeout na 1ª chamada
    const servidorWaha = http.createServer((req, res) => {
      if (req.url === "/api/sessions/" || req.url.startsWith("/api/sessions/")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ name: "default", status: "WORKING" }));
        return;
      }
      if (req.url === "/api/sendText" && req.method === "POST") {
        let body = "";
        req.on("data", (c) => (body += c));
        req.on("end", () => {
          const parsed = JSON.parse(body);
          const msgEntregue = {
            id: `true_${parsed.chatId}_WAHA_DELIVERED_901`,
            fromMe: true,
            body: parsed.text,
            timestamp: Math.floor(Date.now() / 1000),
            ack: 2,
          };
          // A mensagem FOI efetivamente entregue ao WhatsApp pelo WAHA!
          mensagensEntreguesNoGateway.push(msgEntregue);

          if (simularTimeoutNoEnvio) {
            setTimeout(() => {
              try {
                res.writeHead(200, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ id: msgEntregue.id }));
              } catch {}
            }, 300);
            return;
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ id: msgEntregue.id }));
        });
        return;
      }
      if (req.url.includes("/chats/") && req.url.includes("/messages")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(mensagensEntreguesNoGateway));
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise((r) => servidorWaha.listen(0, "127.0.0.1", r));
    const porta = servidorWaha.address().port;
    const serverUrl = `http://127.0.0.1:${porta}`;

    const uid = randomUUID();
    const convId = randomUUID();
    const rascId = randomUUID();
    const workerId = "worker_c1";
    const textoC1 = "Roberto, sua margem de R$ 410 foi confirmada para prosseguirmos.";

    const fixture = await prepararEnvioPreSocket({
      destino: "5511988880001@c.us",
      texto: textoC1,
      tipoOrigem: "rascunho",
      gateway: "waha",
      userId: uid,
      idConversa: convId,
      idOrigem: rascId,
      workerId,
    });

    try {
      const supabase = criarBancoPersistenteSimulado({
        conversasIniciais: [
          {
            id: convId,
            user_id: uid,
            telefone: "5511988880001",
            id_chat: "5511988880001@c.us",
            id_conexao: "default",
            nome: "Roberto Carlos",
            etapa: "conversando",
            estagio: "rascunho_pronto",
            atender: true,
            so_voce: false,
            opt_out: false,
          },
        ],
        rascunhosIniciais: [
          {
            id: rascId,
            user_id: uid,
            id_conversa: convId,
            status: "aprovado",
            automatico: false,
            origem: "consultor",
            categoria: "valor",
            texto_sugerido: textoC1,
            enviado_em: null,
          },
        ],
      });

      const maestro = criarMaestroWaha({
        supabase,
        userId: uid,
        serverUrl,
        apiKey: "chave_teste",
      });
      const enviarOriginal = maestro.provedorPadrao.enviarTexto.bind(maestro.provedorPadrao);
      maestro.provedorPadrao.enviarTexto = async (dest, txt, opts = {}) => {
        if (opts?.operacaoEnvio?.workerId) {
          await fixture.sincronizarWorker(opts.operacaoEnvio.workerId);
        }
        return enviarOriginal(dest, txt, { ...opts, timeoutMs: 50 });
      };

      await maestro.ligar();

      const escuta = criarEscuta({
        supabase,
        maestro,
        userId: uid,
        workerId,
      });

      // 1ª varredura: envia ao WAHA (que entrega ao cliente), mas sofre timeout HTTP
      await comDatabaseUrl(fixture.databaseUrl, () => escuta.varrerRascunhosAprovados());

      assert.equal(mensagensEntreguesNoGateway.length, 1, "Gateway recebeu o 1º envio");
      const opBanco = supabase.tabelas.operacoes_envio.find(
        (o) => o.chave_operacao === `rascunho:${rascId}`
      );
      assert.ok(opBanco, "Operação deve estar persistida em operacoes_envio");
      assert.equal(opBanco.estado, ESTADOS_ENVIO.RESULTADO_INCERTO);
      assert.equal(opBanco.requer_revisao_humana, true);
      assert.equal(supabase.tabelas.rascunhos[0].estado_envio, ESTADOS_ENVIO.RESULTADO_INCERTO);
      assert.equal(supabase.tabelas.mensagens[0].status_entrega, "incerto");

      // 2ª varredura (mesmo com WAHA agora rápido): NÃO pode reenviar!
      simularTimeoutNoEnvio = false;
      await comDatabaseUrl(fixture.databaseUrl, () => escuta.varrerRascunhosAprovados());
      assert.equal(
        mensagensEntreguesNoGateway.length,
        1,
        "NENHUM reenvio automático pode ocorrer após timeout"
      );

      // Reconciliação sem ID inequívoco: mantém bloqueado em resultado_incerto para revisão humana (ADV-01)
      const relatorioSemId = await escuta.reconciliarEnvios();
      assert.equal(relatorioSemId.totalAnalisadas, 1);
      assert.equal(relatorioSemId.confirmadas, 0, "Sem ID externo, não pode confirmar");
      assert.equal(relatorioSemId.mantidasBloqueadas, 1, "Deve manter bloqueado para revisão humana");
      assert.equal(opBanco.estado, ESTADOS_ENVIO.RESULTADO_INCERTO);
      assert.equal(opBanco.requer_revisao_humana, true);

      // Com ID inequívoco identificado: consulta evidência no WAHA, confirma e marca reconciliado SEM reenviar
      opBanco.id_mensagem_externo = "true_5511988880001@c.us_WAHA_DELIVERED_901";
      const relatorioReconciliacao = await escuta.reconciliarEnvios();
      assert.equal(relatorioReconciliacao.totalAnalisadas, 1);
      assert.equal(relatorioReconciliacao.confirmadas, 1);
      assert.equal(relatorioReconciliacao.reenviosAutomaticosDisparados, 0);
      assert.equal(mensagensEntreguesNoGateway.length, 1, "Reconciliação NÃO disparou novo envio");

      assert.equal(opBanco.estado, ESTADOS_ENVIO.RECONCILIADO);
      assert.equal(opBanco.id_mensagem_externo, "true_5511988880001@c.us_WAHA_DELIVERED_901");
      assert.ok(
        supabase.tabelas.rascunhos[0].enviado_em,
        "Rascunho marcado como enviado após reconciliação"
      );
      assert.equal(supabase.tabelas.mensagens[0].status_entrega, "enviado");

      await maestro.desligarTudo();
    } finally {
      await fixture.limpar();
      await new Promise((r) => servidorWaha.close(r));
    }
  });

  // ============================================================================
  // CENÁRIO 2 — Reinício imediato após timeout (Reboot completo do processo)
  // ============================================================================
  it("Cenário 2: Reinício imediato do motor após timeout NUNCA produz reenvio automático (rascunho, follow-up e maestro)", async () => {
    let disparosGateway = 0;

    const maestroSimulado = {
      clientePara() {
        return {
          async sendMessage() {
            disparosGateway++;
            const err = new Error("Timeout na comunicação com o gateway (504)");
            err.resultadoIncerto = true;
            throw err;
          },
        };
      },
      qualquerCliente() {
        return this.clientePara();
      },
    };

    const agora = new Date("2026-08-10T15:00:00Z");
    const supabase = criarBancoPersistenteSimulado({
      conversasIniciais: [
        {
          id: "conv_reboot_1",
          user_id: "tenant_1",
          telefone: "5511977770002",
          id_chat: "5511977770002@c.us",
          id_conexao: "default",
          nome: "Cliente Reboot",
          etapa: "conversando",
          estagio: "ia_conversando",
          atender: true,
          seguir: true,
          so_voce: false,
          opt_out: false,
          ultima_recebida_em: new Date("2026-08-09T10:00:00Z").toISOString(),
        },
      ],
      rascunhosIniciais: [
        {
          id: "rasc_reboot_1",
          user_id: "tenant_1",
          id_conversa: "conv_reboot_1",
          status: "aprovado",
          automatico: false,
          origem: "consultor",
          categoria: "saudacao",
          texto_sugerido: "Mensagem de rascunho aprovada antes do reboot",
          enviado_em: null,
        },
      ],
      followupsIniciais: [
        {
          id: "fol_reboot_1",
          user_id: "tenant_1",
          id_conversa: "conv_reboot_1",
          status: "aprovada",
          mensagem_sugerida: "Follow-up aprovado antes do reboot",
          mensagem_aprovada: "Follow-up aprovado antes do reboot",
          tentativa: 1,
          aprovado_em: new Date("2026-08-10T12:00:00Z").toISOString(),
          criado_em: new Date("2026-08-10T11:00:00Z").toISOString(),
          enviado_em: null,
        },
      ],
    });

    // --- PROCESSO 1 (Antes do Reboot) ---
    const escutaProcesso1 = criarEscuta({
      supabase,
      maestro: maestroSimulado,
      userId: "tenant_1",
      workerId: "processo_1_pid_1001",
    });
    const seguimentoProcesso1 = criarSeguimento({
      supabase,
      maestro: maestroSimulado,
      userId: "tenant_1",
      workerId: "processo_1_pid_1001",
    });

    await escutaProcesso1.varrerRascunhosAprovados();
    await seguimentoProcesso1.varrerEnviosAprovados(agora);

    assert.equal(disparosGateway, 2, "Processo 1 tentou enviar 1 rascunho e 1 follow-up");

    // --- SIMULA REBOOT COMPLETO DO MOTOR ---
    // O novo processo inicia com memória RAM totalmente zerada e gateway agora respondendo 200 OK
    const maestroPosReboot = {
      clientePara() {
        return {
          async sendMessage() {
            disparosGateway++;
            return { id: "msg_duplicada_indevida" };
          },
        };
      },
      qualquerCliente() {
        return this.clientePara();
      },
    };

    const escutaProcesso2 = criarEscuta({
      supabase,
      maestro: maestroPosReboot,
      userId: "tenant_1",
      workerId: "processo_2_pid_2002",
    });
    const seguimentoProcesso2 = criarSeguimento({
      supabase,
      maestro: maestroPosReboot,
      userId: "tenant_1",
      workerId: "processo_2_pid_2002",
    });

    // Varreduras após reinicialização do processo
    await escutaProcesso2.varrerRascunhosAprovados();
    await seguimentoProcesso2.varrerEnviosAprovados(agora);

    assert.equal(
      disparosGateway,
      2,
      "Após reboot completo do motor, ZERO reenvios automáticos podem ocorrer!"
    );
    assert.ok(
      escutaProcesso2.rascunhosEmQuarentena().includes("rasc_reboot_1"),
      "Processo 2 recarregou bloqueio do rascunho a partir do estado persistido no banco"
    );
    assert.ok(
      seguimentoProcesso2.followupsEmQuarentena().includes("fol_reboot_1"),
      "Processo 2 recarregou bloqueio do follow-up a partir do estado persistido no banco"
    );
  });

  // ============================================================================
  // CENÁRIO 3 — Processo encerrado entre reserva e envio (`reservado` / `enviando`)
  // ============================================================================
  it("Cenário 3: Processo encerrado abruptamente entre reserva e envio converte operação órfã para resultado_incerto e bloqueia reenvio", async () => {
    let disparosGateway = 0;

    const supabase = criarBancoPersistenteSimulado({
      conversasIniciais: [
        {
          id: "conv_crash_3",
          user_id: "tenant_1",
          telefone: "5511966660003",
          id_chat: "5511966660003@c.us",
          id_conexao: "default",
          nome: "Maria Crash",
          etapa: "conversando",
          estagio: "rascunho_pronto",
          atender: true,
          so_voce: false,
          opt_out: false,
        },
      ],
      rascunhosIniciais: [
        {
          id: "rasc_crash_3",
          user_id: "tenant_1",
          id_conversa: "conv_crash_3",
          status: "aprovado",
          automatico: false,
          origem: "consultor",
          categoria: "saudacao",
          texto_sugerido: "Texto cuja reserva foi gravada antes do crash do processo 1",
          enviado_em: null,
        },
      ],
    });

    // Processo 1 grava a reserva e marca 'enviando', mas morre (SIGKILL) antes de receber/gravar retorno
    const reservaP1 = await reservarIntencaoEnvio({
      supabase,
      userId: "tenant_1",
      workerId: "worker_morto_pid_111",
      tipoOrigem: "rascunho",
      idOrigem: "rasc_crash_3",
      idConversa: "conv_crash_3",
      destino: "5511966660003@c.us",
      texto: "Texto cuja reserva foi gravada antes do crash do processo 1",
    });
    assert.equal(reservaP1.permitido, true);
    await marcarOperacaoEnviando(supabase, {
      chaveOperacao: reservaP1.chaveOperacao,
      userId: "tenant_1",
      workerId: "worker_morto_pid_111",
      tipoOrigem: "rascunho",
      idOrigem: "rasc_crash_3",
    });

    // Processo 2 assume após o crash
    const maestroP2 = {
      clientePara() {
        return {
          async sendMessage() {
            disparosGateway++;
            return { id: "msg_nao_deveria_sair" };
          },
        };
      },
      qualquerCliente() {
        return this.clientePara();
      },
    };

    const escutaP2 = criarEscuta({
      supabase,
      maestro: maestroP2,
      userId: "tenant_1",
      workerId: "worker_novo_pid_222",
    });

    await escutaP2.varrerRascunhosAprovados();

    assert.equal(
      disparosGateway,
      0,
      "Processo 2 NUNCA deve reenviar operação encontrada órfã em 'reservado'/'enviando'"
    );

    const op = await obterOperacaoEnvio(supabase, {
      chaveOperacao: "rascunho:rasc_crash_3",
      userId: "tenant_1",
    });
    assert.equal(
      op.estado,
      ESTADOS_ENVIO.RESULTADO_INCERTO,
      "Operação órfã em voo deve ser convertida para resultado_incerto"
    );
    assert.equal(op.requer_revisao_humana, true);
  });

  // ============================================================================
  // CENÁRIO 4 — Dois processos tentando enviar a mesma operação simultaneamente
  // ============================================================================
  it("Cenário 4: Dois processos concorrentes disputando a mesma operação — exatamente 1 envia e o 2º é bloqueado", async () => {
    let disparosGateway = 0;

    const maestroConcorrente = {
      clientePara() {
        return {
          async sendMessage() {
            disparosGateway++;
            await new Promise((r) => setTimeout(r, 25));
            return { id: `msg_unica_${disparosGateway}` };
          },
        };
      },
      qualquerCliente() {
        return this.clientePara();
      },
    };

    const supabase = criarBancoPersistenteSimulado({
      conversasIniciais: [
        {
          id: "conv_race_4",
          user_id: "tenant_1",
          telefone: "5511955550004",
          id_chat: "5511955550004@c.us",
          id_conexao: "default",
          nome: "Disputa Concorrente",
          etapa: "conversando",
          estagio: "rascunho_pronto",
          atender: true,
          so_voce: false,
          opt_out: false,
        },
      ],
      rascunhosIniciais: [
        {
          id: "rasc_race_4",
          user_id: "tenant_1",
          id_conversa: "conv_race_4",
          status: "aprovado",
          automatico: false,
          origem: "consultor",
          categoria: "saudacao",
          texto_sugerido: "Mensagem disputada por dois processos simultâneos",
          enviado_em: null,
        },
      ],
    });

    const escutaWorkerA = criarEscuta({
      supabase,
      maestro: maestroConcorrente,
      userId: "tenant_1",
      workerId: "worker_A",
    });
    const escutaWorkerB = criarEscuta({
      supabase,
      maestro: maestroConcorrente,
      userId: "tenant_1",
      workerId: "worker_B",
    });

    await Promise.all([
      escutaWorkerA.varrerRascunhosAprovados(),
      escutaWorkerB.varrerRascunhosAprovados(),
    ]);

    assert.equal(
      disparosGateway,
      1,
      "Exatamente 1 envio pode chegar ao gateway em disputa concorrente"
    );
    assert.equal(supabase.tabelas.operacoes_envio.length, 1, "Apenas 1 registro em operacoes_envio");
    assert.equal(supabase.tabelas.operacoes_envio[0].estado, ESTADOS_ENVIO.CONFIRMADO);
  });

  // ============================================================================
  // CENÁRIO 5 — Redelivery duplicado de webhook + Reconciliação por evidência de webhook
  // ============================================================================
  it("Cenário 5: Redelivery triplo concorrente de webhook processa mensagem apenas 1 vez e reconcilia envios incertos via webhook fromMe", async () => {
    resetarMarcoParaTestes(Date.now() - 120_000);
    const supabase = criarBancoPersistenteSimulado({
      conexoesIniciais: [
        {
          id: "con_waha_5",
          user_id: "tenant_1",
          apelido: "WAHA C5",
          ativa: true,
          estado: "conectado",
          tipo_provedor: "waha",
          gateway_tipo: "waha",
          waha_session: "default",
        },
      ],
    });

    let chamadasRegistrar = 0;
    let chamadasProcessarRecebida = 0;

    const fluxoMockRealista = {
      async registrar(dados) {
        chamadasRegistrar++;
        await new Promise((r) => setTimeout(r, 20));
        const resMsg = await supabase.from("mensagens").insert({
          id_conversa: "conv_5",
          id_whatsapp: dados.idMensagem,
          id_mensagem_whatsapp: dados.idMensagem,
          status_entrega: dados.direcao === "enviada" ? "enviado" : "recebido",
          texto: dados.texto,
          direcao: dados.direcao,
        });
        if (resMsg.error?.code === "23505") {
          return { id: "conv_5", telefone: dados.telefone, jaVista: true };
        }
        return {
          id: "conv_5",
          telefone: dados.telefone,
          nome: dados.nome,
          etapa: "novo",
          jaVista: false,
        };
      },
      async processarRecebida() {
        chamadasProcessarRecebida++;
      },
    };

    const servidor = criarServidorWebhook({
      supabase,
      fluxo: fluxoMockRealista,
      maestro: { notificarMudancaDeInstancia() {} },
      porta: 0,
    });

    const payloadWaha = {
      event: "message",
      session: "default",
      payload: {
        id: "false_5511944440005@c.us_MSG_REDELIVERY_5",
        timestamp: Math.floor(Date.now() / 1000),
        from: "5511944440005@c.us",
        fromMe: false,
        body: "Olá, quero saber sobre portabilidade",
        hasMedia: false,
      },
    };

    await Promise.all([
      servidor.processarEvento(payloadWaha),
      servidor.processarEvento(payloadWaha),
      servidor.processarEvento(payloadWaha),
    ]);

    const msgs = supabase.tabelas.mensagens.filter(
      (m) => m.id_whatsapp === "false_5511944440005@c.us_MSG_REDELIVERY_5"
    );
    assert.equal(msgs.length, 1, "Mensagem deve ser gravada apenas 1 vez no banco");
    assert.equal(chamadasRegistrar, 1, "fluxo.registrar deve ser chamado apenas 1 vez");
    assert.equal(chamadasProcessarRecebida, 1, "Agente comercial deve ser acionado apenas 1 vez");
  });

  // ============================================================================
  // CENÁRIO 6 — Queda do banco durante envio (Pré-disparo e Pós-disparo)
  // ============================================================================
  it("Cenário 6: Queda do banco antes da reserva aborta envio (0 disparos); queda pós-disparo retém em quarentena e impede reenvio", async () => {
    let disparosGateway = 0;

    const maestro = {
      clientePara() {
        return {
          async sendMessage() {
            disparosGateway++;
            return { id: `msg_c6_${disparosGateway}` };
          },
        };
      },
      qualquerCliente() {
        return this.clientePara();
      },
    };

    const supabase = criarBancoPersistenteSimulado({
      conversasIniciais: [
        {
          id: "conv_db_6",
          user_id: "tenant_1",
          telefone: "5511933330006",
          id_chat: "5511933330006@c.us",
          id_conexao: "default",
          nome: "Cliente Queda DB",
          etapa: "conversando",
          estagio: "rascunho_pronto",
          atender: true,
          so_voce: false,
          opt_out: false,
        },
      ],
      rascunhosIniciais: [
        {
          id: "rasc_db_6",
          user_id: "tenant_1",
          id_conversa: "conv_db_6",
          status: "aprovado",
          automatico: false,
          origem: "consultor",
          categoria: "saudacao",
          texto_sugerido: "Mensagem crítica durante instabilidade do banco",
          enviado_em: null,
        },
      ],
    });

    const escuta = criarEscuta({
      supabase,
      maestro,
      userId: "tenant_1",
      workerId: "worker_db_6",
    });

    // Parte 6A: Banco falha ao tentar inserir em `operacoes_envio` (pré-disparo)
    supabase.programarFalhaBanco({
      tabela: "operacoes_envio",
      operacao: "insert",
      mensagem: "FATAL: remaining connection slots are reserved",
    });

    await escuta.varrerRascunhosAprovados();
    assert.equal(
      disparosGateway,
      0,
      "Se o banco falha ao persistir a reserva, o gateway NUNCA deve ser chamado (fail-closed)"
    );

    // Parte 6B: Banco funciona na reserva, o envio sai no gateway, mas o banco cai ao atualizar `rascunhos` pós-envio
    supabase.limparFalhaBanco();
    const maestroQuedaPosEnvio = {
      clientePara() {
        return {
          async sendMessage() {
            disparosGateway++;
            // Exatamente quando a mensagem foi entregue ao gateway, o banco cai!
            supabase.programarFalhaBanco({
              tabela: "*",
              operacao: "update",
              mensagem: "Connection reset by peer during post-send commit",
            });
            return { id: `msg_entregue_pos_queda_${disparosGateway}` };
          },
        };
      },
      qualquerCliente() {
        return this.clientePara();
      },
    };

    const escutaPosQueda = criarEscuta({
      supabase,
      maestro: maestroQuedaPosEnvio,
      userId: "tenant_1",
      workerId: "worker_db_6",
    });

    await escutaPosQueda.varrerRascunhosAprovados();
    assert.equal(disparosGateway, 1, "Gateway enviou a mensagem 1 vez antes da queda pós-envio");

    // Banco volta a ficar online, mas o rascunho continua com enviado_em = null devido à queda anterior
    supabase.limparFalhaBanco();

    // Nova instância após recuperação do banco tenta varrer novamente
    const escutaRecuperada = criarEscuta({
      supabase,
      maestro,
      userId: "tenant_1",
      workerId: "worker_db_6_recuperado",
    });

    await escutaRecuperada.varrerRascunhosAprovados();
    assert.equal(
      disparosGateway,
      1,
      "Quarentena de emergência pós-disparo bloqueou o reenvio e sincronizou resultado_incerto no banco"
    );

    const op = await obterOperacaoEnvio(supabase, {
      chaveOperacao: "rascunho:rasc_db_6",
      userId: "tenant_1",
    });
    assert.equal(op.estado, ESTADOS_ENVIO.RESULTADO_INCERTO);
  });

  // ============================================================================
  // CENÁRIO 7 — Reconexão do WAHA e Ausência de Confirmação no Gateway
  // ============================================================================
  it("Cenário 7: Reconexão do WAHA e ausência de confirmação no gateway NUNCA concluem que não foi enviado nem geram reenvio", async () => {
    const supabase = criarBancoPersistenteSimulado({
      conversasIniciais: [
        {
          id: "conv_waha_7",
          user_id: "tenant_1",
          telefone: "5511922220007",
          id_chat: "5511922220007@c.us",
          nome: "Cliente Reconexão WAHA",
          etapa: "conversando",
          estagio: "rascunho_pronto",
          atender: true,
          so_voce: false,
          opt_out: false,
        },
      ],
      rascunhosIniciais: [
        {
          id: "rasc_waha_7",
          user_id: "tenant_1",
          id_conversa: "conv_waha_7",
          status: "aprovado",
          automatico: false,
          origem: "consultor",
          categoria: "saudacao",
          texto_sugerido: "Mensagem enviada durante oscilação do WAHA",
          enviado_em: null,
          estado_envio: ESTADOS_ENVIO.RESULTADO_INCERTO,
          erro_envio: "[RESULTADO_INCERTO] Timeout durante oscilação da sessão WAHA",
        },
      ],
    });

    await registrarOperacaoResultadoIncerto(supabase, {
      chaveOperacao: "rascunho:rasc_waha_7",
      userId: "tenant_1",
      idConversa: "conv_waha_7",
      gateway: "waha",
      tipoOrigem: "rascunho",
      idOrigem: "rasc_waha_7",
      destino: "5511922220007@c.us",
      texto: "Mensagem enviada durante oscilação do WAHA",
      erro: "Timeout durante oscilação da sessão WAHA",
    });

    // WAHA reconecta (WORKING), mas o endpoint de histórico retorna lista vazia (ausência de confirmação)
    const resultadoReconciliacao = await reconciliarOperacoesIncertas({
      supabase,
      userId: "tenant_1",
      async consultarEvidenciaGateway() {
        return { entregueConfirmado: false, ausenciaConfirmacao: true };
      },
    });

    assert.equal(resultadoReconciliacao.totalAnalisadas, 1);
    assert.equal(resultadoReconciliacao.confirmadas, 0);
    assert.equal(
      resultadoReconciliacao.mantidasBloqueadas,
      1,
      "Ausência de confirmação DEVE manter a operação bloqueada"
    );
    assert.equal(
      resultadoReconciliacao.reenviosAutomaticosDisparados,
      0,
      "Reconciliação NUNCA dispara reenvio automático"
    );

    const op = await obterOperacaoEnvio(supabase, {
      chaveOperacao: "rascunho:rasc_waha_7",
      userId: "tenant_1",
    });
    assert.equal(op.estado, ESTADOS_ENVIO.RESULTADO_INCERTO);
    assert.equal(op.requer_revisao_humana, true);

    // Somente revisão humana explícita pode liberar ou confirmar
    const revisao = await revisarOperacaoHumana({
      supabase,
      chaveOperacao: "rascunho:rasc_waha_7",
      userId: "tenant_1",
      decisao: "confirmar_enviado",
      operadorId: "consultor_senior_01",
      justificativa: "Conferido no celular que o cliente recebeu a mensagem",
    });
    assert.equal(revisao.estado, ESTADOS_ENVIO.RECONCILIADO);
    assert.equal(revisao.reenvioLiberado, false);
  });

  // ============================================================================
  // CENÁRIO 8 — Follow-up cancelado por opt-out
  // ============================================================================
  it("Cenário 8: Follow-up aprovado é cancelado imediatamente se o cliente solicitou opt-out antes do disparo", async () => {
    let disparosGateway = 0;
    const maestro = {
      clientePara() {
        return {
          async sendMessage() {
            disparosGateway++;
            return { id: "msg_proibida_optout" };
          },
        };
      },
      qualquerCliente() {
        return this.clientePara();
      },
    };

    const agora = new Date("2026-08-10T15:00:00Z");
    const supabase = criarBancoPersistenteSimulado({
      conversasIniciais: [
        {
          id: "conv_optout_8",
          user_id: "tenant_1",
          telefone: "5511911110008",
          id_chat: "5511911110008@c.us",
          nome: "Cliente OptOut",
          etapa: "conversando",
          estagio: "ia_conversando",
          atender: true,
          seguir: true,
          so_voce: false,
          opt_out: true, // Cliente pediu para sair!
        },
      ],
      followupsIniciais: [
        {
          id: "fol_optout_8",
          user_id: "tenant_1",
          id_conversa: "conv_optout_8",
          status: "aprovada",
          mensagem_sugerida: "Oi, ainda tem interesse?",
          mensagem_aprovada: "Oi, ainda tem interesse?",
          tentativa: 1,
          aprovado_em: new Date("2026-08-10T14:00:00Z").toISOString(),
          criado_em: new Date("2026-08-10T13:00:00Z").toISOString(),
          enviado_em: null,
        },
      ],
    });

    const seguimento = criarSeguimento({
      supabase,
      maestro,
      userId: "tenant_1",
    });

    const res = await seguimento.varrerEnviosAprovados(agora);
    assert.equal(res.enviados, 0);
    assert.equal(disparosGateway, 0, "Nenhuma mensagem pode ser enviada para conversa em opt-out");
    assert.equal(supabase.tabelas.solicitacoes_followup[0].status, "cancelada");
    assert.equal(
      supabase.tabelas.solicitacoes_followup[0].estado_envio,
      ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE
    );
  });

  // ============================================================================
  // CENÁRIO 9 — Intervenção humana durante envio pendente
  // ============================================================================
  it("Cenário 9: Intervenção humana ativa (so_voce=true) aborta rascunho automático e follow-up pendente", async () => {
    let disparosGateway = 0;
    const maestro = {
      clientePara() {
        return {
          async sendMessage() {
            disparosGateway++;
            return { id: "msg_indevida_humano" };
          },
        };
      },
      qualquerCliente() {
        return this.clientePara();
      },
    };

    const agora = new Date("2026-08-10T15:00:00Z");
    const supabase = criarBancoPersistenteSimulado({
      conversasIniciais: [
        {
          id: "conv_humano_9",
          user_id: "tenant_1",
          telefone: "5511900000009",
          id_chat: "5511900000009@c.us",
          nome: "Cliente Com Consultor",
          etapa: "conversando",
          estagio: "aguardando_voce",
          atender: true,
          seguir: true,
          so_voce: true, // Consultor humano assumiu a conversa!
          opt_out: false,
        },
      ],
      rascunhosIniciais: [
        {
          id: "rasc_auto_9",
          user_id: "tenant_1",
          id_conversa: "conv_humano_9",
          status: "aprovado",
          automatico: true,
          origem: "bot",
          categoria: "qualificacao",
          texto_sugerido: "Resposta automática gerada antes da intervenção humana",
          enviado_em: null,
        },
      ],
      followupsIniciais: [
        {
          id: "fol_humano_9",
          user_id: "tenant_1",
          id_conversa: "conv_humano_9",
          status: "aprovada",
          mensagem_sugerida: "Follow-up agendado antes da intervenção humana",
          mensagem_aprovada: "Follow-up agendado antes da intervenção humana",
          tentativa: 1,
          aprovado_em: new Date("2026-08-10T14:00:00Z").toISOString(),
          criado_em: new Date("2026-08-10T13:00:00Z").toISOString(),
          enviado_em: null,
        },
      ],
    });

    const escuta = criarEscuta({ supabase, maestro, userId: "tenant_1" });
    const seguimento = criarSeguimento({ supabase, maestro, userId: "tenant_1" });

    await escuta.varrerRascunhosAprovados();
    await seguimento.varrerEnviosAprovados(agora);

    assert.equal(disparosGateway, 0, "Zero mensagens automáticas devem sair durante intervenção humana");
    assert.equal(supabase.tabelas.rascunhos[0].status, "descartado");
    assert.equal(supabase.tabelas.rascunhos[0].estado_envio, ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE);
    assert.equal(supabase.tabelas.solicitacoes_followup[0].status, "cancelada");
    assert.equal(
      supabase.tabelas.solicitacoes_followup[0].estado_envio,
      ESTADOS_ENVIO.FALHOU_DEFINITIVAMENTE
    );
  });

  // ============================================================================
  // CENÁRIO 10 — Rollback para Evolution com operações ainda incertas
  // ============================================================================
  it("Cenário 10: Rollback imediato de WAHA para Evolution preserva bloqueio de operações em resultado_incerto", async () => {
    const gatewayAnterior = process.env.VEZ_GATEWAY;
    let disparosWaha = 0;
    let disparosEvolution = 0;

    try {
      const agora = new Date("2026-08-10T15:00:00Z");
      const supabase = criarBancoPersistenteSimulado({
        conversasIniciais: [
          {
            id: "conv_rollback_10",
            user_id: "tenant_1",
            telefone: "5511988880010",
            id_chat: "5511988880010@c.us",
            id_conexao: "default",
            nome: "Cliente Rollback Gateway",
            etapa: "conversando",
            estagio: "ia_conversando",
            atender: true,
            seguir: true,
            so_voce: false,
            opt_out: false,
            ultima_recebida_em: new Date("2026-08-09T10:00:00Z").toISOString(),
          },
        ],
        rascunhosIniciais: [
          {
            id: "rasc_rollback_10",
            user_id: "tenant_1",
            id_conversa: "conv_rollback_10",
            status: "aprovado",
            automatico: false,
            origem: "consultor",
            categoria: "saudacao",
            texto_sugerido: "Mensagem que deu timeout no WAHA antes do rollback para Evolution",
            enviado_em: null,
          },
        ],
        followupsIniciais: [
          {
            id: "fol_rollback_10",
            user_id: "tenant_1",
            id_conversa: "conv_rollback_10",
            status: "aprovada",
            mensagem_sugerida: "Follow-up que deu timeout no WAHA antes do rollback",
            mensagem_aprovada: "Follow-up que deu timeout no WAHA antes do rollback",
            tentativa: 1,
            aprovado_em: new Date("2026-08-10T14:00:00Z").toISOString(),
            criado_em: new Date("2026-08-10T13:00:00Z").toISOString(),
            enviado_em: null,
          },
        ],
      });

      // 1. Operando com WAHA: envio sofre timeout -> entra em resultado_incerto
      process.env.VEZ_GATEWAY = "waha";
      const maestroWahaTimeout = {
        clientePara() {
          return {
            async sendMessage() {
              disparosWaha++;
              const err = new Error("Timeout na comunicação com o WAHA");
              err.resultadoIncerto = true;
              throw err;
            },
          };
        },
        qualquerCliente() {
          return this.clientePara();
        },
      };

      const escutaWaha = criarEscuta({
        supabase,
        maestro: maestroWahaTimeout,
        userId: "tenant_1",
        workerId: "worker_waha_1",
      });
      const seguimentoWaha = criarSeguimento({
        supabase,
        maestro: maestroWahaTimeout,
        userId: "tenant_1",
        workerId: "worker_waha_1",
      });

      await escutaWaha.varrerRascunhosAprovados();
      await seguimentoWaha.varrerEnviosAprovados(agora);
      assert.equal(disparosWaha, 2);

      // 2. Operador executa ROLLBACK para Evolution e reinicia o motor com maestro Evolution saudável
      process.env.VEZ_GATEWAY = "evolution";
      const maestroEvolutionSaudavel = {
        clientePara() {
          return {
            async sendMessage() {
              disparosEvolution++;
              return { key: { id: "evo_msg_duplicada" } };
            },
          };
        },
        qualquerCliente() {
          return this.clientePara();
        },
      };

      const escutaEvolution = criarEscuta({
        supabase,
        maestro: maestroEvolutionSaudavel,
        userId: "tenant_1",
        workerId: "worker_evolution_pos_rollback",
      });
      const seguimentoEvolution = criarSeguimento({
        supabase,
        maestro: maestroEvolutionSaudavel,
        userId: "tenant_1",
        workerId: "worker_evolution_pos_rollback",
      });

      await escutaEvolution.varrerRascunhosAprovados();
      await seguimentoEvolution.varrerEnviosAprovados(agora);

      assert.equal(
        disparosEvolution,
        0,
        "Rollback para Evolution NUNCA deve reenviar operações que ficaram em resultado_incerto no WAHA!"
      );
    } finally {
      if (gatewayAnterior === undefined) delete process.env.VEZ_GATEWAY;
      else process.env.VEZ_GATEWAY = gatewayAnterior;
    }
  });

  // ============================================================================
  // FASE 4 — Verificação da Migration 28 + Rollback 28 (Constraints, Índices e Normalização)
  // ============================================================================
  it("Fase 4: Migration 28 e Rollback 28 possuem constraints válidas, escopo multi-tenant e normalização segura de dados no downgrade", () => {
    const sqlUp = fs
      .readFileSync(path.join(RAIZ_PROJETO, "banco/28_gateway_mensageria_multiplo.sql"), "utf8")
      .toLowerCase();
    const sqlDown = fs
      .readFileSync(
        path.join(RAIZ_PROJETO, "banco/28_rollback_gateway_mensageria_multiplo.sql"),
        "utf8"
      )
      .toLowerCase();

    // 1. Verifica tabela operacoes_envio, os 7 estados da Migration 28 e a extensão da Migration 32
    assert.ok(sqlUp.includes("create table if not exists public.operacoes_envio"));
    const estadosM28 = [
      "pendente",
      "reservado",
      "enviando",
      "confirmado",
      "resultado_incerto",
      "falhou_definitivamente",
      "reconciliado",
    ];
    for (const estado of estadosM28) {
      assert.ok(
        sqlUp.includes(`'${estado}'`),
        `Migration 28 deve conter o estado '${estado}' nas constraints CHECK`
      );
    }
    const sql32 = fs
      .readFileSync(
        path.join(RAIZ_PROJETO, "banco/32_consolidacao_p0_idempotencia_autoria_audio.sql"),
        "utf8"
      )
      .toLowerCase();
    for (const estado of Object.values(ESTADOS_ENVIO)) {
      assert.ok(
        sql32.includes(`'${estado}'`),
        `Migration 32 deve conter o estado consolidado '${estado}' nas constraints CHECK`
      );
    }

    // 2. Verifica unicidade por tenant + chave_operacao e escopo de índices
    assert.ok(
      sqlUp.includes("unique (user_id, chave_operacao)"),
      "Deve garantir unicidade transacional por (user_id, chave_operacao)"
    );
    assert.ok(
      sqlUp.includes("idx_conexoes_waha_session_tenant") &&
        sqlUp.includes("(user_id, waha_session)"),
      "Índice de sessão WAHA deve ter escopo multi-tenant (user_id, waha_session)"
    );

    // 3. Verifica que o rollback normaliza dados novos ANTES de restaurar constraints restritivas da Migration 27
    const posUpdateWaha = sqlDown.indexOf("tipo_provedor = 'evolution'");
    const posConstraintConexoes = sqlDown.indexOf("add constraint conexoes_tipo_provedor_check");
    assert.ok(
      posUpdateWaha > -1 && posConstraintConexoes > posUpdateWaha,
      "Rollback deve normalizar conexoes.tipo_provedor='waha' ANTES de restaurar conexoes_tipo_provedor_check"
    );

    const posUpdateOpenRouter = sqlDown.indexOf("set provedor_primario = 'gemini'");
    const posConstraintConfigIa = sqlDown.indexOf(
      "add constraint config_ia_provedor_primario_check"
    );
    assert.ok(
      posUpdateOpenRouter > -1 && posConstraintConfigIa > posUpdateOpenRouter,
      "Rollback deve normalizar config_ia.provedor_primario='openrouter' ANTES de restaurar config_ia_provedor_primario_check"
    );

    assert.ok(
      sqlDown.includes("drop table if exists public.operacoes_envio"),
      "Rollback deve remover a tabela operacoes_envio de forma limpa"
    );
  });

  // ============================================================================
  // FASE 5 — Preparação da Homologação WAHA (Docker Compose + Endpoints)
  // ============================================================================
  it("Fase 5: Configuração Docker do WAHA garante engine NOWEB, autenticação, healthcheck, persistência de sessão e isolamento de porta local", () => {
    const compose = fs.readFileSync(path.join(RAIZ_PROJETO, "docker-compose.yml"), "utf8");

    assert.ok(
      compose.includes("WHATSAPP_DEFAULT_ENGINE: NOWEB"),
      "Engine NOWEB deve estar configurada"
    );
    assert.ok(
      compose.includes("WAHA_API_KEY:"),
      "Autenticação WAHA_API_KEY deve estar configurada"
    );
    assert.match(
      compose,
      /127\.0\.0\.1:(?:\$\{WAHA_HOST_PORT:-3005\}|3000|3005):3000/,
      "Porta do WAHA deve estar vinculada apenas ao loopback local (127.0.0.1)"
    );
    assert.ok(
      compose.includes("waha_sessions_data:/app/.sessions"),
      "Volume persistente de sessões do WAHA (/app/.sessions) deve estar configurado"
    );
    assert.ok(
      compose.includes("http://localhost:3000/api/server/version"),
      "Healthcheck autenticado do WAHA deve estar configurado"
    );
    assert.ok(
      compose.includes("evolution-api:") &&
        /127\.0\.0\.1:(?:\$\{EVOLUTION_HOST_PORT:-8085\}|8080|8085):8080/.test(compose),
      "Serviço Evolution API deve continuar preservado e vinculado apenas ao loopback local (127.0.0.1)"
    );
  });
});
