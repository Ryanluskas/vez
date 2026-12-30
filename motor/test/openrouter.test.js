import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { OpenRouterAdaptador } from "../src/ia/adaptadores/openrouter.js";
import { OllamaAdaptador } from "../src/ia/adaptadores/ollama.js";
import { criarGestorIA } from "../src/ia/gestor.js";

test("OpenRouterAdaptador: chamada de texto bem-sucedida formata payload e processa retorno", async () => {
  let corpoRecebido = null;
  let headersRecebidos = null;

  const server = http.createServer((req, res) => {
    headersRecebidos = req.headers;
    let dados = "";
    req.on("data", (chunk) => (dados += chunk));
    req.on("end", () => {
      corpoRecebido = JSON.parse(dados);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          id: "gen-test-123",
          model: "anthropic/claude-3.5-haiku",
          choices: [
            {
              message: {
                role: "assistant",
                content: "Olá! Sou o consultor da CapitalCred.",
              },
              finish_reason: "stop",
            },
          ],
          usage: {
            prompt_tokens: 35,
            completion_tokens: 15,
            total_tokens: 50,
          },
        })
      );
    });
  });

  const porta = 38401;
  await new Promise((r) => server.listen(porta, r));

  try {
    const adaptador = new OpenRouterAdaptador({
      apiKey: "sk-or-test-key-12345",
      baseUrl: `http://localhost:${porta}`,
      modeloPadrao: "anthropic/claude-3.5-haiku",
    });

    const resposta = await adaptador.gerarTexto({
      prompt: "Olá, boa tarde",
      sistema: "Você é um consultor gentil",
      temperatura: 0.3,
    });

    assert.equal(resposta.ok, true);
    assert.equal(resposta.texto, "Olá! Sou o consultor da CapitalCred.");
    assert.equal(resposta.tokensEntrada, 35);
    assert.equal(resposta.tokensSaida, 15);
    assert.equal(resposta.tokensTotal, 50);
    assert.equal(resposta.provedor, "openrouter");
    assert.equal(resposta.modelo, "anthropic/claude-3.5-haiku");

    // Valida headers exigidos pelo OpenRouter
    assert.equal(headersRecebidos.authorization, "Bearer sk-or-test-key-12345");
    assert.equal(headersRecebidos["http-referer"], "https://capitalcred.com.br");
    assert.equal(headersRecebidos["x-title"], "Vez Agente Comercial");

    // Valida estrutura do payload enviado
    assert.equal(corpoRecebido.model, "anthropic/claude-3.5-haiku");
    assert.equal(corpoRecebido.messages[0].role, "system");
    assert.equal(corpoRecebido.messages[1].role, "user");
  } finally {
    server.close();
  }
});

test("OpenRouterAdaptador: chamada de JSON estruturado devolve objeto parseado", async () => {
  const server = http.createServer((req, res) => {
    let dados = "";
    req.on("data", (chunk) => (dados += chunk));
    req.on("end", () => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          choices: [
            {
              message: {
                role: "assistant",
                content: JSON.stringify({ categoria: "saudacao", precisa_do_ryan: false }),
              },
            },
          ],
          usage: { prompt_tokens: 20, completion_tokens: 10 },
        })
      );
    });
  });

  const porta = 38402;
  await new Promise((r) => server.listen(porta, r));

  try {
    const adaptador = new OpenRouterAdaptador({
      apiKey: "sk-or-valid-key",
      baseUrl: `http://localhost:${porta}`,
    });

    const resposta = await adaptador.gerarJson({
      prompt: "Bom dia, tudo bem?",
      sistema: "Classificador",
    });

    assert.equal(resposta.ok, true);
    assert.deepEqual(resposta.dadosJson, { categoria: "saudacao", precisa_do_ryan: false });
  } finally {
    server.close();
  }
});

test("OpenRouterAdaptador: chave inválida ou ausente retorna erro 401 sem vazar segredos", async () => {
  const adaptadorSemChave = new OpenRouterAdaptador({ apiKey: "" });
  const respSemChave = await adaptadorSemChave.gerarTexto({ prompt: "Teste" });
  assert.equal(respSemChave.ok, false);
  assert.equal(respSemChave.codigoStatus, 401);
  assert.match(respSemChave.erro, /OPENROUTER_API_KEY não configurada/);

  const server = http.createServer((req, res) => {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { message: "Invalid API key provided", code: 401 } }));
  });

  const porta = 38403;
  await new Promise((r) => server.listen(porta, r));

  try {
    const adaptador = new OpenRouterAdaptador({
      apiKey: "sk-or-invalid-key-999",
      baseUrl: `http://localhost:${porta}`,
    });

    const resp = await adaptador.gerarTexto({ prompt: "Olá" });
    assert.equal(resp.ok, false);
    assert.equal(resp.codigoStatus, 401);
    assert.equal(resp.erro, "Invalid API key provided");
    // Não expõe a chave no objeto de erro
    assert.ok(!JSON.stringify(resp).includes("sk-or-invalid-key-999"));
  } finally {
    server.close();
  }
});

test("OpenRouterAdaptador: rate limit (429) sinaliza ehLimiteDeQuota para acionar fallback", async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(429, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { message: "Rate limit reached for requests per minute", code: 429 } }));
  });

  const porta = 38404;
  await new Promise((r) => server.listen(porta, r));

  try {
    const adaptador = new OpenRouterAdaptador({
      apiKey: "sk-or-valid-key",
      baseUrl: `http://localhost:${porta}`,
    });

    const resp = await adaptador.gerarTexto({ prompt: "Olá" });
    assert.equal(resp.ok, false);
    assert.equal(resp.codigoStatus, 429);
    assert.equal(resp.ehLimiteDeQuota, true);
  } finally {
    server.close();
  }
});

