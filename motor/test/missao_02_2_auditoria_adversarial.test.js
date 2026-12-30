import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { criarServidorWebhook } from "../src/evolution/webhook.js";
import { resetarMarcoParaTestes } from "../src/marco_ativacao.js";
import { criarFluxo } from "../src/fluxo.js";
import { criarEscuta, idsMensagensEnviadasPorVez } from "../src/escuta.js";
import { criarSeguimento } from "../src/seguimento.js";
import { criarMaestroWaha } from "../src/provedores/waha_maestro.js";
import { WahaProvedor } from "../src/provedores/waha_provedor.js";
import {
  obterTipoProvedorConfigurado,
  obterProvedorAtivo,
  criarProvedorPorTipo,
  resetarGestorProvedor,
} from "../src/provedores/gestor_provedor.js";
import { criarGestorIA } from "../src/ia/gestor.js";
import { OpenRouterAdaptador } from "../src/ia/adaptadores/openrouter.js";
import { OllamaAdaptador } from "../src/ia/adaptadores/ollama.js";
import { pensar, escrever, gestorMultiprovedor } from "../src/ia.js";
import { tentar } from "../src/resiliencia.js";
import { interpretarMensagemCurtaContextual } from "../src/referencias.js";
import { randomUUID } from "node:crypto";
import { prepararEnvioPreSocket, comDatabaseUrl } from "./_helpers/pg_pre_socket.js";

/*
  ============================================================================
  SUÍTE ADVERSARIAL — MISSÃO 02.2
  Validação de concorrência, persistência idempotente, quarentena de timeout
  (resultadoIncerto), cascata de IA, LGPD, isolamento de gateways e SQL.
  ============================================================================
*/

