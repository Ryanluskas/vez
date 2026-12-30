import { randomUUID } from "node:crypto";
import pg from "pg";
import {
  calcularHashTextoEnvio,
  normalizarDestinoEnvio,
} from "../../src/persistencia_envios.js";

/*
  Helper EXCLUSIVO de testes para alimentar a barreira real `barreira_pre_socket.js`
  em um PostgreSQL 16 isolado local (sem desativar nem contornar nenhuma proteção).
*/

export function obterDatabaseUrlTeste() {
  if (process.env.VEZ_TEST_DATABASE_URL?.trim()) {
    return process.env.VEZ_TEST_DATABASE_URL.trim();
  }
  const host = process.env.PGHOST || "127.0.0.1";
  const port = process.env.PGPORT || "55486";
  const user = process.env.PGUSER || "auditoria";
  const database = process.env.PGDATABASE || "postgres";
  const password = process.env.PGPASSWORD ? `:${encodeURIComponent(process.env.PGPASSWORD)}` : "";
  return `postgresql://${encodeURIComponent(user)}${password}@${host}:${port}/${database}`;
}

export async function prepararEnvioPreSocket({
  destino,
  texto,
  tipoOrigem = "rascunho",
  gateway = "evolution",
  userId = randomUUID(),
  idConversa = randomUUID(),
  idOrigem = randomUUID(),
  chaveOperacao = `${tipoOrigem}:${idOrigem}`,
  workerId = `worker-teste#${randomUUID()}`,
  statusOrigem = null,
} = {}) {
  const databaseUrl = obterDatabaseUrlTeste();
  const db = new pg.Client({ connectionString: databaseUrl, connectionTimeoutMillis: 4000 });
  await db.connect();

  const telefone = String(destino || "").split("@")[0].replace(/\D/g, "") || "5511999990000";
  const statusFinalOrigem = statusOrigem || (tipoOrigem === "rascunho" ? "aprovado" : "aprovada");

  try {
    await db.query("INSERT INTO auth.users(id, email) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING", [
      userId,
      `teste-${userId.slice(0, 8)}@vez.local`,
    ]);
    await db.query(
      `INSERT INTO public.conversas(id, user_id, telefone, id_chat, opt_out, atender, seguir, so_voce)
       VALUES ($1, $2, $3, $4, false, true, true, false)
       ON CONFLICT (id) DO UPDATE SET opt_out = false, atender = true, seguir = true, so_voce = false`,
      [idConversa, userId, telefone, String(destino)]
    );

    if (tipoOrigem === "rascunho") {
      await db.query(
        `INSERT INTO public.rascunhos(id, user_id, id_conversa, texto_sugerido, status, estado_envio, worker_envio)
         VALUES ($1, $2, $3, $4, $5, 'enviando', $6)
         ON CONFLICT (id) DO UPDATE SET status = $5, estado_envio = 'enviando', worker_envio = $6, texto_sugerido = $4`,
        [idOrigem, userId, idConversa, texto, statusFinalOrigem, workerId]
      );
    } else {
      await db.query(
        `INSERT INTO public.solicitacoes_followup(id, user_id, id_conversa, mensagem_sugerida, motivo, status, estado_envio, worker_envio)
         VALUES ($1, $2, $3, $4, 'teste', $5, 'enviando', $6)
         ON CONFLICT (id) DO UPDATE SET status = $5, estado_envio = 'enviando', worker_envio = $6, mensagem_sugerida = $4`,
        [idOrigem, userId, idConversa, texto, statusFinalOrigem, workerId]
      );
    }

    await db.query(
      `INSERT INTO public.operacoes_envio
         (user_id, id_conversa, chave_operacao, tipo_origem, id_origem, gateway,
          destino, texto_envio, texto_hash, estado, worker_id, reservado_em, enviando_em)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'enviando', $10, now(), now())
       ON CONFLICT (user_id, chave_operacao) DO UPDATE SET
         estado = 'enviando', worker_id = $10, destino = $7, texto_envio = $8,
         texto_hash = $9, reservado_em = now(), enviando_em = now()`,
      [
        userId,
        idConversa,
        chaveOperacao,
        tipoOrigem,
        idOrigem,
        gateway,
        normalizarDestinoEnvio(destino),
        texto,
        calcularHashTextoEnvio(texto),
        workerId,
      ]
    );
  } finally {
    await db.end();
  }

  return {
    databaseUrl,
    operacaoEnvio: {
      userId,
      idConversa,
      chaveOperacao,
      tipoOrigem,
      idOrigem,
      workerId,
    },
    async sincronizarWorker(novoWorkerId) {
      if (!novoWorkerId) return;
      const c = new pg.Client({ connectionString: databaseUrl, connectionTimeoutMillis: 4000 });
      await c.connect();
      try {
        await c.query(
          `UPDATE public.operacoes_envio
           SET worker_id = $1, estado = 'enviando', reservado_em = now(), enviando_em = now()
           WHERE user_id = $2 AND chave_operacao = $3`,
          [novoWorkerId, userId, chaveOperacao]
        );
      } finally {
        await c.end();
      }
    },
    async limpar() {
      const c = new pg.Client({ connectionString: databaseUrl, connectionTimeoutMillis: 4000 });
      await c.connect();
      try {
        await c.query("DELETE FROM auth.users WHERE id = $1", [userId]);
      } finally {
        await c.end();
      }
    },
  };
}

export async function comDatabaseUrl(url, fn) {
  const anterior = process.env.DATABASE_URL;
  process.env.DATABASE_URL = url;
  try {
    return await fn();
  } finally {
    if (anterior === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = anterior;
  }
}
