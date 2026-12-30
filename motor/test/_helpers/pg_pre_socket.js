import { randomUUID } from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  calcularHashTextoEnvio,
  normalizarDestinoEnvio,
} from "../../src/persistencia_envios.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAIZ_VEZ = path.resolve(__dirname, "../../..");

/*
  Helper EXCLUSIVO de testes para alimentar a barreira real `barreira_pre_socket.js`
  em um PostgreSQL 16 isolado local (sem desativar nem contornar nenhuma proteção).
*/

function lerAdminUrlDocker5433() {
  const envEvo = path.join(RAIZ_VEZ, ".env.evolution");
  if (!fs.existsSync(envEvo)) return null;
  const mapa = {};
  for (const line of fs.readFileSync(envEvo, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.+)$/);
    if (m) mapa[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
  if (!mapa.EVOLUTION_DB_USER || !mapa.EVOLUTION_DB_PASSWORD) return null;
  const user = encodeURIComponent(mapa.EVOLUTION_DB_USER);
  const pass = encodeURIComponent(mapa.EVOLUTION_DB_PASSWORD);
  return `postgresql://${user}:${pass}@127.0.0.1:5433/postgres`;
}

function portaAberta(host, port, timeoutMs = 400) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port: Number(port) });
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

let dbBootstrapPromise = null;

async function garantirBancoPreSocket5433(adminUrl) {
  if (!dbBootstrapPromise) {
    dbBootstrapPromise = (async () => {
      const dbNome = "vez_teste_pre_socket";
      const admin = new pg.Client({ connectionString: adminUrl, connectionTimeoutMillis: 4000 });
      await admin.connect();
      try {
        const existe = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbNome]);
        if (existe.rowCount === 0) {
          await admin.query(`CREATE DATABASE ${dbNome}`);
        }
      } finally {
        await admin.end();
      }
      const u = new URL(adminUrl);
      u.pathname = `/${dbNome}`;
      const dbUrl = u.toString();
      const c = new pg.Client({ connectionString: dbUrl, connectionTimeoutMillis: 4000 });
      await c.connect();
      try {
        await c.query(`
          CREATE EXTENSION IF NOT EXISTS pgcrypto;
          CREATE SCHEMA IF NOT EXISTS auth;
          CREATE TABLE IF NOT EXISTS auth.users (
            id uuid PRIMARY KEY,
            email text
          );
          CREATE TABLE IF NOT EXISTS public.conversas (
            id uuid PRIMARY KEY,
            user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
            telefone text NOT NULL,
            id_chat text,
            opt_out boolean NOT NULL DEFAULT false,
            atender boolean NOT NULL DEFAULT true,
            seguir boolean NOT NULL DEFAULT true,
            so_voce boolean NOT NULL DEFAULT false,
            estagio text,
            etapa text
          );
          CREATE TABLE IF NOT EXISTS public.memoria (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
            id_conversa uuid NOT NULL REFERENCES public.conversas(id) ON DELETE CASCADE,
            simulacao jsonb
          );
          CREATE TABLE IF NOT EXISTS public.rascunhos (
            id uuid PRIMARY KEY,
            user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
            id_conversa uuid NOT NULL REFERENCES public.conversas(id) ON DELETE CASCADE,
            texto_sugerido text,
            status text,
            estado_envio text,
            worker_envio text
          );
          CREATE TABLE IF NOT EXISTS public.solicitacoes_followup (
            id uuid PRIMARY KEY,
            user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
            id_conversa uuid NOT NULL REFERENCES public.conversas(id) ON DELETE CASCADE,
            mensagem_sugerida text,
            motivo text,
            status text,
            estado_envio text,
            worker_envio text
          );
          CREATE TABLE IF NOT EXISTS public.operacoes_envio (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
            id_conversa uuid NOT NULL REFERENCES public.conversas(id) ON DELETE CASCADE,
            chave_operacao text NOT NULL,
            tipo_origem text NOT NULL,
            id_origem text NOT NULL,
            gateway text,
            destino text,
            texto_envio text,
            texto_hash text,
            estado text,
            worker_id text,
            reservado_em timestamptz,
            enviando_em timestamptz,
            UNIQUE (user_id, chave_operacao)
          );
        `);
      } finally {
        await c.end();
      }
      return dbUrl;
    })();
  }
  return dbBootstrapPromise;
}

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

export async function resolverDatabaseUrlAtiva() {
  if (process.env.VEZ_TEST_DATABASE_URL?.trim()) {
    return process.env.VEZ_TEST_DATABASE_URL.trim();
  }
  const host = process.env.PGHOST || "127.0.0.1";
  const port = process.env.PGPORT || "55486";
  if (await portaAberta(host, port)) {
    return obterDatabaseUrlTeste();
  }
  const admin5433 = lerAdminUrlDocker5433();
  if (admin5433 && (await portaAberta("127.0.0.1", 5433))) {
    return await garantirBancoPreSocket5433(admin5433);
  }
  return obterDatabaseUrlTeste();
}

