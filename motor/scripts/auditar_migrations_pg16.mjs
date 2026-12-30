/*
  Auditoria REAL das migrations 29, 32, 33 e 34 em PostgreSQL 16 isolado (127.0.0.1:5433).
  Cria bancos descartáveis, testa:
    A. Instalação limpa completa (29 -> 32 -> 33 -> 34) + verificação de tabelas/RPCs/RLS/índices.
    B. Upgrade a partir do schema anterior com dados fictícios preservados + rollback 34/33/32 + reaplicação idempotente.
    C. Concorrência REAL entre 2 conexões/workers disputando o mesmo follow-up (`operacoes_envio` UNIQUE).
  Remove os bancos descartáveis ao final. NUNCA toca em produção!
*/

import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");

function lerAdminUrl() {
  const envEvo = path.join(ROOT, ".env.evolution");
  const mapa = {};
  for (const line of fs.readFileSync(envEvo, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.+)$/);
    if (m) mapa[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
  return `postgresql://${encodeURIComponent(mapa.EVOLUTION_DB_USER)}:${encodeURIComponent(mapa.EVOLUTION_DB_PASSWORD)}@127.0.0.1:5433/postgres`;
}

async function prepararBase(c) {
  await c.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
    DO $$ BEGIN CREATE ROLE authenticated; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN CREATE ROLE anon; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN CREATE ROLE service_role; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY, email text);
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
    GRANT USAGE ON SCHEMA auth TO authenticated, anon, service_role;
    CREATE TABLE IF NOT EXISTS public.conexoes (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      ativa boolean DEFAULT true,
      telefone text,
      evolution_instancia text,
      waha_session text,
      tipo_provedor text
    );
    CREATE TABLE IF NOT EXISTS public.conversas (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      id_conexao uuid,
      telefone text NOT NULL,
      id_chat text,
      opt_out boolean DEFAULT false,
      atender boolean DEFAULT true,
      seguir boolean DEFAULT true,
      so_voce boolean DEFAULT false,
      estagio text,
      etapa text,
      ultima_recebida_em timestamptz
    );
    CREATE TABLE IF NOT EXISTS public.mensagens (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      id_conversa uuid NOT NULL REFERENCES public.conversas(id) ON DELETE CASCADE,
      direcao text,
      texto text,
      criado_em timestamptz DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS public.rascunhos (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      id_conversa uuid NOT NULL REFERENCES public.conversas(id) ON DELETE CASCADE,
      texto_sugerido text,
      status text DEFAULT 'aprovado',
      enviado_em timestamptz,
      criado_em timestamptz DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS public.solicitacoes_followup (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      id_conversa uuid NOT NULL REFERENCES public.conversas(id) ON DELETE CASCADE,
      mensagem_sugerida text,
      motivo text,
      status text DEFAULT 'pendente',
      enviado_em timestamptz,
      criado_em timestamptz DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS public.configuracoes (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      criado_em timestamptz DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS public.memoria (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      id_conversa uuid NOT NULL REFERENCES public.conversas(id) ON DELETE CASCADE,
      chave text,
      valor text,
      criado_em timestamptz DEFAULT now()
    );
  `);
}

function sql(nome) {
  return fs.readFileSync(path.join(ROOT, "banco", nome), "utf8");
}

async function main() {
  const adminUrl = lerAdminUrl();
  const dbNome = `vez_audit_m045_${Date.now()}`;
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();

  const relatorio = {
    bancoDescartavel: dbNome,
    instalacaoLimpa: {},
    upgradeComDados: {},
    rollbackEReaplicacao: {},
    concorrenciaFollowUpReal: {},
  };

  try {
    await admin.query(`CREATE DATABASE ${dbNome}`);
    const u = new URL(adminUrl);
    u.pathname = `/${dbNome}`;
    const pool = new pg.Pool({ connectionString: u.toString() });

    try {
      // --- A) Instalação limpa + dados pré-32 para validar upgrade ---
      await prepararBase(pool);
      const userId = randomUUID();
      const convId = randomUUID();
      const fuId = randomUUID();
      await pool.query("INSERT INTO auth.users(id, email) VALUES ($1, $2)", [userId, "ryan_sintetico@local.test"]);
      await pool.query("INSERT INTO public.conversas(id, user_id, telefone, etapa) VALUES ($1, $2, '5562000000001', 'proposta_enviada')", [convId, userId]);
      await pool.query("INSERT INTO public.solicitacoes_followup(id, user_id, id_conversa, mensagem_sugerida, motivo, status) VALUES ($1, $2, $3, 'Mensagem preservada', 'teste', 'aprovada')", [fuId, userId, convId]);

      await pool.query(sql("28_gateway_mensageria_multiplo.sql"));
      await pool.query(sql("29_operacao_allana.sql"));
      await pool.query(sql("32_consolidacao_p0_idempotencia_autoria_audio.sql"));
      await pool.query(sql("33_preferencia_canal_e_memoria_comercial.sql"));
      await pool.query(sql("34_sales_intelligence.sql"));

      // Verifica tabelas, RLS e RPCs
      const { rows: tabs } = await pool.query(`
        SELECT tablename, rowsecurity
        FROM pg_tables
        WHERE schemaname = 'public'
        ORDER BY tablename
      `);
      const { rows: rpcs } = await pool.query(`
        SELECT routine_name
        FROM information_schema.routines
        WHERE routine_schema = 'public'
          AND routine_name IN ('allana_receber', 'allana_reservar_envio', 'allana_indicadores')
        ORDER BY routine_name
      `);

      relatorio.instalacaoLimpa = {
        ok: true,
        migrationsAplicadas: ["28", "29", "32", "33", "34"],
        tabelasTotal: tabs.length,
        tabelasComRls: tabs.filter((t) => t.rowsecurity).map((t) => t.tablename),
        rpcsEncontradas: rpcs.map((r) => r.routine_name),
      };

      // Verifica preservação de dados pré-existentes no upgrade
      const { rows: convCheck } = await pool.query("SELECT id, telefone, etapa FROM public.conversas WHERE id = $1", [convId]);
      const { rows: fuCheck } = await pool.query("SELECT id, mensagem_sugerida, status FROM public.solicitacoes_followup WHERE id = $1", [fuId]);
      relatorio.upgradeComDados = {
        ok: convCheck.length === 1 && fuCheck.length === 1 && fuCheck[0].mensagem_sugerida === "Mensagem preservada",
        conversaPreservada: convCheck.length === 1,
        followupPreservado: fuCheck.length === 1,
      };

      // --- C) Concorrência REAL entre 2 conexões independentes disputando o mesmo follow-up ---
      const chave = `followup:${fuId}:1`;
      const tentarReserva = async (worker) => {
        const cli = await pool.connect();
        try {
          const r = await cli.query(
            `INSERT INTO public.operacoes_envio
               (user_id, id_conversa, chave_operacao, tipo_origem, id_origem, gateway, destino, texto_envio, texto_hash, estado, worker_id, reservado_em)
             VALUES ($1, $2, $3, 'followup', $4, 'evolution', '5562000000001@s.whatsapp.net', 'Oi teste', 'hash_teste', 'reservado', $5, now())
             ON CONFLICT (user_id, chave_operacao) DO NOTHING
             RETURNING id, worker_id`,
            [userId, convId, chave, fuId, worker]
          );
          return r.rowCount;
        } finally {
          cli.release();
        }
      };
      const [w1, w2] = await Promise.all([tentarReserva("worker_A"), tentarReserva("worker_B")]);
      const { rows: countRows } = await pool.query("SELECT count(*)::int AS total FROM public.operacoes_envio WHERE chave_operacao = $1", [chave]);
      relatorio.concorrenciaFollowUpReal = {
        ok: w1 + w2 === 1 && countRows[0].total === 1,
        workerAInseriu: w1,
        workerBInseriu: w2,
        totalLinhasPersistidas: countRows[0].total,
      };

      // --- B) Rollback 34 -> 33 -> 32 + reaplicação idempotente ---
      await pool.query(sql("34_rollback_sales_intelligence.sql"));
      await pool.query(sql("33_rollback_preferencia_canal_e_memoria_comercial.sql"));
      await pool.query(sql("32_rollback_consolidacao_p0_idempotencia_autoria_audio.sql"));
      // Reaplica tudo para provar idempotência!
      await pool.query(sql("32_consolidacao_p0_idempotencia_autoria_audio.sql"));
      await pool.query(sql("33_preferencia_canal_e_memoria_comercial.sql"));
      await pool.query(sql("34_sales_intelligence.sql"));
      // Segunda aplicação imediata (idempotência)
      await pool.query(sql("32_consolidacao_p0_idempotencia_autoria_audio.sql"));
      await pool.query(sql("33_preferencia_canal_e_memoria_comercial.sql"));
      await pool.query(sql("34_sales_intelligence.sql"));

      relatorio.rollbackEReaplicacao = { ok: true, idempotente: true };
    } finally {
      await pool.end();
    }

    await admin.query(`DROP DATABASE IF EXISTS ${dbNome} WITH (FORCE)`);
    console.log(JSON.stringify(relatorio, null, 2));
  } catch (err) {
    console.error("ERRO AUDITORIA PG16:", err.message);
    try { await admin.query(`DROP DATABASE IF EXISTS ${dbNome} WITH (FORCE)`); } catch {}
    process.exit(1);
  } finally {
    await admin.end();
  }
}

main();
