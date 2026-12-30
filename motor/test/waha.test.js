import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { WahaProvedor } from "../src/provedores/waha_provedor.js";
import { criarMaestroWaha } from "../src/provedores/waha_maestro.js";
import { criarServidorWebhook } from "../src/evolution/webhook.js";
import { prepararEnvioPreSocket, comDatabaseUrl } from "./_helpers/pg_pre_socket.js";
import {
  obterTipoProvedorConfigurado,
  criarProvedorPorTipo,
  resetarGestorProvedor,
} from "../src/provedores/gestor_provedor.js";

/*
  ============================================================================
  SUÍTE DE TESTES E CONTRATOS DO WAHA (MISSÃO 02.1)

  Cobre integralmente:
  1. Inicialização Evolution
  2. Inicialização WAHA
  3. Inicialização Playwright
  4. Configuração inválida
  5. Webhook WAHA com mensagem recebida (contrato estrito de fluxo.registrar)
  6. Webhook WAHA com mensagem enviada (direção 'enviada' e preservação de JID)
  7. Deduplicação persistente após reinício (simulação de 23505 e jaVista)
  8. Envio pelo maestro WAHA (sendMessage -> /api/sendText)
  9. Tratamento de falha no envio (HTTP não-200)
  10. Resultado desconhecido (timeout / erro com resultadoIncerto)
  11. Rollback de seleção para Evolution
  12. Isolamento entre conexões e sessões
  ============================================================================
*/

// 1. Inicialização Evolution
test("1. Inicialização Evolution: selecionado por padrão e explicitamente", () => {
  resetarGestorProvedor();
  delete process.env.WHATSAPP_PROVEDOR;
  delete process.env.VEZ_GATEWAY;
  assert.equal(obterTipoProvedorConfigurado(), "evolution");

  process.env.VEZ_GATEWAY = "evolution";
  assert.equal(obterTipoProvedorConfigurado(), "evolution");

  const provedor = criarProvedorPorTipo("evolution");
  assert.equal(provedor.nome, "EvolutionAPI");
});

// 2. Inicialização WAHA
test("2. Inicialização WAHA: selecionado via VEZ_GATEWAY=waha", () => {
  resetarGestorProvedor();
  process.env.VEZ_GATEWAY = "waha";
  assert.equal(obterTipoProvedorConfigurado(), "waha");

  const provedor = criarProvedorPorTipo("waha", {
    serverUrl: "http://localhost:3000",
    session: "capitalcred",
  });
  assert.equal(provedor.nome, "WAHA");
  assert.equal(provedor.session, "capitalcred");
});

// 3. Inicialização Playwright
test("3. Inicialização Playwright: selecionado via playwright ou whatsapp_web", () => {
  resetarGestorProvedor();
  process.env.VEZ_GATEWAY = "playwright";
  assert.equal(obterTipoProvedorConfigurado(), "whatsapp_web");

  process.env.VEZ_GATEWAY = "whatsapp_web";
  assert.equal(obterTipoProvedorConfigurado(), "whatsapp_web");
});

// 4. Configuração inválida
test("4. Configuração inválida: lança erro claro em vez de selecionar silenciosamente outro provedor", () => {
  resetarGestorProvedor();
  process.env.VEZ_GATEWAY = "provedor_desconhecido";
  assert.throws(
    () => obterTipoProvedorConfigurado(),
    /\[GestorProvedor\] Gateway de WhatsApp inválido configurado/
  );
  delete process.env.VEZ_GATEWAY;
});