test("OpenRouterAdaptador: timeout controlado aborta chamada e devolve status 408", async () => {
  const server = http.createServer((req, res) => {
    // Fica em silêncio de propósito para estourar o timeout
  });

  const porta = 38405;
  await new Promise((r) => server.listen(porta, r));

  try {
    const adaptador = new OpenRouterAdaptador({
      apiKey: "sk-or-valid-key",
      baseUrl: `http://localhost:${porta}`,
    });

    const inicio = Date.now();
    const resp = await adaptador.gerarTexto({
      prompt: "Olá",
      timeoutMs: 150,
    });

    assert.equal(resp.ok, false);
    assert.equal(resp.codigoStatus, 408);
    assert.ok(Date.now() - inicio < 2000, "Timeout não deve prender a execução");
  } finally {
    server.close();
  }
});

test("OpenRouterAdaptador: resposta malformada com JSON quebrado devolve status 422", async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        choices: [
          {
            message: {
              role: "assistant",
              content: "{ categoria: 'saudacao', JSON_INCOMPLETO_E_INVALIDO",
            },
          },
        ],
      })
    );
  });

  const porta = 38406;
  await new Promise((r) => server.listen(porta, r));

  try {
    const adaptador = new OpenRouterAdaptador({
      apiKey: "sk-or-valid-key",
      baseUrl: `http://localhost:${porta}`,
    });

    const resp = await adaptador.gerarJson({ prompt: "Olá" });
    assert.equal(resp.ok, false);
    assert.equal(resp.codigoStatus, 422);
    assert.match(resp.erro, /JSON válido/);
  } finally {
    server.close();
  }
});

test("Gestor IA: OpenRouter com falha 503 chaveia automaticamente para Ollama local independente", async () => {
  // 1. Servidor OpenRouter com falha 503
  const serverOR = http.createServer((req, res) => {
    res.writeHead(503, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { message: "OpenRouter model unavailable", code: 503 } }));
  });

  // 2. Servidor Ollama mock simulando resposta local
  const serverOllama = http.createServer((req, res) => {
    let dados = "";
    req.on("data", (c) => (dados += c));
    req.on("end", () => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          response: JSON.stringify({ categoria: "saudacao", precisa_do_ryan: false }),
        })
      );
    });
  });

  const portaOR = 38407;
  const portaOllama = 38408;

  await new Promise((r) => serverOR.listen(portaOR, r));
  await new Promise((r) => serverOllama.listen(portaOllama, r));

  const ollamaCriticoAnterior = process.env.VEZ_OLLAMA_CAMINHO_CRITICO;
  process.env.VEZ_OLLAMA_CAMINHO_CRITICO = "1";

  try {
    const gestor = criarGestorIA({
      provedorPrimarioNome: "openrouter",
      provedorSecundarioNome: "ollama",
    });

    // Configura os endpoints mockados
    const orAdaptador = new OpenRouterAdaptador({
      apiKey: "sk-or-test-key",
      baseUrl: `http://localhost:${portaOR}`,
    });
    const ollamaAdaptador = new OllamaAdaptador({
      baseUrl: `http://localhost:${portaOllama}`,
    });

    gestor.definirProvedor("openrouter", orAdaptador);
    gestor.definirProvedor("ollama", ollamaAdaptador);
    gestor.configurarProvedores({ primario: "openrouter", secundario: "ollama" });

    const resultado = await gestor.pensar({
      prompt: "Oi, bom dia!",
      sistema: "Classificador",
    });

    // Verificação de que o fallback para Ollama foi executado e retornou com sucesso
    assert.ok(resultado, "Deveria recuperar resposta via fallback");
    assert.equal(resultado.categoria, "saudacao");
    assert.equal(resultado.precisa_do_ryan, false);
  } finally {
    if (ollamaCriticoAnterior === undefined) delete process.env.VEZ_OLLAMA_CAMINHO_CRITICO;
    else process.env.VEZ_OLLAMA_CAMINHO_CRITICO = ollamaCriticoAnterior;
    serverOR.close();
    serverOllama.close();
  }
});

test("Gestor IA: Indisponibilidade simultânea devolve null com segurança e sem loop", async () => {
  const serverOR = http.createServer((req, res) => {
    res.writeHead(503, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Indisponível" }));
  });

  const serverOllama = http.createServer((req, res) => {
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Ollama falhou" }));
  });

  const portaOR = 38409;
  const portaOllama = 38410;

  await new Promise((r) => serverOR.listen(portaOR, r));
  await new Promise((r) => serverOllama.listen(portaOllama, r));

  try {
    const gestor = criarGestorIA({
      provedorPrimarioNome: "openrouter",
      provedorSecundarioNome: "ollama",
    });

    gestor.definirProvedor(
      "openrouter",
      new OpenRouterAdaptador({ apiKey: "sk-key", baseUrl: `http://localhost:${portaOR}` })
    );
    gestor.definirProvedor(
      "ollama",
      new OllamaAdaptador({ baseUrl: `http://localhost:${portaOllama}` })
    );
    gestor.configurarProvedores({ primario: "openrouter", secundario: "ollama" });

    const resultado = await gestor.pensar({
      prompt: "Oi",
      sistema: "Classificador",
    });

    // Quando ambos falham, o resultado é null (encaminhamento para fila humana sem inventar)
    assert.equal(resultado, null);
  } finally {
    serverOR.close();
    serverOllama.close();
  }
});
