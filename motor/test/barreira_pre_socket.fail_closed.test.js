import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import http from "node:http";
import net from "node:net";
import { once } from "node:events";
import { test } from "node:test";
import {
  calcularHashTextoEnvio,
  normalizarDestinoEnvio,
} from "../src/persistencia_envios.js";

const TEXTO = "Mensagem sintética de teste.";
const DESTINO = "15550100001@c.us";
const INSTANCIA = "hotfix-regressao";
const SENSIVEL = "DETALHE_PRIVADO_SENTINELA";
const VARIAVEIS = ["DATABASE_URL", "AUDIT_PG_MODULE"];
const AUDIT_ATIVO = "/nao-deve-carregar/modulo-de-auditoria.cjs";
const URL_INTEGRACAO = process.env.VEZ_HOTFIX_TEST_DATABASE_URL;
const MODULOS = {
  evolution: "../src/evolution/cliente.js",
  waha: "../src/provedores/waha_provedor.js",
};

function contexto(tipoOrigem = "rascunho") {
  const idOrigem = randomUUID();
  return {
    userId: randomUUID(),
    idConversa: randomUUID(),
    chaveOperacao: `${tipoOrigem}:${idOrigem}`,
    tipoOrigem,
    idOrigem,
    workerId: `worker-teste#${randomUUID()}`,
  };
}

async function comConfiguracao({ database, audit }, executar) {
  const anteriores = VARIAVEIS.map((chave) => process.env[chave]);
  for (const [indice, valor] of [database, audit].entries()) {
    if (valor === undefined) delete process.env[VARIAVEIS[indice]];
    else process.env[VARIAVEIS[indice]] = valor;
  }
  try {
    return await executar();
  } finally {
    for (const [indice, valor] of anteriores.entries()) {
      if (valor === undefined) delete process.env[VARIAVEIS[indice]];
      else process.env[VARIAVEIS[indice]] = valor;
    }
  }
}

async function iniciarGateway(t) {
  const posts = [];
  const servidor = http.createServer(async (req, res) => {
    if (req.method === "POST") {
      const post = { rota: req.url, corpo: "" };
      posts.push(post);
      for await (const parte of req) post.corpo += parte;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ key: { id: "id-sintetico" }, id: "id-sintetico" }));
  });
  servidor.listen(0, "127.0.0.1");
  await once(servidor, "listening");
  t.after(() => {
    servidor.closeAllConnections();
    return new Promise((resolve) => servidor.close(resolve));
  });
  return {
    url: `http://127.0.0.1:${servidor.address().port}`,
    posts,
  };
}

async function provedores(url, sufixo = "") {
  const [{ criarClienteEvolution }, { WahaProvedor }] = await Promise.all([
    import(MODULOS.evolution + sufixo),
    import(MODULOS.waha + sufixo),
  ]);
  const evolution = criarClienteEvolution({ serverUrl: url, apiKey: "chave-de-teste", timeoutMs: 1_000 });
  const waha = new WahaProvedor({ serverUrl: url, apiKey: "chave-de-teste", session: INSTANCIA });
  return {
    evolution: (operacaoEnvio) => evolution.enviarTexto({
      nomeInstancia: INSTANCIA,
      numero: DESTINO,
      texto: TEXTO,
      operacaoEnvio,
    }),
    waha: (operacaoEnvio) => waha.enviarTexto(DESTINO, TEXTO, { operacaoEnvio, timeoutMs: 1_000 }),
  };
}

async function assertBloqueado(provedor, enviar, operacaoEnvio, gateway) {
  if (provedor === "evolution") {
    await assert.rejects(enviar(operacaoEnvio), (erro) => {
      assert.match(erro.message, /\[BLOQUEIO_PRE_SOCKET\]/);
      assert.ok(!erro.message.includes(SENSIVEL));
      return true;
    });
  } else {
    const resultado = await enviar(operacaoEnvio);
    assert.equal(resultado.ok, false);
    assert.match(resultado.erro, /\[BLOQUEIO_PRE_SOCKET\]/);
    assert.ok(!resultado.erro.includes(SENSIVEL));
  }
  assert.deepEqual(gateway.posts, [], `${provedor} deve registrar exatamente zero POSTs`);
}

