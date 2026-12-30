import test, { describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(__dirname, "../..");
const BANCO = path.join(RAIZ, "banco");

function lerAdminUrl() {
  if (process.env.VEZ_TEST_PG_ADMIN_URL) return process.env.VEZ_TEST_PG_ADMIN_URL;
  const envEvo = path.join(RAIZ, ".env.evolution");
  if (!fs.existsSync(envEvo)) return null;
  const mapa = {};
  for (const line of fs.readFileSync(envEvo, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.+)$/);
    if (m) mapa[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
  if (!mapa.EVOLUTION_DB_USER || !mapa.EVOLUTION_DB_PASSWORD) return null;
  return `postgresql://${encodeURIComponent(mapa.EVOLUTION_DB_USER)}:${encodeURIComponent(mapa.EVOLUTION_DB_PASSWORD)}@127.0.0.1:5433/postgres`;
}

const adminUrl = lerAdminUrl();
const DB_TEMP = "vez_teste_m04_migrations";

describe("Missão 04 — Validação Migrations 32 e 33 + Rollbacks em PostgreSQL 16 Descartável", { skip: !adminUrl }, () => {
  let admin;
  let pool;

  before(async () => {
    admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`, [DB_TEMP]);
    await admin.query(`DROP DATABASE IF EXISTS ${DB_TEMP}`);
    await admin.query(`CREATE DATABASE ${DB_TEMP}`);

    const u = new URL(adminUrl);
    u.pathname = `/${DB_TEMP}`;
    pool = new pg.Pool({ connectionString: u.toString(), max: 4 });

    await pool.query(`
      CREATE EXTENSION IF NOT EXISTS pgcrypto;
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT null::uuid $$;
      CREATE TABLE public.conversas (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        telefone text NOT NULL,
        opt_out boolean NOT NULL DEFAULT false,
        atender boolean NOT NULL DEFAULT true,
        so_voce boolean NOT NULL DEFAULT false,
        estagio text
      );
      CREATE TABLE public.memoria (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        id_conversa uuid NOT NULL REFERENCES public.conversas(id) ON DELETE CASCADE,
        perguntado jsonb NOT NULL DEFAULT '{}'::jsonb
      );
      CREATE TABLE public.operacoes_envio (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        id_conversa uuid NOT NULL REFERENCES public.conversas(id) ON DELETE CASCADE,
        chave_operacao text NOT NULL,
        tipo_origem text NOT NULL CHECK (tipo_origem IN ('rascunho','followup')),
        id_origem text NOT NULL,
        gateway text,
        destino text,
        texto_envio text,
        texto_hash text,
        estado text NOT NULL CHECK (estado IN ('pendente','reservado','enviando','confirmado','resultado_incerto','reconciliado','falhou_definitivamente')),
        worker_id text,
        id_mensagem_externo text,
        tentativas integer NOT NULL DEFAULT 0,
        ultimo_erro text,
        reservado_em timestamptz,
        enviando_em timestamptz,
        confirmado_em timestamptz,
        atualizado_em timestamptz NOT NULL DEFAULT now(),
        UNIQUE (user_id, chave_operacao)
      );
      CREATE TABLE public.allana_solicitacoes (
        request_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        cliente_id text,
        conversa_id uuid REFERENCES public.conversas(id) ON DELETE CASCADE,
        status text NOT NULL DEFAULT 'aguardando_envio',
        mensagem_solicitacao_id text,
        data_solicitacao timestamptz NOT NULL DEFAULT now()
      );
    `);
  });

  after(async () => {
    if (pool) await pool.end();
    if (admin) {
      await admin.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`, [DB_TEMP]);
      await admin.query(`DROP DATABASE IF EXISTS ${DB_TEMP}`);
      await admin.end();
    }
  });

  test("aplica Migrations 32 e 33, valida idempotência, constraints e executa Rollbacks 33 e 32", async () => {
    const m32 = fs.readFileSync(path.join(BANCO, "32_consolidacao_p0_idempotencia_autoria_audio.sql"), "utf8");
    const r32 = fs.readFileSync(path.join(BANCO, "32_rollback_consolidacao_p0_idempotencia_autoria_audio.sql"), "utf8");
    const m33 = fs.readFileSync(path.join(BANCO, "33_preferencia_canal_e_memoria_comercial.sql"), "utf8");
    const r33 = fs.readFileSync(path.join(BANCO, "33_rollback_preferencia_canal_e_memoria_comercial.sql"), "utf8");

    // Aplicação + reaplicação idempotente
    await pool.query(m32);
    await pool.query(m32);
    await pool.query(m33);
    await pool.query(m33);

    const uid = "11111111-1111-4111-8111-111111111111";
    await pool.query("INSERT INTO auth.users(id, email) VALUES ($1, 't@vez.local')", [uid]);
    const conv = await pool.query(
      "INSERT INTO public.conversas(user_id, telefone, preferencia_canal) VALUES ($1, '5511900001111', 'texto') RETURNING id, preferencia_canal",
      [uid]
    );
    assert.equal(conv.rows[0].preferencia_canal, "texto");

    // Constraint CHECK impede valor inválido em preferencia_canal
    await assert.rejects(
      () => pool.query("INSERT INTO public.conversas(user_id, telefone, preferencia_canal) VALUES ($1, '5511900002222', 'pombo_correio')", [uid]),
      (err) => err.code === "23514"
    );

    // JSONB memoria_comercial grava e lê corretamente
    const memJson = { objetivo_declarado: "reducao_taxa", preferencia_comunicacao: "texto", duvidas_respondidas: ["seguranca"] };
    const mem = await pool.query(
      "INSERT INTO public.memoria(user_id, id_conversa, memoria_comercial) VALUES ($1, $2, $3::jsonb) RETURNING memoria_comercial",
      [uid, conv.rows[0].id, JSON.stringify(memJson)]
    );
    assert.deepEqual(mem.rows[0].memoria_comercial, memJson);

    // Rollbacks limpos na ordem reversa (33 -> 32)
    await pool.query(r33);
    const cols33 = await pool.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='conversas' AND column_name='preferencia_canal'"
    );
    assert.equal(cols33.rowCount, 0);

    await pool.query(r32);
    const baseOk = await pool.query("SELECT count(*)::int AS n FROM public.conversas");
    assert.equal(baseOk.rows[0].n, 1, "Rollback não pode apagar dados base da tabela conversas");
  });
});
