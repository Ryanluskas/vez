import test, { describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(__dirname, "../..");
const BANCO = path.join(RAIZ, "banco");

function lerCredenciaisPostgresLocal() {
  if (process.env.VEZ_TEST_PG_ADMIN_URL) {
    return { adminUrl: process.env.VEZ_TEST_PG_ADMIN_URL, fonte: "VEZ_TEST_PG_ADMIN_URL" };
  }
  const envEvo = path.join(RAIZ, ".env.evolution");
  if (!fs.existsSync(envEvo)) return null;
  const mapa = {};
  for (const line of fs.readFileSync(envEvo, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.+)$/);
    if (m) mapa[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
  if (!mapa.EVOLUTION_DB_USER || !mapa.EVOLUTION_DB_PASSWORD) return null;
  const user = encodeURIComponent(mapa.EVOLUTION_DB_USER);
  const pass = encodeURIComponent(mapa.EVOLUTION_DB_PASSWORD);
  return {
    adminUrl: `postgresql://${user}:${pass}@127.0.0.1:5433/postgres`,
    fonte: "docker_local_5433",
  };
}

const DB_DESCARTAVEL = "vez_teste_p0_isolado";
const creds = lerCredenciaisPostgresLocal();

describe("Auditoria Corretiva P0 — Concorrência Real em PostgreSQL 16 Descartável", { skip: !creds }, () => {
  let pool;
  let adminClient;
  let dbUrlTeste;

  const DONO = "11111111-1111-4111-8111-111111111111";
  const OUTRO = "22222222-2222-4222-8222-222222222222";
  const CONEXAO_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const CONVERSA_1 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const CONVERSA_2 = "cccccccc-cccc-4ccc-8ccc-ccccccccccc2";
  const MSG_AUTH_1 = "99999999-9999-4999-8999-999999999991";
  const REQ_1 = "dddddddd-dddd-4ddd-8ddd-ddddddddddd1";
  const REQ_2 = "dddddddd-dddd-4ddd-8ddd-ddddddddddd2";
  const REQ_3 = "dddddddd-dddd-4ddd-8ddd-ddddddddddd3";
  const GRUPO = "120363000000000001@g.us";

  before(async () => {
    adminClient = new pg.Client({ connectionString: creds.adminUrl });
    await adminClient.connect();
    await adminClient.query(`
      select pg_terminate_backend(pid)
      from pg_stat_activity
      where datname = $1 and pid <> pg_backend_pid()
    `, [DB_DESCARTAVEL]);
    await adminClient.query(`drop database if exists ${DB_DESCARTAVEL}`);
    await adminClient.query(`create database ${DB_DESCARTAVEL}`);

    const u = new URL(creds.adminUrl);
    u.pathname = `/${DB_DESCARTAVEL}`;
    dbUrlTeste = u.toString();
    pool = new pg.Pool({ connectionString: dbUrlTeste, max: 8 });

    // Schema base mínimo compatível com Supabase
    await pool.query(`
      create extension if not exists pgcrypto;
      do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
      do $$ begin create role anon; exception when duplicate_object then null; end $$;
      create schema if not exists auth;
      create table if not exists auth.users(id uuid primary key);
      create or replace function auth.uid() returns uuid language sql stable as
        'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
      grant usage on schema auth to authenticated, anon;

      create table if not exists public.conexoes(
        id uuid primary key,
        user_id uuid not null references auth.users(id) on delete cascade,
        ativa boolean default true,
        telefone text,
        evolution_instancia text,
        tipo_provedor text default 'evolution'
      );
      create table if not exists public.conversas(
        id uuid primary key,
        user_id uuid not null references auth.users(id) on delete cascade,
        id_conexao uuid references public.conexoes(id),
        telefone text not null,
        id_chat text,
        opt_out boolean not null default false,
        atender boolean not null default true,
        seguir boolean not null default true,
        so_voce boolean not null default false,
        estagio text default 'aguardando_bot',
        etapa text default 'novo_contato'
      );
      create table if not exists public.mensagens(
        id uuid primary key,
        user_id uuid not null references auth.users(id) on delete cascade,
        id_conversa uuid not null references public.conversas(id) on delete cascade,
        direcao text not null,
        texto text default '',
        criado_em timestamptz not null default now()
      );
      create table if not exists public.rascunhos(
        id uuid primary key default gen_random_uuid(),
        user_id uuid not null references auth.users(id) on delete cascade,
        id_conversa uuid not null references public.conversas(id) on delete cascade,
        status text not null default 'pendente',
        enviado_em timestamptz,
        criado_em timestamptz not null default now()
      );
      create table if not exists public.solicitacoes_followup(
        id uuid primary key default gen_random_uuid(),
        user_id uuid not null references auth.users(id) on delete cascade,
        id_conversa uuid not null references public.conversas(id) on delete cascade,
        status text not null default 'pendente',
        enviado_em timestamptz,
        criado_em timestamptz not null default now()
      );
      create table if not exists public.config_ia(
        id uuid primary key default gen_random_uuid(),
        provedor_primario text default 'gemini',
        provedor_secundario text default 'ollama'
      );
      create table if not exists public.listas(
        id uuid primary key default gen_random_uuid(),
        user_id uuid not null references auth.users(id) on delete cascade,
        nome text
      );
    `);

    for (const mig of [
      "28_gateway_mensageria_multiplo.sql",
      "29_operacao_allana.sql",
      "30_listas_campanhas_fluxo_comercial.sql",
      "32_consolidacao_p0_idempotencia_autoria_audio.sql",
    ]) {
      const sql = fs.readFileSync(path.join(BANCO, mig), "utf8");
      await pool.query(sql);
    }

    // Reexecução da Migration 32 confirma idempotência
    await pool.query(fs.readFileSync(path.join(BANCO, "32_consolidacao_p0_idempotencia_autoria_audio.sql"), "utf8"));

    await pool.query("insert into auth.users(id) values ($1), ($2)", [DONO, OUTRO]);
    await pool.query("insert into public.conexoes(id, user_id, ativa, telefone, evolution_instancia, tipo_provedor) values ($1,$2,true,'5511900009001','inst_a','evolution')", [CONEXAO_1, DONO]);
    await pool.query("insert into public.conversas(id, user_id, id_conexao, telefone, id_chat, opt_out) values ($1,$2,$3,'5511900001001','5511900001001@s.whatsapp.net',false)", [CONVERSA_1, DONO, CONEXAO_1]);
    await pool.query("insert into public.conversas(id, user_id, id_conexao, telefone, id_chat, opt_out) values ($1,$2,$3,'5511900001002','5511900001002@s.whatsapp.net',true)", [CONVERSA_2, DONO, CONEXAO_1]);
    await pool.query("insert into public.mensagens(id, user_id, id_conversa, direcao, texto) values ($1,$2,$3,'recebida','autorizo')", [MSG_AUTH_1, DONO, CONVERSA_1]);
    await pool.query(`
      insert into public.allana_solicitacoes(
        request_id, user_id, cliente_id, conversa_id, instancia_origem, telefone_origem,
        grupo_jid, status, nome, cpf, cidade, convenio, texto_pedido, autorizacao_id
      ) values
        ($1,$2,'5511900001001',$3,$4,'5511900009001',$5,'aguardando_envio','Cliente Um','529.982.247-25','Goiania','INSS','CLIENTE UM\n529.982.247-25\nGoiania',$6),
        ($7,$2,'5511900001001',$3,$4,'5511900009001',$5,'aguardando_envio','Cliente Dois','111.444.777-35','Goiania','INSS','CLIENTE DOIS\n111.444.777-35\nGoiania',$6),
        ($8,$2,'5511900001002',$9,$4,'5511900009001',$5,'aguardando_envio','Cliente OptOut','123.456.789-09','Goiania','INSS','CLIENTE OPTOUT\n123.456.789-09\nGoiania',$6)
    `.replace("$7", "$7"), [REQ_1, DONO, CONVERSA_1, CONEXAO_1, GRUPO, MSG_AUTH_1, REQ_2, REQ_3, CONVERSA_2]).catch(async () => {
      // Unique ativa por CPF/telefone em allana_solicitacoes: cria com telefones distintos
      await pool.query(`
        insert into public.allana_solicitacoes(
          request_id, user_id, cliente_id, conversa_id, instancia_origem, telefone_origem,
          grupo_jid, status, nome, cpf, cidade, convenio, texto_pedido, autorizacao_id
        ) values
          ($1,$2,'5511900001001',$3,$4,'5511900009001',$5,'aguardando_envio','Cliente Um','529.982.247-25','Goiania','INSS','CLIENTE UM\n529.982.247-25\nGoiania',$6),
          ($7,$2,'5511900001003',$3,$4,'5511900009001',$5,'aguardando_envio','Cliente Tres','111.444.777-35','Goiania','INSS','CLIENTE TRES\n111.444.777-35\nGoiania',$6),
          ($8,$2,'5511900001002',$9,$4,'5511900009001',$5,'aguardando_envio','Cliente OptOut','123.456.789-09','Goiania','INSS','CLIENTE OPTOUT\n123.456.789-09\nGoiania',$6)
      `, [REQ_1, DONO, CONVERSA_1, CONEXAO_1, GRUPO, MSG_AUTH_1, REQ_2, REQ_3, CONVERSA_2]);
    });
  });

  after(async () => {
    if (pool) await pool.end();
    if (adminClient) {
      await adminClient.query(`
        select pg_terminate_backend(pid)
        from pg_stat_activity
        where datname = $1 and pid <> pg_backend_pid()
      `, [DB_DESCARTAVEL]);
      await adminClient.query(`drop database if exists ${DB_DESCARTAVEL}`);
      await adminClient.end();
    }
  });

  async function como(uid, fn) {
    const c = await pool.connect();
    try {
      await c.query("begin");
      await c.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
      const r = await fn(c);
      await c.query("commit");
      return r;
    } catch (e) {
      await c.query("rollback");
      throw e;
    } finally {
      c.release();
    }
  }

  test("1. Dois workers disputando allana_reservar_envio simultaneamente -> exatamente 1 vence", async () => {
    const [r1, r2] = await Promise.all([
      como(DONO, async (c) => (await c.query("select public.allana_reservar_envio($1, 'worker_1', 'corr_1', 60) as res", [REQ_1])).rows[0].res),
      como(DONO, async (c) => (await c.query("select public.allana_reservar_envio($1, 'worker_2', 'corr_2', 60) as res", [REQ_1])).rows[0].res),
    ]);
    const permitidos = [r1, r2].filter((r) => r.permitido === true);
    assert.equal(permitidos.length, 1, `Esperado exatamente 1 vencedor: r1=${JSON.stringify(r1)} r2=${JSON.stringify(r2)}`);

    // Fencing token divergente não pode atualizar estado
    const inv = await como(DONO, async (c) =>
      (await c.query("select public.allana_atualizar_despacho($1, 'worker_intruso', 'enviando', null, null, null) as res", [REQ_1])).rows[0].res
    );
    assert.equal(inv.ok, false);
    assert.equal(inv.motivo, "fencing_token_divergente");
  });

  test("2. Reserva expirada em 'enviando' converte para resultado_incerto e NUNCA reenvia", async () => {
    const r = await como(DONO, async (c) => (await c.query("select public.allana_reservar_envio($1, 'worker_old', 'corr_old', 60) as res", [REQ_2])).rows[0].res);
    assert.equal(r.permitido, true);
    await como(DONO, async (c) => c.query("select public.allana_atualizar_despacho($1, 'worker_old', 'enviando', null, null, null)", [REQ_2]));
    // Expira a lease manualmente
    await pool.query("update public.allana_solicitacoes set despacho_reservado_em = now() - interval '5 minutes' where request_id = $1", [REQ_2]);

    const aposRestart = await como(DONO, async (c) => (await c.query("select public.allana_reservar_envio($1, 'worker_new', 'corr_new', 60) as res", [REQ_2])).rows[0].res);
    assert.equal(aposRestart.permitido, false);
    assert.equal(aposRestart.estado, "resultado_incerto");
    assert.equal(aposRestart.resultado_incerto, true);
  });

  test("3. Opt-out global impede reserva atômica da Allana", async () => {
    const r = await como(DONO, async (c) => (await c.query("select public.allana_reservar_envio($1, 'worker_1', 'corr_3', 60) as res", [REQ_3])).rows[0].res);
    assert.equal(r.permitido, false);
    assert.equal(r.motivo, "opt_out_global");
    assert.equal(r.estado, "cancelado");
  });

  test("4. Índice UNIQUE parcial impede dois áudios concorrentes para a mesma mensagem de entrada", async () => {
    const msgEntrada = `IN_${randomUUID()}`;
    const inserirAudio = (sufixo) =>
      pool.query(
        `insert into public.operacoes_envio(
          user_id, id_conversa, chave_operacao, tipo_origem, id_origem, gateway,
          id_conexao, destino, texto_hash, estado, tipo_mensagem, origem_autoria, id_mensagem_entrada
        ) values ($1,$2,$3,'audio',$4,'evolution',$5,'5511900001001@s.whatsapp.net','hash','reservado','audio','VEZ_AUTOMATICO',$6)`,
        [DONO, CONVERSA_1, `audio:${sufixo}`, sufixo, CONEXAO_1, msgEntrada]
      );

    const resultados = await Promise.allSettled([inserirAudio(randomUUID()), inserirAudio(randomUUID())]);
    const ok = resultados.filter((r) => r.status === "fulfilled");
    const falhas = resultados.filter((r) => r.status === "rejected" && r.reason?.code === "23505");
    assert.equal(ok.length, 1);
    assert.equal(falhas.length, 1);
  });

  test("5. RPC operacoes_envio_consultar_autoria isola tenant e correlaciona ID/instância", async () => {
    const msgExt = `EXT_${randomUUID()}`;
    await pool.query(
      `insert into public.operacoes_envio(
        user_id, id_conversa, chave_operacao, tipo_origem, id_origem, gateway,
        id_conexao, destino, texto_hash, estado, tipo_mensagem, origem_autoria, id_mensagem_externo
      ) values ($1,$2,$3,'rascunho','r1','evolution',$4,'5511900001001@s.whatsapp.net','h1','confirmado','texto','VEZ_APROVADO',$5)`,
      [DONO, CONVERSA_1, `rascunho:${randomUUID()}`, CONEXAO_1, msgExt]
    );

    const donoRes = await como(DONO, async (c) =>
      (await c.query("select public.operacoes_envio_consultar_autoria($1, $2, null) as res", [msgExt, CONEXAO_1])).rows[0].res
    );
    assert.equal(donoRes.encontrado, true);
    assert.equal(donoRes.origem_autoria, "VEZ_APROVADO");

    const outroRes = await como(OUTRO, async (c) =>
      (await c.query("select public.operacoes_envio_consultar_autoria($1, $2, null) as res", [msgExt, CONEXAO_1])).rows[0].res
    );
    assert.equal(outroRes.encontrado, false);
  });

  test("6. Rollback da Migration 32 executa limpo e preserva tabelas base", async () => {
    const rollback = fs.readFileSync(path.join(BANCO, "32_rollback_consolidacao_p0_idempotencia_autoria_audio.sql"), "utf8");
    await pool.query(rollback);
    const { rows } = await pool.query("select count(*)::int as n from public.allana_solicitacoes");
    assert.equal(rows[0].n, 3);
    // Reaplica 32 novamente para comprovar ida e volta
    await pool.query(fs.readFileSync(path.join(BANCO, "32_consolidacao_p0_idempotencia_autoria_audio.sql"), "utf8"));
  });
});