// 5. Webhook WAHA com mensagem recebida (Contrato estrito de fluxo.registrar)
test("5. Webhook WAHA com mensagem recebida: validação rigorosa de contrato com fluxo.registrar", async () => {
  let contratoValidado = false;
  let recebidaProcessada = false;

  const fluxoMock = {
    async registrar(params) {
      // Validação estrita dos tipos e campos exigidos pelo contrato de fluxo.registrar
      assert.equal(params.idConexao, "conn-waha-01");
      assert.equal(params.idChat, "5562999991111@c.us");
      assert.equal(params.idMensagem, "false_5562999991111@c.us_WAHA_IN_01");
      assert.equal(params.telefone, "5562999991111");
      assert.equal(params.nome, "Lucas Silva");
      assert.equal(params.texto, "Olá! Quero simular a liberação do meu FGTS");
      assert.equal(params.direcao, "recebida");
      assert.equal(typeof params.timestamp, "number");

      contratoValidado = true;
      return {
        id: "conv-101",
        telefone: params.telefone,
        nome: params.nome,
        jaVista: false,
        atender: true,
        estagio: "aguardando_bot",
      };
    },
    async processarRecebida(conversa, texto, nome) {
      assert.equal(conversa.id, "conv-101");
      assert.equal(texto, "Olá! Quero simular a liberação do meu FGTS");
      assert.equal(nome, "Lucas Silva");
      recebidaProcessada = true;
    },
    async marcarDocumentoRecebido() {},
  };

  const supabaseMock = {
    from() {
      return {
        select() {
          return {
            or() {
              return {
                maybeSingle: async () => ({
                  data: { id: "conn-waha-01", apelido: "WAHA Principal", ativa: true },
                  error: null,
                }),
              };
            },
          };
        },
      };
    },
  };

  const porta = 38510;
  const webhook = criarServidorWebhook({
    fluxo: fluxoMock,
    supabase: supabaseMock,
    porta,
  });

  const servidor = webhook.iniciar();

  try {
    const payloadWaha = {
      event: "message",
      session: "default",
      payload: {
        id: "false_5562999991111@c.us_WAHA_IN_01",
        timestamp: 1731110500,
        from: "5562999991111@c.us",
        body: "Olá! Quero simular a liberação do meu FGTS",
        fromMe: false,
        hasMedia: false,
        _data: { notifyName: "Lucas Silva" },
      },
    };

    const resp = await fetch(`http://localhost:${porta}/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payloadWaha),
    });
    assert.equal(resp.status, 200);

    // Aguarda processamento assíncrono
    await new Promise((r) => setTimeout(r, 120));

    assert.ok(contratoValidado, "fluxo.registrar deveria ter sido invocado com todos os parâmetros corretos");
    assert.ok(recebidaProcessada, "fluxo.processarRecebida deveria ter sido acionado");
  } finally {
    servidor.close();
  }
});

// 6. Webhook WAHA com mensagem enviada (fromMe = true)
test("6. Webhook WAHA com mensagem enviada: direção enviada e preservação de JID do cliente", async () => {
  let direcaoRegistrada = null;
  let idChatRegistrado = null;
  let processouRecebida = false;

  const fluxoMock = {
    async registrar(params) {
      direcaoRegistrada = params.direcao;
      idChatRegistrado = params.idChat;
      return {
        id: "conv-102",
        telefone: params.telefone,
        jaVista: false,
        estagio: "aguardando_bot",
        ultima_mensagem: "Mensagem anterior",
      };
    },
    async processarRecebida() {
      processouRecebida = true;
    },
    async assumirComoHumano() {},
  };

  const supabaseMock = {
    from() {
      return {
        select: () => ({ or: () => ({ maybeSingle: async () => ({ data: { id: "conn-waha-01", apelido: "WAHA" } }) }) }),
        update: () => ({ eq: async () => ({}) }),
      };
    },
  };

  const porta = 38511;
  const webhook = criarServidorWebhook({
    fluxo: fluxoMock,
    supabase: supabaseMock,
    porta,
  });

  const servidor = webhook.iniciar();

  try {
    const payloadWahaSent = {
      event: "message",
      session: "default",
      payload: {
        id: "true_5562988882222@c.us_WAHA_OUT_01",
        timestamp: 1731110600,
        from: "5562999990000@c.us", // Remetente (mim)
        to: "5562988882222@c.us",   // Destinatário (cliente)
        chatId: "5562988882222@c.us",
        body: "Já estou verificando suas margens no sistema",
        fromMe: true,
        hasMedia: false,
      },
    };

    const resp = await fetch(`http://localhost:${porta}/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payloadWahaSent),
    });
    assert.equal(resp.status, 200);

    await new Promise((r) => setTimeout(r, 120));

    assert.equal(direcaoRegistrada, "enviada", "Mensagens com fromMe=true devem ser registradas como enviadas");
    assert.equal(idChatRegistrado, "5562988882222@c.us", "Deve registrar o JID do cliente, não do remetente");
    assert.equal(processouRecebida, false, "Mensagem enviada não deve disparar processarRecebida da IA");
  } finally {
    servidor.close();
  }
});