let dbM02BootstrapPromise = null;

export async function resolverDatabaseUrlM02() {
  if (process.env.VEZ_TEST_DATABASE_URL?.trim()) {
    return process.env.VEZ_TEST_DATABASE_URL.trim();
  }
  const host = process.env.PGHOST || "127.0.0.1";
  const port = process.env.PGPORT || "55486";
  if (await portaAberta(host, port)) {
    return obterDatabaseUrlTeste();
  }
  const admin5433 = lerAdminUrlDocker5433();
  if (!admin5433 || !(await portaAberta("127.0.0.1", 5433))) {
    return obterDatabaseUrlTeste();
  }
  if (!dbM02BootstrapPromise) {
    dbM02BootstrapPromise = (async () => {
      const dbNome = "vez_teste_m02_pg";
      const admin = new pg.Client({ connectionString: admin5433, connectionTimeoutMillis: 4000 });
      await admin.connect();
      try {
        const existe = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbNome]);
        if (existe.rowCount === 0) {
          await admin.query(`CREATE DATABASE ${dbNome}`);
        }
      } finally {
        await admin.end();
      }
      const u = new URL(admin5433);
      u.pathname = `/${dbNome}`;
      const dbUrl = u.toString();
      const c = new pg.Client({ connectionString: dbUrl, connectionTimeoutMillis: 4000 });
      await c.connect();
      try {
        await c.query(`
          CREATE EXTENSION IF NOT EXISTS pgcrypto;
          DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
              CREATE ROLE authenticated NOLOGIN;
            END IF;
          END $$;
          CREATE SCHEMA IF NOT EXISTS auth;
          CREATE TABLE IF NOT EXISTS auth.users (
            id uuid PRIMARY KEY,
            email text
          );
          CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
            SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
          $$;
          CREATE TABLE IF NOT EXISTS public.conexoes (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
            tipo_provedor text NOT NULL DEFAULT 'evolution',
            ativa boolean NOT NULL DEFAULT true
          );
          ALTER TABLE public.conexoes ADD COLUMN IF NOT EXISTS ativa boolean NOT NULL DEFAULT true;
          CREATE TABLE IF NOT EXISTS public.config_ia (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
            provedor_primario text NOT NULL DEFAULT 'gemini',
            provedor_secundario text NOT NULL DEFAULT 'nenhum'
          );
          CREATE TABLE IF NOT EXISTS public.conversas (
            id uuid PRIMARY KEY,
            user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
            telefone text NOT NULL,
            id_chat text,
            opt_out boolean NOT NULL DEFAULT false,
            atender boolean NOT NULL DEFAULT true,
            seguir boolean NOT NULL DEFAULT true,
            so_voce boolean NOT NULL DEFAULT false,
            estagio text,
            etapa text
          );
          CREATE TABLE IF NOT EXISTS public.mensagens (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
            id_conversa uuid NOT NULL REFERENCES public.conversas(id) ON DELETE CASCADE,
            de text,
            direcao text,
            texto text,
            id_whatsapp text,
            id_mensagem_whatsapp text,
            status_entrega text,
            criado_em timestamptz default now(),
            enviado_em timestamptz default now()
          );
          ALTER TABLE public.mensagens ADD COLUMN IF NOT EXISTS direcao text;
          ALTER TABLE public.mensagens ADD COLUMN IF NOT EXISTS id_mensagem_whatsapp text;
          ALTER TABLE public.mensagens ADD COLUMN IF NOT EXISTS criado_em timestamptz default now();
          CREATE TABLE IF NOT EXISTS public.rascunhos (
            id uuid PRIMARY KEY,
            user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
            id_conversa uuid NOT NULL REFERENCES public.conversas(id) ON DELETE CASCADE,
            texto_sugerido text,
            status text,
            enviado_em timestamptz,
            criado_em timestamptz default now()
          );
          CREATE TABLE IF NOT EXISTS public.solicitacoes_followup (
            id uuid PRIMARY KEY,
            user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
            id_conversa uuid NOT NULL REFERENCES public.conversas(id) ON DELETE CASCADE,
            mensagem_sugerida text,
            motivo text,
            estagio_comercial text,
            tentativa integer default 1,
            status text,
            rejeicao_motivo text,
            erro_envio text,
            enviado_em timestamptz,
            criado_em timestamptz default now()
          );
          ALTER TABLE public.solicitacoes_followup ADD COLUMN IF NOT EXISTS rejeicao_motivo text;
          ALTER TABLE public.solicitacoes_followup ADD COLUMN IF NOT EXISTS erro_envio text;
        `);
        const sql28 = fs.readFileSync(path.join(RAIZ_VEZ, "banco/28_gateway_mensageria_multiplo.sql"), "utf8");
        await c.query(sql28);
      } finally {
        await c.end();
      }
      return dbUrl;
    })();
  }
  return dbM02BootstrapPromise;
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
  const databaseUrl = await resolverDatabaseUrlAtiva();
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