test("sem DATABASE_URL, Evolution e WAHA bloqueiam com e sem AUDIT_PG_MODULE", async (t) => {
  const gateway = await iniciarGateway(t);
  const envios = await provedores(gateway.url);
  for (const audit of [AUDIT_ATIVO, undefined]) {
    await t.test(audit ? "AUDIT_PG_MODULE definido" : "AUDIT_PG_MODULE ausente", async () => {
      await comConfiguracao({ audit }, async () => {
        for (const [nome, enviar] of Object.entries(envios)) {
          await assertBloqueado(nome, enviar, contexto(), gateway);
        }
      });
    });
  }
});

function validarUrlDescartavel(valor) {
  const url = new URL(valor);
  assert.ok(["postgresql:", "postgres:"].includes(url.protocol));
  assert.equal(url.hostname, "127.0.0.1");
  assert.ok(url.port);
  assert.equal(url.username, "vez_hotfix_admin");
  assert.match(url.pathname, /^\/vez_hotfix_pre_socket_[a-z0-9_]+$/);
  assert.equal(url.search, "");
  return url;
}

async function seed(t, db, op, gateway) {
  await db.query("INSERT INTO auth.users(id) VALUES ($1)", [op.userId]);
  t.after(() => db.query("DELETE FROM auth.users WHERE id = $1", [op.userId]));
  await db.query(
    "INSERT INTO public.conversas(id, user_id, telefone, id_chat, opt_out, atender, seguir, so_voce) VALUES ($1,$2,$3,$4,false,true,true,false)",
    [op.idConversa, op.userId, DESTINO.split("@")[0], DESTINO],
  );
  if (op.tipoOrigem === "rascunho") {
    await db.query(
      "INSERT INTO public.rascunhos(id, user_id, id_conversa, texto_sugerido, status, estado_envio, worker_envio) VALUES ($1,$2,$3,$4,'aprovado','enviando',$5)",
      [op.idOrigem, op.userId, op.idConversa, TEXTO, op.workerId],
    );
  } else {
    await db.query(
      "INSERT INTO public.solicitacoes_followup(id, user_id, id_conversa, mensagem_sugerida, motivo, status, estado_envio, worker_envio) VALUES ($1,$2,$3,$4,'teste','aprovada','enviando',$5)",
      [op.idOrigem, op.userId, op.idConversa, TEXTO, op.workerId],
    );
  }
  await db.query(
    `INSERT INTO public.operacoes_envio
       (user_id, id_conversa, chave_operacao, tipo_origem, id_origem, gateway,
        destino, texto_envio, texto_hash, estado, worker_id, reservado_em, enviando_em)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'enviando',$10,now(),now())`,
    [
      op.userId, op.idConversa, op.chaveOperacao, op.tipoOrigem, op.idOrigem, gateway,
      normalizarDestinoEnvio(DESTINO), TEXTO, calcularHashTextoEnvio(TEXTO), op.workerId,
    ],
  );
}