function criarBancoEmMemoria({
  conexoesIniciais = [],
  conversasIniciais = [],
  mensagensIniciais = [],
  rascunhosIniciais = [],
  followupsIniciais = [],
  memoriaInicial = [],
  marcoAtivacaoMs = null,
} = {}) {
  const tabelas = {
    conexoes: [...conexoesIniciais],
    conversas: [...conversasIniciais],
    mensagens: [...mensagensIniciais],
    rascunhos: [...rascunhosIniciais],
    pendencias: [],
    solicitacoes_followup: [...followupsIniciais],
    memoria: [...memoriaInicial],
    consumo_ia: [],
    configuracoes: marcoAtivacaoMs
      ? [{ chave: "marco_ativacao_timestamp", valor: String(marcoAtivacaoMs) }]
      : [],
    respostas_boas: [],
    lista_clientes: [],
  };

  // Colunas reais permitidas na tabela conversas (garante que colunas inexistentes como motivo_so_voce falhem como no PostgREST)
  const COLUNAS_VALIDAS_CONVERSAS = new Set([
    "id",
    "user_id",
    "id_conexao",
    "id_chat",
    "telefone",
    "nome",
    "etapa",
    "estagio",
    "atender",
    "seguir",
    "so_voce",
    "opt_out",
    "motivo_perda",
    "ultima_mensagem",
    "ultima_direcao",
    "ultima_recebida_em",
    "ultimo_followup_em",
    "followups_enviados",
    "escalonamentos",
    "qualificacao",
    "vezes_que_voltou",
    "criado_em",
    "atualizado_em",
    "temperatura_lead",
  ]);

  let seq = 100;

  function criarQuery(nomeTabela) {
    let filtros = [];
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
        filtros.push((row) => (valor === null ? row[campo] === null || row[campo] === undefined : row[campo] === valor));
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
      or(expressao) {
        const partes = String(expressao).split(",");
        filtros.push((row) =>
          partes.some((p) => {
            const [campo, op, ...resto] = p.split(".");
            const val = resto.join(".");
            if (op === "eq") return String(row[campo] ?? "") === val;
            return false;
          })
        );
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
      const lista = tabelas[nomeTabela] || (tabelas[nomeTabela] = []);

      if (operacao === "insert") {
        const inseridos = [];
        for (const item of payloadInsert) {
          // Simula constraint UNIQUE (id_conversa, id_whatsapp) em mensagens -> código 23505
          if (nomeTabela === "mensagens" && item.id_whatsapp) {
            const duplicada = lista.find(
              (m) => m.id_conversa === item.id_conversa && m.id_whatsapp === item.id_whatsapp
            );
            if (duplicada) {
              return {
                data: null,
                error: {
                  code: "23505",
                  message: 'duplicate key value violates unique constraint "mensagens_id_conversa_id_whatsapp_key"',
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

      if (operacao === "upsert") {
        const inseridos = [];
        for (const item of payloadInsert) {
          const idx = lista.findIndex((r) => r.id_conversa && r.id_conversa === item.id_conversa);
          if (idx >= 0) {
            lista[idx] = { ...lista[idx], ...item };
            inseridos.push(lista[idx]);
          } else {
            const novo = { id: `${nomeTabela}_${++seq}`, ...item };
            lista.push(novo);
            inseridos.push(novo);
          }
        }
        return { data: inseridos, error: null };
      }

      const correspondentes = lista.filter((r) => filtros.every((f) => f(r)));

      if (operacao === "update") {
        if (nomeTabela === "conversas" && payloadUpdate) {
          for (const col of Object.keys(payloadUpdate)) {
            if (!COLUNAS_VALIDAS_CONVERSAS.has(col)) {
              return {
                data: null,
                error: {
                  code: "PGRST204",
                  message: `Could not find the '${col}' column of 'conversas' in the schema cache`,
                },
              };
            }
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
    from(nomeTabela) {
      return criarQuery(nomeTabela);
    },
    channel() {
      return {
        on() {
          return this;
        },
        subscribe() {
          return this;
        },
      };
    },
    removeChannel() {},
  };
}

describe("Missão 02.2 — Testes Adversariais de Estabilização e Homologação", () => {
  const envOriginal = { ...process.env };

  afterEach(() => {
    process.env = { ...envOriginal };
    resetarGestorProvedor();
    idsMensagensEnviadasPorVez.clear();
  });

  it("Cenário 1: Dois webhooks idênticos chegando simultaneamente (Promise.all) — processa apenas uma vez sem duplicar conversa ou rascunho", async () => {
    const db = criarBancoEmMemoria({
      conexoesIniciais: [
        { id: "con_waha_1", apelido: "WAHA Homolog", waha_session: "default", gateway_tipo: "waha", ativa: true },
      ],
    });

    let chamadasProcessarRecebida = 0;
    let chamadasRegistrar = 0;

    const fluxoMockRealista = {
      async registrar(dados) {
        chamadasRegistrar++;
        // Simula latência de banco para forçar condição de corrida se não houver bloqueio atômico
        await new Promise((r) => setTimeout(r, 40));
        const resMsg = await db.from("mensagens").insert({
          id_conversa: "conv_1",
          id_whatsapp: dados.idMensagem,
          texto: dados.texto,
          direcao: dados.direcao,
        });
        if (resMsg.error?.code === "23505") {
          return { id: "conv_1", telefone: dados.telefone, jaVista: true };
        }
        return { id: "conv_1", telefone: dados.telefone, nome: dados.nome, etapa: "novo", jaVista: false };
      },
      async processarRecebida() {
        chamadasProcessarRecebida++;
      },
    };

    const servidorWebhook = criarServidorWebhook({
      fluxo: fluxoMockRealista,
      supabase: db,
      porta: 0,
    });

    const payloadSimultaneo = {
      event: "message",
      session: "default",
      payload: {
        id: { id: "MSG_RACE_001", _serialized: "false_5511999991111@c.us_MSG_RACE_001" },
        from: "5511999991111@c.us",
        fromMe: false,
        body: "Olá, quero simular meu empréstimo",
        timestamp: Math.floor(Date.now() / 1000),
      },
    };

    // Dispara dois eventos idênticos no mesmo tick
    await Promise.all([
      servidorWebhook.processarEvento(payloadSimultaneo),
      servidorWebhook.processarEvento(payloadSimultaneo),
    ]);

    assert.equal(chamadasRegistrar, 1, "Deve chamar fluxo.registrar apenas 1 vez para webhooks simultâneos idênticos");
    assert.equal(chamadasProcessarRecebida, 1, "Deve processar a mensagem recebida apenas 1 vez");
    assert.equal(db.tabelas.mensagens.length, 1, "Deve persistir apenas 1 mensagem no banco");
    assert.equal(
      db.tabelas.mensagens[0].id_whatsapp,
      "false_5511999991111@c.us_MSG_RACE_001",
      "Deve extrair o ID serializado quando payload.id é objeto"
    );
  });

  it("Cenário 2: Reinício entre recepção e persistência — deduplicação persistente (23505) bloqueia reprocessamento após perda de memória RAM", async () => {
    const db = criarBancoEmMemoria({
      conexoesIniciais: [
        { id: "con_waha_1", apelido: "WAHA Homolog", waha_session: "default", gateway_tipo: "waha", ativa: true },
      ],
      conversasIniciais: [
        {
          id: "conv_persist_1",
          user_id: "user_1",
          id_conexao: "con_waha_1",
          id_chat: "5511988887777@c.us",
          telefone: "5511988887777",
          nome: "Cliente Reinicio",
          etapa: "conversando",
          estagio: "respondido",
          atender: true,
          seguir: true,
          so_voce: false,
        },
      ],
      mensagensIniciais: [
        {
          id: "msg_1",
          id_conversa: "conv_persist_1",
          id_whatsapp: "WAHA_PERSIST_999",
          direcao: "recebida",
          texto: "Mensagem antes do restart",
        },
      ],
    });

    const fluxoReal = criarFluxo(db, "user_1");
    let processouNovamente = false;
    const processarOriginal = fluxoReal.processarRecebida;
    fluxoReal.processarRecebida = async (...args) => {
      processouNovamente = true;
      return processarOriginal(...args);
    };

    // Nova instância do servidor de webhook (memória RAM jaVi vazia, simulando reinício do processo Node)
    const webhookPosReinicio = criarServidorWebhook({
      fluxo: fluxoReal,
      supabase: db,
      porta: 0,
    });

    await webhookPosReinicio.processarEvento({
      event: "message",
      session: "default",
      payload: {
        id: "WAHA_PERSIST_999",
        from: "5511988887777@c.us",
        fromMe: false,
        body: "Mensagem antes do restart",
        timestamp: Math.floor(Date.now() / 1000),
      },
    });

    assert.equal(processouNovamente, false, "Não deve reprocessar mensagem cujo id_whatsapp já consta no banco (23505 -> jaVista)");
    assert.equal(db.tabelas.mensagens.length, 1, "Não deve duplicar linha em mensagens");
  });

  it("Cenário 3: Timeout após envio possivelmente concluído (resultadoIncerto) — bloqueia retry em resiliencia, quarentena em escuta/seguimento e maestro", async () => {
    let chamadasSendText = 0;

    // Servidor WAHA real que demora mais que o timeout para responder no /api/sendText
    const servidorWahaLento = http.createServer((req, res) => {
      if (req.url === "/api/sessions/") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify([{ name: "default", status: "WORKING" }]));
        return;
      }
      if (req.url === "/api/sessions/default") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ name: "default", status: "WORKING" }));
        return;
      }
      if (req.url === "/api/sendText") {
        chamadasSendText++;
        // Não responde a tempo -> estoura timeout no cliente
        setTimeout(() => {
          try {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ id: "MSG_LATE_OK" }));
          } catch {}
        }, 400);
      }
    });

    await new Promise((r) => servidorWahaLento.listen(0, "127.0.0.1", r));
    const porta = servidorWahaLento.address().port;
    const urlWaha = `http://127.0.0.1:${porta}`;

    const uid = randomUUID();
    const convId = randomUUID();
    const rascId = randomUUID();
    const workerId = `worker-m022#${randomUUID()}`;
    const textoTimeout = "Maria, sua análise está pronta.";

    const fixture = await prepararEnvioPreSocket({
      destino: "5511977776666@c.us",
      texto: textoTimeout,
      tipoOrigem: "rascunho",
      gateway: "waha",
      userId: uid,
      idConversa: convId,
      idOrigem: rascId,
      workerId,
    });

    try {
      const db = criarBancoEmMemoria({
        conversasIniciais: [
          {
            id: convId,
            user_id: uid,
            id_conexao: "default",
            telefone: "5511977776666",
            nome: "Maria Timeout",
            id_chat: "5511977776666@c.us",
            opt_out: false,
            atender: true,
            seguir: true,
            etapa: "conversando",
            estagio: "rascunho_pronto",
          },
        ],
        rascunhosIniciais: [
          {
            id: rascId,
            user_id: uid,
            id_conversa: convId,
            texto_sugerido: textoTimeout,
            categoria: "status",
            status: "aprovado",
            automatico: false,
            origem: "bot",
            enviado_em: null,
            criado_em: new Date().toISOString(),
          },
        ],
      });

      const maestro = criarMaestroWaha({
        supabase: db,
        userId: uid,
        serverUrl: urlWaha,
        apiKey: "secret",
        session: "default",
      });
      await maestro.ligar();

      // Reduz timeout do provedor padrão para 80ms e sincroniza fencing token real gerado na reserva com o PG de teste
      const enviarOriginal = maestro.provedorPadrao.enviarTexto.bind(maestro.provedorPadrao);
      maestro.provedorPadrao.enviarTexto = async (dest, txt, opts = {}) => {
        if (opts?.operacaoEnvio?.workerId) {
          await fixture.sincronizarWorker(opts.operacaoEnvio.workerId);
        }
        return enviarOriginal(dest, txt, { ...opts, timeoutMs: 80 });
      };

      const escuta = criarEscuta({
        supabase: db,
        fluxo: {},
        maestro,
        userId: uid,
        workerId,
      });

      // 1ª varredura: tenta enviar, dá timeout (80ms)
      await comDatabaseUrl(fixture.databaseUrl, () => escuta.varrerRascunhosAprovados());

      // Verifica que `tentar()` NÃO fez a 2ª tentativa cega após resultadoIncerto!
      assert.equal(chamadasSendText, 1, "resiliencia.tentar NÃO deve repetir envio quando erro possui resultadoIncerto=true");

      // Verifica que o rascunho entrou em quarentena e NÃO foi marcado como enviado confirmado, mas gerou registro 'incerto'
      assert.deepEqual(escuta.rascunhosEmQuarentena(), [rascId]);
      assert.equal(db.tabelas.rascunhos[0].enviado_em, null, "Rascunho incerto não deve fingir enviado_em confirmado");
      assert.equal(db.tabelas.mensagens.length, 1);
      assert.equal(db.tabelas.mensagens[0].status_entrega, "incerto");

      // 2ª varredura: simula o loop de 2s da escuta — NÃO deve reenviar!
      await comDatabaseUrl(fixture.databaseUrl, () => escuta.varrerRascunhosAprovados());
      assert.equal(chamadasSendText, 1, "Segunda varredura da escuta não deve reenviar rascunho em quarentena");

      // E se alguém chamar maestro.clientePara().sendMessage diretamente com o mesmo destino e texto?
      const clienteWaha = maestro.clientePara("default");
      await assert.rejects(
        () => clienteWaha.sendMessage("5511977776666@c.us", textoTimeout),
        (err) => err.resultadoIncerto === true && err.bloqueadoPorIncerteza === true,
        "Maestro WAHA deve bloquear reenvio direto de mensagem em quarentena até reconciliação"
      );
      assert.equal(chamadasSendText, 1, "Maestro bloqueou antes de chamar HTTP novamente");

      await maestro.desligarTudo();
    } finally {
      await fixture.limpar();
      servidorWahaLento.close();
    }
  });

  it("Cenário 4: Indisponibilidade total do WAHA — maestro e provedor degradam com segurança sem derrubar o motor", async () => {
    const db = criarBancoEmMemoria({
      conexoesIniciais: [
        { id: "con_waha_down", apelido: "WAHA Offline", waha_session: "default", gateway_tipo: "waha", ativa: true },
      ],
    });

    const maestro = criarMaestroWaha({
      supabase: db,
      userId: "user_1",
      serverUrl: "http://127.0.0.1:59998", // Porta sem servidor ouvindo
      apiKey: "secret",
      session: "default",
    });

    await maestro.ligar();
    assert.equal(maestro.quantosLigados(), 0, "Nenhuma instância deve constar como conectada se o WAHA está fora do ar");
    assert.equal(maestro.qualquerCliente(), null, "qualquerCliente deve retornar null quando WAHA está offline");
    await maestro.desligarTudo();
  });

  it("Cenário 5: Queda do OpenRouter (429 / 402 / 503 / timeout) — aciona fallback automático para Ollama local e registra telemetria de ambos", async () => {
    process.env.VEZ_OLLAMA_CAMINHO_CRITICO = "1";
    const db = criarBancoEmMemoria();
    const gestor = criarGestorIA({
      supabase: db,
      userId: "user_1",
      provedorPrimarioNome: "openrouter",
      provedorSecundarioNome: "ollama",
    });

    let chamadasOpenRouter = 0;
    let chamadasOllama = 0;

    gestor.definirProvedor("openrouter", {
      nome: "openrouter",
      modeloPadrao: "anthropic/claude-3.5-haiku",
      estaConfigurado: () => true,
      async gerarJson() {
        chamadasOpenRouter++;
        return {
          ok: false,
          provedor: "openrouter",
          modelo: "anthropic/claude-3.5-haiku",
          codigoStatus: 402, // Créditos esgotados no OpenRouter
          ehLimiteDeQuota: false,
          erro: "Insufficient credits on OpenRouter account",
          latenciaMs: 45,
        };
      },
    });

    gestor.definirProvedor("ollama", {
      nome: "ollama",
      modeloPadrao: "qwen2.5:14b",
      estaConfigurado: () => true,
      async gerarJson() {
        chamadasOllama++;
        return {
          ok: true,
          provedor: "ollama",
          modelo: "qwen2.5:14b",
          dadosJson: { categoria: "saudacao", precisaDoRyan: false },
          texto: '{"categoria":"saudacao","precisaDoRyan":false}',
          tokensEntrada: 50,
          tokensSaida: 15,
          tokensTotal: 65,
          custoEstimado: 0,
          latenciaMs: 120,
        };
      },
    });

    const resultado = await gestor.pensar({
      prompt: "Bom dia!",
      sistema: "Classifique a mensagem.",
      idConversa: "conv_ia_1",
    });

    assert.deepEqual(resultado, { categoria: "saudacao", precisaDoRyan: false });
    assert.equal(chamadasOpenRouter, 1);
    assert.equal(chamadasOllama, 1);
    assert.equal(db.tabelas.consumo_ia.length, 2, "Deve gravar telemetria da falha do primário E do sucesso do fallback");
    assert.equal(db.tabelas.consumo_ia[0].provedor, "openrouter");
    assert.equal(db.tabelas.consumo_ia[0].sucesso, false);
    assert.equal(db.tabelas.consumo_ia[0].foi_fallback, false);
    assert.equal(db.tabelas.consumo_ia[1].provedor, "ollama");
    assert.equal(db.tabelas.consumo_ia[1].sucesso, true);
    assert.equal(db.tabelas.consumo_ia[1].foi_fallback, true);
  });

  it("Cenário 6: Falha simultânea de OpenRouter e Ollama — retorna null sem cascata redundante (apenas 1 chamada a cada) e preserva regra de ouro", async () => {
    process.env.VEZ_OLLAMA_CAMINHO_CRITICO = "1";
    const openrouterOriginal = gestorMultiprovedor.obterProvedor("openrouter");
    const ollamaOriginal = gestorMultiprovedor.obterProvedor("ollama");

    let chamadasOpenRouter = 0;
    let chamadasOllama = 0;

    try {
      gestorMultiprovedor.definirProvedor("openrouter", {
        nome: "openrouter",
        modeloPadrao: "anthropic/claude-3.5-haiku",
        estaConfigurado: () => true,
        async gerarJson() {
          chamadasOpenRouter++;
          return {
            ok: false,
            provedor: "openrouter",
            modelo: "anthropic/claude-3.5-haiku",
            codigoStatus: 503,
            erro: "OpenRouter Service Unavailable",
          };
        },
        async gerarTexto() {
          chamadasOpenRouter++;
          return {
            ok: false,
            provedor: "openrouter",
            modelo: "anthropic/claude-3.5-haiku",
            codigoStatus: 503,
            erro: "OpenRouter Service Unavailable",
          };
        },
      });

      gestorMultiprovedor.definirProvedor("ollama", {
        nome: "ollama",
        modeloPadrao: "qwen2.5:14b",
        estaConfigurado: () => true,
        async gerarJson() {
          chamadasOllama++;
          return {
            ok: false,
            provedor: "ollama",
            modelo: "qwen2.5:14b",
            codigoStatus: 500,
            erro: "Ollama connection refused",
          };
        },
        async gerarTexto() {
          chamadasOllama++;
          return {
            ok: false,
            provedor: "ollama",
            modelo: "qwen2.5:14b",
            codigoStatus: 500,
            erro: "Ollama connection refused",
          };
        },
      });

      const resPensar = await pensar({ prompt: "Quanto libera?", sistema: "Classifique" });
      assert.equal(resPensar, null, "pensar() deve retornar null quando ambos falham");
      assert.equal(chamadasOpenRouter, 1, "OpenRouter deve ser chamado exatamente 1 vez em pensar()");
      assert.equal(chamadasOllama, 1, "Ollama deve ser chamado exatamente 1 vez em pensar() (sem cascata duplicada)");

      chamadasOpenRouter = 0;
      chamadasOllama = 0;

      const resEscrever = await escrever({ prompt: "Redija resposta", sistema: "Sistema" });
      assert.equal(resEscrever, null, "escrever() deve retornar null quando ambos falham");
      assert.equal(chamadasOpenRouter, 1, "OpenRouter deve ser chamado exatamente 1 vez em escrever()");
      assert.equal(chamadasOllama, 1, "Ollama deve ser chamado exatamente 1 vez em escrever()");
    } finally {
      gestorMultiprovedor.definirProvedor("openrouter", openrouterOriginal);
      gestorMultiprovedor.definirProvedor("ollama", ollamaOriginal);
    }
  });

  it("Cenário 7: Opt-out durante follow-up pendente/aprovado e rascunho aprovado — cancela follow-up e descarta rascunho sem enviar nada ao cliente", async () => {
    let mensagensEnviadas = 0;
    const maestroMock = {
      clientePara() {
        return {
          async sendMessage() {
            mensagensEnviadas++;
            return { keyId: "MSG_SHOULD_NOT_SEND" };
          },
        };
      },
      qualquerCliente() {
        return this.clientePara();
      },
    };

    const db = criarBancoEmMemoria({
      conversasIniciais: [
        {
          id: "conv_optout_1",
          user_id: "user_1",
          telefone: "5511966665555",
          nome: "Cliente OptOut",
          id_chat: "5511966665555@c.us",
          opt_out: true, // Opt-out ativo
          atender: true, // Mesmo que atender ainda estivesse true por inconsistência externa
          seguir: true,
          etapa: "conversando",
          estagio: "aguardando_cliente",
        },
      ],
      followupsIniciais: [
        {
          id: "fup_optout_1",
          user_id: "user_1",
          id_conversa: "conv_optout_1",
          mensagem_sugerida: "Oi, ainda tem interesse?",
          mensagem_aprovada: "Oi, ainda tem interesse?",
          tentativa: 1,
          status: "aprovada",
          aprovado_em: new Date().toISOString(),
          criado_em: new Date(Date.now() - 60_000).toISOString(),
          enviado_em: null,
        },
      ],
      rascunhosIniciais: [
        {
          id: "rasc_optout_1",
          user_id: "user_1",
          id_conversa: "conv_optout_1",
          texto_sugerido: "Me manda seu contracheque",
          categoria: "documentos",
          status: "aprovado",
          automatico: false,
          enviado_em: null,
          criado_em: new Date().toISOString(),
        },
      ],
    });

    const seguimento = criarSeguimento({
      supabase: db,
      maestro: maestroMock,
      userId: "user_1",
    });

    // Meio-dia em horário comercial de Brasília (15:00 UTC)
    const horarioComercial = new Date("2026-11-09T15:00:00.000Z");
    await seguimento.varrerEnviosAprovados(horarioComercial);

    assert.equal(mensagensEnviadas, 0, "Follow-up nunca deve ser enviado para conversa com opt_out=true");
    assert.equal(db.tabelas.solicitacoes_followup[0].status, "cancelada");

    const escuta = criarEscuta({
      supabase: db,
      fluxo: {},
      maestro: maestroMock,
      userId: "user_1",
    });

    await escuta.varrerRascunhosAprovados();
    assert.equal(mensagensEnviadas, 0, "Rascunho comercial nunca deve ser enviado para conversa com opt_out=true");
    assert.equal(db.tabelas.rascunhos[0].status, "descartado");
  });

  it("Cenário 8: Recuperação de conexão após desconexão e handoff humano WAHA sem coluna inexistente motivo_so_voce", async () => {
    let statusSessaoWaha = "WORKING";
    const servidorWaha = http.createServer((req, res) => {
      if (req.url === "/api/sessions/") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify([{ name: "default", status: statusSessaoWaha }]));
        return;
      }
      if (req.url === "/api/sessions/default") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ name: "default", status: statusSessaoWaha }));
        return;
      }
    });

    await new Promise((r) => servidorWaha.listen(0, "127.0.0.1", r));
    const urlWaha = `http://127.0.0.1:${servidorWaha.address().port}`;

    try {
      const db = criarBancoEmMemoria({
        conexoesIniciais: [
          { id: "con_waha_rec", apelido: "WAHA Rec", waha_session: "default", gateway_tipo: "waha", ativa: true },
        ],
        conversasIniciais: [
          {
            id: "conv_handoff_waha",
            user_id: "user_1",
            id_conexao: "con_waha_rec",
            id_chat: "5511944443333@c.us",
            telefone: "5511944443333",
            nome: "Pedro Handoff",
            etapa: "conversando",
            estagio: "respondido",
            so_voce: false,
            atender: true,
          },
        ],
      });

      const maestro = criarMaestroWaha({
        supabase: db,
        userId: "user_1",
        serverUrl: urlWaha,
        apiKey: "secret",
        session: "default",
      });

      await maestro.ligar();
      assert.equal(maestro.quantosLigados(), 1, "Deve iniciar conectado quando WORKING");

      // Simula desconexão via webhook session.status
      statusSessaoWaha = "STOPPED";
      maestro.notificarMudancaDeInstancia("default", "desligado");
      assert.equal(maestro.quantosLigados(), 0, "Deve remover instância conectada ao cair");

      // Simula reconexão
      statusSessaoWaha = "WORKING";
      await maestro.notificarMudancaDeInstancia("default", "conectado");
      await new Promise((r) => setTimeout(r, 150));
      assert.equal(maestro.quantosLigados(), 1, "Deve recuperar instância após reconexão");

      // Testa intervenção manual do consultor (fromMe: true) no webhook WAHA -> deve atualizar so_voce=true sem coluna inválida motivo_so_voce
      const fluxoReal = criarFluxo(db, "user_1");
      const servidorWebhook = criarServidorWebhook({
        fluxo: fluxoReal,
        supabase: db,
        porta: 0,
      });

      await servidorWebhook.processarEvento({
        event: "message.any",
        session: "default",
        payload: {
          id: "WAHA_MANUAL_CONSULTOR_1",
          from: "5511999990000@c.us",
          to: "5511944443333@c.us",
          chatId: "5511944443333@c.us",
          fromMe: true,
          body: "Pedro, aqui é o Ryan, vou te ligar agora para explicar.",
          timestamp: Math.floor(Date.now() / 1000),
        },
      });

      assert.equal(
        db.tabelas.conversas[0].so_voce,
        true,
        "Intervenção manual do consultor no WAHA deve gravar so_voce=true no banco sem erro de coluna inexistente"
      );
      assert.equal(db.tabelas.conversas[0].estagio, "aguardando_voce");

      await maestro.desligarTudo();
    } finally {
      servidorWaha.close();
    }
  });

  it("Cenário 9: Reprocessamento de mensagens antigas — mensagens anteriores ao marco de ativacao são gravadas mas nunca disparam resposta retroativa", async () => {
    const marcoAtivacao = Date.now();
    resetarMarcoParaTestes({ agenteAtivo: true, ativadoEm: marcoAtivacao });
    const timestampAntigoSegundos = Math.floor((marcoAtivacao - 2 * 60 * 60 * 1000) / 1000); // 2h antes da ativação

    const db = criarBancoEmMemoria({
      marcoAtivacaoMs: marcoAtivacao,
      conexoesIniciais: [
        { id: "con_waha_old", apelido: "WAHA Old", waha_session: "default", gateway_tipo: "waha", ativa: true },
      ],
    });

    const fluxoReal = criarFluxo(db, "user_1");
    const servidorWebhook = criarServidorWebhook({
      fluxo: fluxoReal,
      supabase: db,
      porta: 0,
    });

    await servidorWebhook.processarEvento({
      event: "message",
      session: "default",
      payload: {
        id: "WAHA_OLD_MSG_001",
        from: "5511922221111@c.us",
        fromMe: false,
        body: "Oi, quanto libera pra mim?",
        timestamp: timestampAntigoSegundos,
      },
    });

    assert.equal(db.tabelas.mensagens.length, 1, "Mensagem antiga deve ser registrada no histórico");
    assert.equal(db.tabelas.rascunhos.length, 0, "Mensagem anterior ao marco de ativação NUNCA deve gerar rascunho retroativo");
    assert.equal(db.tabelas.pendencias.length, 0, "Mensagem anterior ao marco de ativação NUNCA deve abrir pendência retroativa");
  });

  it("Cenário 10: Troca de gateway com mensagens pendentes, isolamento de conexões Evolution vs WAHA, 'Sim' pós-proposta e LGPD no OpenRouter", async () => {
    // 10a. Isolamento de conexões: WAHA Maestro NÃO deve absorver conexões com gateway_tipo='evolution'
    process.env.VEZ_GATEWAY = "waha";
    const db = criarBancoEmMemoria({
      conexoesIniciais: [
        {
          id: "con_evo_only",
          apelido: "Evolution Prod",
          evolution_instancia: "capitalcred_prod",
          gateway_tipo: "evolution",
          tipo_provedor: "evolution",
          ativa: true,
        },
      ],
    });

    const maestroWaha = criarMaestroWaha({
      supabase: db,
      userId: "user_1",
      serverUrl: "http://127.0.0.1:59997",
      apiKey: "secret",
      session: "default",
    });
    await maestroWaha.ligar();
    assert.equal(
      maestroWaha.clientePara("con_evo_only"),
      null,
      "Maestro WAHA nunca deve sequestrar conexão marcada como evolution"
    );
    await maestroWaha.desligarTudo();

    // 10b. Validação estrita de criarProvedorPorTipo
    assert.throws(
      () => criarProvedorPorTipo("gateway_inexistente"),
      /Tipo de provedor inválido/,
      "criarProvedorPorTipo deve rejeitar tipos desconhecidos"
    );

    // 10c. Conflito de 'Sim' sem pergunta clara (V2) vs 'Sim' pós-pergunta explícita vs pós-proposta
    const contextoSemPergunta = interpretarMensagemCurtaContextual(
      "Sim",
      { simulacao: null },
      { etapa: "primeiro_atendimento" }
    );
    assert.equal(
      contextoSemPergunta?.tipo,
      "confirmacao_sem_pergunta_clara",
      "Sem pergunta clara anterior, 'Sim' isolado NÃO deve autorizar ação implícita (V2)"
    );

    const contextoComPergunta = interpretarMensagemCurtaContextual(
      "Sim",
      { simulacao: null, ultima_pergunta_agente: "Posso te explicar como funciona?" },
      { etapa: "primeiro_atendimento" }
    );
    assert.equal(
      contextoComPergunta?.tipo,
      "explicacao_permitida",
      "Após pergunta explícita de explicação, 'Sim' é explicacao_permitida"
    );

    const contextoComProposta = interpretarMensagemCurtaContextual(
      "Sim",
      { simulacao: { valor: "R$ 3.800,00", de: "consultor" } },
      { etapa: "conversando" }
    );
    assert.equal(
      contextoComProposta,
      null,
      "Quando já existe simulação na memória, 'Sim' NÃO deve ser desviado para aceite_contextual inicial"
    );

    // 10d. Minimização de PII (CPF) no OpenRouter + cabeçalho data_collection: deny
    let corpoEnviadoOpenRouter = null;
    const servidorOpenRouterMock = http.createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        corpoEnviadoOpenRouter = JSON.parse(body);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            model: "anthropic/claude-3.5-haiku",
            choices: [{ message: { content: '{"categoria":"documento"}' } }],
            usage: { prompt_tokens: 20, completion_tokens: 5 },
          })
        );
      });
    });

    await new Promise((r) => servidorOpenRouterMock.listen(0, "127.0.0.1", r));
    const urlOr = `http://127.0.0.1:${servidorOpenRouterMock.address().port}`;

    try {
      const adaptadorOr = new OpenRouterAdaptador({
        apiKey: "sk-or-v1-chave-real-de-teste-123456",
        baseUrl: urlOr,
      });

      await adaptadorOr.gerarJson({
        prompt: "O cliente informou CPF 123.456.789-00 e cpf: 12345678900 na conversa.",
        sistema: "Sistema seguro.",
      });

      assert.ok(corpoEnviadoOpenRouter, "Deve ter enviado requisição ao servidor OpenRouter");
      assert.equal(corpoEnviadoOpenRouter.provider?.data_collection, "deny");
      const msgUser = corpoEnviadoOpenRouter.messages.find((m) => m.role === "user")?.content || "";
      assert.ok(!msgUser.includes("123.456.789-00"), "CPF formatado deve ser mascarado antes de ir para a nuvem");
      assert.ok(!msgUser.includes("12345678900"), "CPF numérico após rótulo cpf deve ser mascarado");
      assert.ok(msgUser.includes("[CPF_PROTEGIDO]"), "Deve substituir CPF por [CPF_PROTEGIDO]");
    } finally {
      servidorOpenRouterMock.close();
    }

    // 10e. Consistência da Migration 28 e Rollback 28
    const dirTeste = path.dirname(fileURLToPath(import.meta.url));
    const sql28 = fs.readFileSync(path.resolve(dirTeste, "../../banco/28_gateway_mensageria_multiplo.sql"), "utf8");
    const sqlRollback28 = fs.readFileSync(
      path.resolve(dirTeste, "../../banco/28_rollback_gateway_mensageria_multiplo.sql"),
      "utf8"
    );
    assert.match(sql28, /config_ia_provedor_primario_check/, "Migration 28 deve atualizar constraint de provedor_primario");
    assert.match(sql28, /'openrouter'/, "Migration 28 deve incluir 'openrouter' nas constraints de config_ia");
    assert.match(sql28, /conexoes_tipo_provedor_check/, "Migration 28 deve atualizar constraint de tipo_provedor");
    assert.match(sqlRollback28, /config_ia_provedor_primario_check/, "Rollback 28 deve restaurar constraint original");
  });
});