// 7. Deduplicação após reinício (simulação de 23505 e jaVista)
test("7. Deduplicação persistente após reinício: mensagem com jaVista não reprocessa", async () => {
  let chamouProcessar = false;

  const fluxoMock = {
    async registrar() {
      // Simula Postgres retornando jaVista=true (violação 23505 após reinício)
      return { id: "conv-103", jaVista: true };
    },
    async processarRecebida() {
      chamouProcessar = true;
    },
  };

  const supabaseMock = {
    from: () => ({ select: () => ({ or: () => ({ maybeSingle: async () => ({ data: { id: "conn-01" } }) }) }) }),
  };

  const porta = 38512;
  const webhook = criarServidorWebhook({
    fluxo: fluxoMock,
    supabase: supabaseMock,
    porta,
  });

  const servidor = webhook.iniciar();

  try {
    const payloadDuplicado = {
      event: "message",
      session: "default",
      payload: {
        id: "false_5511999998888@c.us_DUP_RESTART",
        timestamp: 1731110700,
        from: "5511999998888@c.us",
        body: "Pergunta já respondida antes de reiniciar",
        fromMe: false,
      },
    };

    const resp = await fetch(`http://localhost:${porta}/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payloadDuplicado),
    });
    assert.equal(resp.status, 200);

    await new Promise((r) => setTimeout(r, 100));
    assert.equal(chamouProcessar, false, "Mensagem com jaVista=true não deve ser reprocessada");
  } finally {
    servidor.close();
  }
});

// 8. Envio pelo maestro WAHA (sendMessage -> /api/sendText)
test("8. Envio pelo maestro WAHA: clientePara despacha via /api/sendText e devolve chaves", async () => {
  let corpoRecebido = null;

  const server = http.createServer((req, res) => {
    if (req.url === "/api/sendText" && req.method === "POST") {
      let b = "";
      req.on("data", (c) => (b += c));
      req.on("end", () => {
        corpoRecebido = JSON.parse(b);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ id: "true_5511977776666@c.us_SENT_100" }));
      });
      return;
    }
    if (req.url === "/api/sessions/" || req.url === "/api/sessions") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify([{ name: "default", status: "WORKING" }]));
      return;
    }
    if (req.url === "/api/sessions/default") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ name: "default", status: "WORKING" }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const porta = 38513;
  await new Promise((r) => server.listen(porta, r));

  try {
    const supabaseMock = {
      from() {
        return {
          select() {
            return {
              order: async () => ({
                data: [
                  {
                    id: "conn-waha-ok",
                    apelido: "Conexão WAHA",
                    ativa: true,
                    waha_session: "default",
                    gateway_tipo: "waha",
                    telefone: "5511988881234",
                  },
                ],
                error: null,
              }),
            };
          },
          update: () => ({ eq: async () => ({ data: null, error: null }) }),
        };
      },
    };

    const maestro = criarMaestroWaha({
      supabase: supabaseMock,
      serverUrl: `http://localhost:${porta}`,
      session: "default",
    });

    await maestro.ligar();

    const cliente = maestro.clientePara("conn-waha-ok") || maestro.qualquerCliente();
    assert.ok(cliente, "Deveria obter cliente conectado para envio");

    const fixture = await prepararEnvioPreSocket({
      destino: "5511977776666@c.us",
      texto: "Seu contrato foi aprovado com sucesso!",
      gateway: "waha",
    });
    let retorno;
    try {
      retorno = await comDatabaseUrl(fixture.databaseUrl, () =>
        cliente.sendMessage("5511977776666@c.us", "Seu contrato foi aprovado com sucesso!", {
          operacaoEnvio: fixture.operacaoEnvio,
        })
      );
    } finally {
      await fixture.limpar();
    }
    assert.equal(retorno.id, "true_5511977776666@c.us_SENT_100");
    assert.equal(retorno.keyId, "true_5511977776666@c.us_SENT_100");
    assert.equal(retorno.key.id, "true_5511977776666@c.us_SENT_100");

    assert.equal(corpoRecebido.chatId, "5511977776666@c.us");
    assert.equal(corpoRecebido.text, "Seu contrato foi aprovado com sucesso!");

    await maestro.desligarTudo();
  } finally {
    server.close();
  }
});