test("pré-socket em PostgreSQL real, Evolution e WAHA", { skip: !URL_INTEGRACAO }, async (t) => {
  const url = validarUrlDescartavel(URL_INTEGRACAO);
  const { Pool } = await import("pg");
  const db = new Pool({ connectionString: url.href, connectionTimeoutMillis: 2_000 });
  t.after(() => db.end());
  const { rows: [local] } = await db.query(
    "SELECT current_setting('data_directory') AS pasta, inet_server_addr()::text AS endereco",
  );
  assert.equal(local.endereco.split("/")[0], "127.0.0.1");
  assert.match(local.pasta.replaceAll("\\", "/"), /\/vez-hotfix-teste-[a-z0-9-]+\/pgdata$/i);

  const urlSemLeitura = new URL(url);
  urlSemLeitura.username = "vez_hotfix_sem_leitura";
  const semLeitura = new Pool({ connectionString: urlSemLeitura.href, connectionTimeoutMillis: 2_000 });
  try {
    await assert.rejects(semLeitura.query("SELECT id FROM public.conversas LIMIT 1"), { code: "42501" });
  } finally {
    await semLeitura.end();
  }

  const indisponivel = net.createServer((socket) => socket.destroy());
  indisponivel.listen(0, "127.0.0.1");
  await once(indisponivel, "listening");
  t.after(() => new Promise((resolve) => indisponivel.close(resolve)));
  const urlIndisponivel = new URL(url);
  urlIndisponivel.port = String(indisponivel.address().port);
  const urlTimeout = new URL(url);
  urlTimeout.searchParams.set("options", "-c statement_timeout=75");

  for (const provedor of Object.keys(MODULOS)) {
    const tipoOrigem = provedor === "evolution" ? "rascunho" : "followup";
    const falhas = [
      ["PostgreSQL indisponível", { database: urlIndisponivel.href }],
      ["42501 real", { database: urlSemLeitura.href }],
      ["42501 real com AUDIT_PG_MODULE definido", { database: urlSemLeitura.href, audit: AUDIT_ATIVO }],
      ["conversa ausente", {}, (_db, op) => ({ ...op, idConversa: randomUUID() })],
      ["ledger ausente", {}, (_db, op) => ({ ...op, chaveOperacao: randomUUID() })],
      ["tenant divergente", {}, (_db, op) => ({ ...op, userId: randomUUID() })],
      ["token divergente", {}, (_db, op) => ({ ...op, workerId: op.workerId + "-divergente" })],
      ["origem ausente", {}, async (banco, op) => {
        const tabela = tipoOrigem === "rascunho" ? "rascunhos" : "solicitacoes_followup";
        await banco.query(`DELETE FROM public.${tabela} WHERE id = $1`, [op.idOrigem]);
        return op;
      }],
    ];
    for (const [nome, config, preparar] of falhas) {
      await t.test(`${provedor} · ${nome}`, async (sub) => {
        const gateway = await iniciarGateway(sub);
        const envios = await provedores(gateway.url);
        const op = contexto(tipoOrigem);
        await seed(sub, db, op, provedor);
        const contextoFinal = preparar ? await preparar(db, op) : op;
        await comConfiguracao({ database: url.href, ...config }, () =>
          assertBloqueado(provedor, envios[provedor], contextoFinal, gateway));
      });
    }
    await t.test(`${provedor} · timeout PostgreSQL real`, { timeout: 12_000 }, async (sub) => {
      const gateway = await iniciarGateway(sub);
      const envios = await provedores(gateway.url);
      const op = contexto(tipoOrigem);
      await seed(sub, db, op, provedor);
      const transacao = await db.connect();
      const verificador = new Pool({ connectionString: urlTimeout.href, connectionTimeoutMillis: 2_000 });
      try {
        await transacao.query("BEGIN");
        await transacao.query("LOCK TABLE public.conversas IN ACCESS EXCLUSIVE MODE");
        await assert.rejects(verificador.query("SELECT id FROM public.conversas LIMIT 1"), { code: "57014" });
        await comConfiguracao({ database: urlTimeout.href }, () =>
          assertBloqueado(provedor, envios[provedor], op, gateway));
      } finally {
        await transacao.query("ROLLBACK");
        transacao.release();
        await verificador.end();
      }
    });
    for (const audit of [undefined, AUDIT_ATIVO]) {
      await t.test(`${provedor} · controle positivo ${audit ? "com" : "sem"} AUDIT_PG_MODULE`, async (sub) => {
        const gateway = await iniciarGateway(sub);
        const envios = await provedores(gateway.url);
        const op = contexto(tipoOrigem);
        await seed(sub, db, op, provedor);
        const resposta = await comConfiguracao({ database: url.href, audit }, () => envios[provedor](op));
        assert.equal(resposta.ok, true, resposta.erro);
        assert.equal(gateway.posts.length, 1);
        const [post] = gateway.posts;
        assert.equal(post.rota, provedor === "evolution" ? `/message/sendText/${INSTANCIA}` : "/api/sendText");
        assert.equal(JSON.parse(post.corpo).text, TEXTO);
      });
    }
  }
});

test("provedores bloqueiam se a barreira lançar exceção", {
  skip: !process.execArgv.includes("--experimental-test-module-mocks"),
}, async (t) => {
  const falhar = async () => { throw new Error(SENSIVEL); };
  t.mock.module(new URL("../src/barreira_pre_socket.js", import.meta.url), {
    namedExports: { verificarBarreiraPreSocket: falhar, exigirBarreiraPreSocket: falhar },
  });
  const gateway = await iniciarGateway(t);
  const envios = await provedores(gateway.url, "?barreira-injetada-rejeita");
  for (const [nome, enviar] of Object.entries(envios)) {
    await assertBloqueado(nome, enviar, contexto(), gateway);
  }
});
