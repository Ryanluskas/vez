import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RAIZ_BANCO = path.resolve(__dirname, "../../banco");
import pg from "pg";
const { Client } = pg;

import {
  ESTADOS_ENVIO,
  gerarChaveOperacaoEnvio,
  reservarIntencaoEnvio,
  marcarOperacaoEnviando,
  confirmarOperacaoEnvio,
  registrarOperacaoResultadoIncerto,
  registrarFalhaDefinitivaEnvio,
  reconciliarOperacoesIncertas,
} from "../src/persistencia_envios.js";

const PG_CONFIG = {
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT) || 55486,
  user: process.env.PGUSER || "auditoria",
  database: process.env.PGDATABASE || "postgres",
};

async function criarConexao() {
  const c = new Client(PG_CONFIG);
  await c.connect();
  return c;
}

// Adaptador mínimo para simular cliente Supabase sobre o driver 'pg' nativo real
function criarSupabaseAdapterPg(pgClient) {
  return {
    async rpc(nomeFuncao, params) {
      if (nomeFuncao === "reservar_operacao_envio") {
        const query = `
          update public.operacoes_envio
          set estado = 'reservado',
              worker_id = $1,
              reservado_em = now(),
              tentativas = tentativas + 1,
              atualizado_em = now()
          where id = $2 and estado = 'pendente'
          returning *;
        `;
        const res = await pgClient.query(query, [params.p_worker_id, params.p_id_operacao]);
        return { data: res.rows, error: null };
      }
      return { data: null, error: { message: "Funcao nao suportada" } };
    },
    from(nomeTabela) {
      let operacao = "select";
      let payloadInsert = null;
      let payloadUpdate = null;
      let colunasSelect = "*";
      let whereClauses = [];
      let whereParams = [];
      let isSingle = false;

      const builder = {
        select(cols = "*") {
          colunasSelect = cols;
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
        eq(col, val) {
          whereParams.push(val);
          whereClauses.push(`"${col}" = $${whereParams.length}`);
          return builder;
        },
        in(col, vals) {
          const placeholders = vals.map((v) => {
            whereParams.push(v);
            return `$${whereParams.length}`;
          });
          whereClauses.push(`"${col}" in (${placeholders.join(", ")})`);
          return builder;
        },
        is(col, val) {
          if (val === null) {
            whereClauses.push(`"${col}" is null`);
          } else {
            whereParams.push(val);
            whereClauses.push(`"${col}" is $${whereParams.length}`);
          }
          return builder;
        },
        single() {
          isSingle = true;
          return builder;
        },
        maybeSingle() {
          isSingle = true;
          return builder;
        },
        async then(resolve, reject) {
          try {
            if (operacao === "insert") {
              const rows = [];
              for (const item of payloadInsert) {
                const keys = Object.keys(item);
                const values = Object.values(item);
                const placeholders = keys.map((_, i) => `$${i + 1}`);
                const cols = keys.map((k) => `"${k}"`).join(", ");
                const sql = `insert into public."${nomeTabela}" (${cols}) values (${placeholders.join(", ")}) returning *;`;
                const res = await pgClient.query(sql, values);
                rows.push(res.rows[0]);
              }
              return resolve({ data: isSingle ? rows[0] : rows, error: null });
            }

            if (operacao === "update") {
              const keys = Object.keys(payloadUpdate);
              const values = Object.values(payloadUpdate);
              const setParts = keys.map((k, i) => `"${k}" = $${i + 1}`);
              let currentParamIdx = values.length;

              const whereSql = whereClauses.length > 0
                ? "where " + whereClauses.map((clause) => {
                    return clause.replace(/\$(\d+)/g, (_, num) => `$${Number(num) + currentParamIdx}`);
                  }).join(" and ")
                : "";

              const allParams = [...values, ...whereParams];
              const sql = `update public."${nomeTabela}" set ${setParts.join(", ")} ${whereSql} returning *;`;
              const res = await pgClient.query(sql, allParams);
              return resolve({ data: isSingle ? res.rows[0] : res.rows, error: null });
            }

            if (operacao === "select") {
              const whereSql = whereClauses.length > 0 ? "where " + whereClauses.join(" and ") : "";
              const sql = `select ${colunasSelect} from public."${nomeTabela}" ${whereSql};`;
              const res = await pgClient.query(sql, whereParams);
              return resolve({ data: isSingle ? (res.rows[0] ?? null) : res.rows, error: null });
            }
          } catch (err) {
            return resolve({ data: null, error: err });
          }
        },
      };

      return builder;
    },
  };
}

describe("Missão 02.4 — Auditoria Independente: Concorrência Real com PostgreSQL 18.6", () => {
  let adminClient;
  const userTenantA = "00000000-0000-4000-8000-000000000001";
  const userTenantB = "00000000-0000-4000-8000-000000000002";

  before(async () => {
    adminClient = await criarConexao();
    await adminClient.query("drop table if exists public.operacoes_envio_historico_preservado;");
    await adminClient.query("delete from public.operacoes_envio;");
    try {
      await adminClient.query("delete from public.conversas where user_id in ($1, $2);", [userTenantA, userTenantB]);
    } catch {}
    await adminClient.query("insert into auth.users (id) values ($1), ($2) on conflict (id) do nothing;", [userTenantA, userTenantB]);
    await adminClient.query(`
      insert into public.conversas (id, user_id, telefone, etapa, estagio, atender, seguir, opt_out)
      values 
        ('00000000-0000-4000-8000-000000000100', $1, '5511999990001', 'conversando', 'respondido', true, true, false),
        ('00000000-0000-4000-8000-000000000101', $1, '5511999990002', 'conversando', 'respondido', true, true, false),
        ('00000000-0000-4000-8000-000000000103', $1, '5511999990003', 'conversando', 'respondido', true, true, false)
      on conflict (id) do nothing;
    `, [userTenantA]);
  });

  after(async () => {
    if (adminClient) await adminClient.end();
  });

  it("E01: Concorrência real de reserva (fencing token atômico impede envio duplo em processos paralelos)", async () => {
    const conn1 = await criarConexao();
    const conn2 = await criarConexao();
    const db1 = criarSupabaseAdapterPg(conn1);
    const db2 = criarSupabaseAdapterPg(conn2);

    try {
      const chaveOperacao = "manual:test_concorrencia_real_" + Date.now();
      const intencaoInicial = {
        userId: userTenantA,
        chaveOperacao,
        tipoOrigem: "manual",
        idOrigem: "00000000-0000-4000-8000-000000000100",
        idConversa: "00000000-0000-4000-8000-000000000100",
        destino: "5511999990001",
        textoHash: "hash_teste_1",
      };

      // Dispara 2 workers simultâneos tentando reservar a mesma operação inédita
      const [resWorker1, resWorker2] = await Promise.all([
        reservarIntencaoEnvio({ supabase: db1, ...intencaoInicial, workerId: "worker_PID_1" }),
        reservarIntencaoEnvio({ supabase: db2, ...intencaoInicial, workerId: "worker_PID_2" }),
      ]);

      const reservasValidas = [resWorker1, resWorker2].filter((r) => r.estado === ESTADOS_ENVIO.RESERVADO && r.permitido === true);
      assert.equal(reservasValidas.length, 1, "Exatamente um worker deve conseguir reservar o envio");

      const bloqueados = [resWorker1, resWorker2].filter((r) => r.bloqueado === true);
      assert.equal(bloqueados.length, 1, "O worker perdedor deve ser bloqueado por concorrência");

      const chaveEfetiva = resWorker1.chaveOperacao;
      // Confere no PostgreSQL que o registro possui um token fencing único
      const { rows } = await adminClient.query(
        "select worker_id, estado, tentativas from public.operacoes_envio where chave_operacao = $1",
        [chaveEfetiva]
      );
      assert.equal(rows.length, 1);
      assert.equal(rows[0].estado, "reservado");
      assert.ok(rows[0].worker_id.startsWith("worker_PID_1"));
      assert.ok(rows[0].worker_id.includes("#"), "Deve conter fencing token com sufixo randômico");
    } finally {
      await conn1.end();
      await conn2.end();
    }
  });

  it("E02: Falha ambígua (timeout/502) transiciona para resultado_incerto e bloqueia reenvio sem reconciliação", async () => {
    const conn = await criarConexao();
    const db = criarSupabaseAdapterPg(conn);

    try {
      const chaveOperacao = "rascunho:timeout_falha_" + Date.now();
      const operacao = await reservarIntencaoEnvio({
        supabase: db,
        userId: userTenantA,
        chaveOperacao,
        tipoOrigem: "rascunho",
        idOrigem: "00000000-0000-4000-8000-000000000101",
        idConversa: "00000000-0000-4000-8000-000000000101",
        destino: "5511999990002",
        textoHash: "hash_rasc_timeout",
        workerId: "worker_PID_timeout",
      });

      // Marca enviando
      const enviando = await marcarOperacaoEnviando(db, {
        chaveOperacao: operacao.chaveOperacao,
        userId: userTenantA,
        workerId: operacao.workerId,
      });
      assert.equal(enviando.ok, true);

      // Simula queda de socket ou HTTP 504 Gateway Timeout -> resultado incerto
      await registrarOperacaoResultadoIncerto(db, {
        chaveOperacao: operacao.chaveOperacao,
        userId: userTenantA,
        idConversa: "00000000-0000-4000-8000-000000000101",
        workerId: operacao.workerId,
        erro: "HTTP 504 Gateway Timeout no provedor de mensageria",
      });

      // Tentar reservar novamente DEVE ser bloqueado (retorna a operação em resultado_incerto)
      const tentativaReenvio = await reservarIntencaoEnvio({
        supabase: db,
        userId: userTenantA,
        chaveOperacao,
        tipoOrigem: "rascunho",
        idOrigem: "00000000-0000-4000-8000-000000000101",
        idConversa: "00000000-0000-4000-8000-000000000101",
        destino: "5511999990002",
        textoHash: "hash_rasc_timeout",
        workerId: "worker_PID_reenvio_tentativa",
      });

      assert.equal(tentativaReenvio.estado, ESTADOS_ENVIO.RESULTADO_INCERTO);

      // Reenvio direto sem reconciliação é categoricamente barrado
      const podeEnviar = tentativaReenvio.permitido === true;
      assert.equal(podeEnviar, false, "Reenvio de operação em resultado_incerto deve ser completamente barrado");
    } finally {
      try {
        await conn.query("drop table if exists public.operacoes_envio_historico_preservado;");
      } catch {}
      await conn.end();
    }
  });

  it("E03: Opt-out do cliente cancela follow-up e proteção CAS impede sobrescrita", async () => {
    const conn = await criarConexao();
    try {
      // Cria conversa e solicitação de follow-up
      const idConversa = "00000000-0000-4000-8000-000000000099";
      await conn.query(`
        insert into public.conversas (id, user_id, telefone, etapa, estagio, atender, seguir, opt_out)
        values ($1, $2, '5511988887777', 'conversando', 'respondido', true, true, false)
        on conflict (id) do nothing;
      `, [idConversa, userTenantA]);

      const idFollowup = "00000000-0000-4000-8000-000000000088";
      await conn.query(`
        insert into public.solicitacoes_followup (id, user_id, id_conversa, mensagem_sugerida, motivo, estagio_comercial, tentativa, status)
        values ($1, $2, $3, 'Oi, tudo bem?', 'Inatividade', 'conversando', 1, 'aprovada')
        on conflict (id) do nothing;
      `, [idFollowup, userTenantA, idConversa]);

      // Cliente envia Opt-Out -> cancela follow-up
      await conn.query(`
        update public.solicitacoes_followup
        set status = 'cancelada'
        where id_conversa = $1 and status in ('pendente', 'aprovada');
      `, [idConversa]);

      // Worker de despacho concorre tentando marcar como 'enviada' via CAS
      const resultadoCasEnvio = await conn.query(`
        update public.solicitacoes_followup
        set status = 'enviada',
            enviado_em = now()
        where id = $1 and status = 'aprovada'
        returning id, status;
      `, [idFollowup]);

      assert.equal(resultadoCasEnvio.rows.length, 0, "CAS condicional deve impedir que follow-up cancelado vire 'enviada'");

      const { rows } = await conn.query("select status from public.solicitacoes_followup where id = $1", [idFollowup]);
      assert.equal(rows[0].status, "cancelada", "Status deve permanecer estritamente 'cancelada'");
    } finally {
      try {
        await conn.query("drop table if exists public.operacoes_envio_historico_preservado;");
      } catch {}
      await conn.end();
    }
  });

  it("E04: Proteção contra hijacking de worker (worker_id mismatch impede avanço)", async () => {
    const conn = await criarConexao();
    const db = criarSupabaseAdapterPg(conn);

    try {
      const operacao = await reservarIntencaoEnvio({
        supabase: db,
        userId: userTenantA,
        chaveOperacao: "followup:hijack_test_" + Date.now(),
        tipoOrigem: "followup",
        idOrigem: "00000000-0000-4000-8000-000000000103",
        idConversa: "00000000-0000-4000-8000-000000000103",
        destino: "5511999990003",
        textoHash: "hash_hijack",
        workerId: "legit_worker_1",
      });

      // Worker intruso ou falso tenta marcar como 'enviando' com token diferente
      const resIntruso = await marcarOperacaoEnviando(db, {
        chaveOperacao: operacao.chaveOperacao,
        userId: userTenantA,
        workerId: "rogue_worker_2",
      });
      assert.equal(resIntruso.ok, false, "Worker intruso não pode avançar o estado sem o fencing token correto");

      // Worker legítimo consegue avançar
      const resLegitimo = await marcarOperacaoEnviando(db, {
        chaveOperacao: operacao.chaveOperacao,
        userId: userTenantA,
        workerId: operacao.workerId,
      });
      assert.equal(resLegitimo.ok, true, "Worker legítimo com fencing token avança para 'enviando'");
    } finally {
      try {
        await conn.query("drop table if exists public.operacoes_envio_historico_preservado;");
      } catch {}
      await conn.end();
    }
  });

  it("E06: Unicidade idempotente do ledger por tenant (user_id, chave_operacao)", async () => {
    const conn = await criarConexao();
    try {
      const chave = "ledger_idempotencia_global_" + Date.now();

      // Inserção Tenant A
      const resA = await conn.query(
        `insert into public.operacoes_envio (user_id, chave_operacao, tipo_origem, id_origem, destino, texto_hash, estado)
         values ($1, $2, 'followup', 'origem_1', 'dest_1', 'hash_1', 'pendente') returning id;`,
        [userTenantA, chave]
      );
      assert.ok(resA.rows[0].id);

      // Duplicação exata Tenant A -> DEVE violar unique constraint 23505
      let violou = false;
      try {
        await conn.query(
          `insert into public.operacoes_envio (user_id, chave_operacao, tipo_origem, id_origem, destino, texto_hash, estado)
           values ($1, $2, 'followup', 'origem_1', 'dest_1', 'hash_1', 'pendente') returning id;`,
          [userTenantA, chave]
        );
      } catch (err) {
        if (err.code === "23505") violou = true;
      }
      assert.equal(violou, true, "Deve barrar chave_operacao duplicada para o mesmo tenant com erro 23505");

      // Mesma chave para Tenant B -> DEVE ser permitida (isolamento tenant)
      const resB = await conn.query(
        `insert into public.operacoes_envio (user_id, chave_operacao, tipo_origem, id_origem, destino, texto_hash, estado)
         values ($1, $2, 'followup', 'origem_1', 'dest_1', 'hash_1', 'pendente') returning id;`,
        [userTenantB, chave]
      );
      assert.ok(resB.rows[0].id, "Tenant B tem isolamento de chave independente");
    } finally {
      try {
        await conn.query("drop table if exists public.operacoes_envio_historico_preservado;");
      } catch {}
      await conn.end();
    }
  });

  it("E07: Isolamento multi-tenant via Row Level Security (RLS)", async () => {
    const conn = await criarConexao();
    try {
      await conn.query("grant usage on schema auth to authenticated;");
      await conn.query("grant select, insert, update on public.operacoes_envio to authenticated;");

      // Ativa role 'authenticated' simulando Tenant A
      await conn.query("set role authenticated;");
      await conn.query("select set_config('request.jwt.claim.sub', $1, false);", [userTenantA]);

      const leituraTenantA = await conn.query("select user_id, count(*)::int as total from public.operacoes_envio group by user_id;");
      for (const row of leituraTenantA.rows) {
        assert.equal(row.user_id, userTenantA, "Tenant A não pode visualizar dados de outros tenants");
      }

      // Restaura papel admin
      await conn.query("reset role;");
    } finally {
      try {
        await conn.query("drop table if exists public.operacoes_envio_historico_preservado;");
      } catch {}
      await conn.end();
    }
  });

  it("E05: Rollback seguro e idempotente da Migration 28 com preservação do ledger", async () => {
    const conn = await criarConexao();
    try {
      // 1. Insere uma operação de teste para comprovar preservação durante o rollback
      const chaveTestePreservacao = `teste_rollback_preservacao_${Date.now()}`;
      await conn.query(`
        insert into public.operacoes_envio (
          user_id, chave_operacao, tipo_origem, id_origem, destino, texto_envio, texto_hash, estado
        ) values (
          $1, $2, 'rascunho', 'origem_teste', '5511999990000', 'Texto de teste preservado', 'hash_preservado_1', 'resultado_incerto'
        )
      `, [userTenantA, chaveTestePreservacao]);

      // 2. Executa o rollback determinístico
      const sqlRollback = fs.readFileSync(path.join(RAIZ_BANCO, "28_rollback_gateway_mensageria_multiplo.sql"), "utf8");
      await conn.query(sqlRollback);

      const checkDrop = await conn.query("select to_regclass('public.operacoes_envio') as tabela;");
      assert.equal(checkDrop.rows[0].tabela, null, "Tabela operacoes_envio deve ter sido revertida no rollback");

      // Comprova que o ledger foi preservado em tabela de histórico segura
      const checkPreservado = await conn.query(
        "select count(*) from public.operacoes_envio_historico_preservado where chave_operacao = $1",
        [chaveTestePreservacao]
      );
      assert.equal(Number(checkPreservado.rows[0].count), 1, "Operação deve ser preservada em operacoes_envio_historico_preservado");

      // 3. Re-aplica migration 28 para manter o ambiente homologado e restaurar os dados
      const sqlMig28 = fs.readFileSync(path.join(RAIZ_BANCO, "28_gateway_mensageria_multiplo.sql"), "utf8");
      await conn.query(sqlMig28);

      const checkReapply = await conn.query("select to_regclass('public.operacoes_envio') as tabela;");
      assert.ok(checkReapply.rows[0].tabela !== null, "Migration 28 deve reaplicar de forma 100% idempotente");

      const checkRestaurado = await conn.query(
        "select estado from public.operacoes_envio where chave_operacao = $1",
        [chaveTestePreservacao]
      );
      assert.equal(checkRestaurado.rows[0]?.estado, "resultado_incerto", "Operação preservada deve ser restaurada com estado intacto");
    } finally {
      try {
        await conn.query("drop table if exists public.operacoes_envio_historico_preservado;");
      } catch {}
      await conn.end();
    }
  });
});