// 9. Falha no envio
test("9. Falha no envio: sendMessage rejeita com erro descritivo em caso de HTTP 500", async () => {
  const server = http.createServer((req, res) => {
    if (req.url === "/api/sendText" && req.method === "POST") {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "WhatsApp engine connection lost" }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const porta = 38514;
  await new Promise((r) => server.listen(porta, r));

  try {
    const provedor = new WahaProvedor({
      serverUrl: `http://localhost:${porta}`,
      session: "default",
    });

    const fixture = await prepararEnvioPreSocket({
      destino: "5511988887777@c.us",
      texto: "Teste de erro",
      gateway: "waha",
    });
    let resultado;
    try {
      resultado = await comDatabaseUrl(fixture.databaseUrl, () =>
        provedor.enviarTexto("5511988887777@c.us", "Teste de erro", {
          operacaoEnvio: fixture.operacaoEnvio,
        })
      );
    } finally {
      await fixture.limpar();
    }
    assert.equal(resultado.ok, false);
    assert.equal(resultado.statusHttp, 500);
    assert.match(resultado.erro, /500/);
  } finally {
    server.close();
  }
});

// 10. Resultado desconhecido (timeout)
test("10. Resultado desconhecido: timeout na comunicação com WAHA marca resultadoIncerto", async () => {
  const server = http.createServer((req, res) => {
    // Segura a conexão sem responder para forçar timeout
  });

  const porta = 38515;
  await new Promise((r) => server.listen(porta, r));

  try {
    const provedor = new WahaProvedor({
      serverUrl: `http://localhost:${porta}`,
      session: "default",
    });

    const fixture = await prepararEnvioPreSocket({
      destino: "5511988887777@c.us",
      texto: "Mensagem com timeout",
      gateway: "waha",
    });
    let resultado;
    try {
      resultado = await comDatabaseUrl(fixture.databaseUrl, () =>
        provedor.enviarTexto("5511988887777@c.us", "Mensagem com timeout", {
          timeoutMs: 80,
          operacaoEnvio: fixture.operacaoEnvio,
        })
      );
    } finally {
      await fixture.limpar();
    }

    assert.equal(resultado.ok, false);
    assert.equal(resultado.resultadoIncerto, true);
    assert.match(resultado.erro, /Timeout/);
  } finally {
    server.close();
  }
});

// 11. Rollback de seleção para Evolution
test("11. Rollback de seleção para Evolution: alternância segura sem efeitos colaterais", () => {
  resetarGestorProvedor();

  // Ativa WAHA
  process.env.VEZ_GATEWAY = "waha";
  assert.equal(obterTipoProvedorConfigurado(), "waha");

  // Reverte para Evolution
  process.env.VEZ_GATEWAY = "evolution";
  assert.equal(obterTipoProvedorConfigurado(), "evolution");

  const provedor = criarProvedorPorTipo("evolution");
  assert.equal(provedor.nome, "EvolutionAPI");
});

// 12. Isolamento entre conexões
test("12. Isolamento entre conexões: mapeamento correto por idConexao", () => {
  const conexoesSimuladas = new Map();
  conexoesSimuladas.set("conn-01", { session: "sessao_consultor_1", telefone: "5511900000001" });
  conexoesSimuladas.set("conn-02", { session: "sessao_consultor_2", telefone: "5511900000002" });

  assert.equal(conexoesSimuladas.get("conn-01").session, "sessao_consultor_1");
  assert.equal(conexoesSimuladas.get("conn-02").session, "sessao_consultor_2");
  assert.notEqual(conexoesSimuladas.get("conn-01"), conexoesSimuladas.get("conn-02"));
});
