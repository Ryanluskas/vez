import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import pg from "pg";
const { Client } = pg;

import {
  ESTADOS_ENVIO,
  reconciliarOperacoesIncertas,
  validarEvidenciaEntrega,
  verificarIdExternoEmOutraOperacao,
  confirmarOperacaoEnvio,
} from "../src/persistencia_envios.js";

import {
  extrairCamposFinanceirosEstruturados,
  classificarNumeroIsoladoContextual,
} from "../src/numeros.js";

import {
  valorConfiavel,
  deFonteConfiavel,
  interpretarNumeroDeclaradoContextual,
} from "../src/valores.js";

import { criarMaestroWaha } from "../src/provedores/waha_maestro.js";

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

function criarSupabaseAdapter(pgClient) {
  return {
    async rpc() {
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
          operacao = "select";
          colunasSelect = cols;
          return builder;
        },
        insert(pl) {
          operacao = "insert";
          payloadInsert = pl;
          return builder;
        },
        update(pl) {
          operacao = "update";
          payloadUpdate = pl;
          return builder;
        },
        delete() {
          operacao = "delete";
          return builder;
        },
        eq(col, val) {
          whereParams.push(val);
          whereClauses.push(`"${col}" = $${whereParams.length}`);
          return builder;
        },
        neq(col, val) {
          whereParams.push(val);
          whereClauses.push(`"${col}" != $${whereParams.length}`);
          return builder;
        },
        in(col, vals) {
          if (!vals || !vals.length) {
            whereClauses.push("1 = 0");
            return builder;
          }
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
            whereClauses.push(`"${col}" = $${whereParams.length}`);
          }
          return builder;
        },
        order() {
          return builder;
        },
        limit(l) {
          whereClauses.push(`limit ${parseInt(l, 10)}`);
          return builder;
        },
        single() {
          isSingle = true;
          return builder.then((res) => ({
            data: res.data ? res.data[0] || null : null,
            error: res.error,
          }));
        },
        maybeSingle() {
          isSingle = true;
          return builder.then((res) => ({
            data: res.data ? res.data[0] || null : null,
            error: null,
          }));
        },
        then(resolve, reject) {
          let sql = "";
          const whereSql = whereClauses.length > 0 ? ` where ${whereClauses.join(" and ")}` : "";

          if (operacao === "select") {
            sql = `select ${colunasSelect} from public."${nomeTabela}"${whereSql}`;
          } else if (operacao === "insert") {
            const cols = Object.keys(payloadInsert);
            const vals = Object.values(payloadInsert);
            const placeholders = vals.map((_, i) => `$${i + 1}`);
            sql = `insert into public."${nomeTabela}" (${cols.map((c) => `"${c}"`).join(", ")}) values (${placeholders.join(", ")}) returning *;`;
            whereParams = vals;
          } else if (operacao === "update") {
            const setPieces = [];
            const newVals = [];
            for (const [k, v] of Object.entries(payloadUpdate)) {
              if (v === null) {
                setPieces.push(`"${k}" = null`);
              } else if (typeof v === "object") {
                newVals.push(JSON.stringify(v));
                setPieces.push(`"${k}" = $${newVals.length}`);
              } else {
                newVals.push(v);
                setPieces.push(`"${k}" = $${newVals.length}`);
              }
            }
            const setClause = setPieces.join(", ");
            const offset = newVals.length;
            const updatedWhere = whereClauses.map((wc) =>
              wc.replace(/\$(\d+)/g, (_, num) => `$${parseInt(num, 10) + offset}`)
            );
            const updatedWhereSql = updatedWhere.length > 0 ? ` where ${updatedWhere.join(" and ")}` : "";
            sql = `update public."${nomeTabela}" set ${setClause}${updatedWhereSql} returning *;`;
            whereParams = [...newVals, ...whereParams];
          } else if (operacao === "delete") {
            sql = `delete from public."${nomeTabela}"${whereSql} returning *;`;
          }

          const queryParams = [...whereParams];
          return pgClient
            .query(sql, queryParams)
            .then((result) => {
              const res = {
                data: isSingle ? result.rows[0] || null : result.rows,
                error: null,
              };
              resolve(res);
              return res;
            })
            .catch((err) => {
              const res = { data: null, error: err };
              resolve(res);
              return res;
            });
        },
      };
      return builder;
    },
  };
}

describe("MISSÃO 02.6 — Correções Finais da Auditoria Adversarial (ADV-01, ADV-04, ADV-06)", () => {
  let conn;
  let supabase;
  const tenantTeste = "00000000-0000-4000-8000-000000000206";

  before(async () => {
    conn = await criarConexao();
    supabase = criarSupabaseAdapter(conn);
    const fs = await import("node:fs");
    const path = await import("node:path");
    try {
      const sqlMigracao = fs.readFileSync(path.resolve("../banco/28_gateway_mensageria_multiplo.sql"), "utf8");
      await conn.query(sqlMigracao);
    } catch {}
    await conn.query("insert into auth.users (id) values ($1) on conflict (id) do nothing;", [tenantTeste]);
  });

  after(async () => {
    if (conn) {
      await conn.end();
    }
  });

  // ===========================================================================
  // FASE 1: Identidade Inequívoca das Mensagens (ADV-01)
  // ===========================================================================
  describe("Fase 1 — Identidade Inequívoca das Mensagens e Anti-Duplicidade", () => {
    it("deve rejeitar confirmação indevida para duas mensagens idênticas enviadas em intervalos de 0s, 1s, 5s, 30s e 60s", async () => {
      const intervalosSegundos = [0, 1, 5, 30, 60];

      for (const intervalo of intervalosSegundos) {
        const tel = `55119${Math.floor(10000000 + Math.random() * 90000000)}`;
        const idConversa = crypto.randomUUID();
        const textoIdentico = `Mensagem idêntica com intervalo de ${intervalo}s`;
        const idFol1 = crypto.randomUUID();
        const idFol2 = crypto.randomUUID();
        const idExternoOp1 = `wamid_op1_${intervalo}_${Date.now()}`;

        await conn.query(`
          insert into public.conversas (id, user_id, telefone, etapa)
          values ($1, $2, $3, 'conversando');
        `, [idConversa, tenantTeste, tel]);

        const chaveOp1 = `followup:${idFol1}`;
        await conn.query(`
          insert into public.operacoes_envio (
            user_id, chave_operacao, tipo_origem, id_origem, id_conversa, destino, texto_envio, texto_hash, estado, id_mensagem_externo, reservado_em, criado_em
          ) values (
            $1, $2, 'followup', $3, $4, $5, $6, 'hash_id', 'confirmado', $7, now() - (${intervalo} || ' seconds')::interval, now() - (${intervalo} || ' seconds')::interval
          );
        `, [tenantTeste, chaveOp1, idFol1, idConversa, tel, textoIdentico, idExternoOp1]);

        const chaveOp2 = `followup:${idFol2}`;
        await conn.query(`
          insert into public.operacoes_envio (
            user_id, chave_operacao, tipo_origem, id_origem, id_conversa, destino, texto_envio, texto_hash, estado, reservado_em, criado_em
          ) values (
            $1, $2, 'followup', $3, $4, $5, $6, 'hash_id', 'resultado_incerto', now(), now()
          );
        `, [tenantTeste, chaveOp2, idFol2, idConversa, tel, textoIdentico]);

        // Simula o gateway tentando retornar a evidência com o ID da Op 1
        const res = await reconciliarOperacoesIncertas({
          supabase,
          userId: tenantTeste,
          consultarEvidenciaGateway: async (op) => {
            if (op.chave_operacao === chaveOp2) {
              return {
                entregueConfirmado: true,
                idMensagemExterno: idExternoOp1, // Tentativa de reusar o ID da Op 1!
                destino: tel,
                fonte: "gateway_mock",
              };
            }
            return { entregueConfirmado: false, ausenciaConfirmacao: true };
          },
        });

        // A Operação 2 JAMAIS pode adotar o ID da Operação 1!
        const checkOp2 = await conn.query(
          "select estado, id_mensagem_externo from public.operacoes_envio where chave_operacao = $1",
          [chaveOp2]
        );

        assert.notEqual(
          checkOp2.rows[0].id_mensagem_externo,
          idExternoOp1,
          `Operação 2 adotou indevidamente o ID da Op 1 no intervalo de ${intervalo}s!`
        );
        assert.equal(
          checkOp2.rows[0].estado,
          ESTADOS_ENVIO.RESULTADO_INCERTO,
          `Operação 2 deve permanecer em resultado_incerto no intervalo de ${intervalo}s`
        );
      }
    });

    it("WAHA Maestro deve recusar atestar entrega quando idMensagemExterno é ausente ou não encontrado", async () => {
      const mockProvedor = {
        async consultarMensagensChat() {
          return {
            ok: true,
            mensagens: [
              {
                id: "waha_msg_existente_1",
                fromMe: true,
                texto: "Proposta",
                timestamp: Date.now() - 5000,
              },
            ],
          };
        },
      };

      const maestro = criarMaestroWaha({
        supabase,
        userId: tenantTeste,
        provedorPadrao: mockProvedor,
      });

      // Sem idMensagemExterno prévio: deve recusar atestar mesmo que o texto coincida
      const evSemId = await maestro.consultarEvidenciaEntrega({
        destino: "5511999990001",
        texto: "Proposta",
        idMensagemExterno: null,
      });
      assert.equal(evSemId.entregueConfirmado, false, "WAHA não pode atestar entrega sem ID externo");
      assert.equal(evSemId.ausenciaConfirmacao, true);

      // Com idMensagemExterno diferente: deve recusar
      const evIdDiferente = await maestro.consultarEvidenciaEntrega({
        destino: "5511999990001",
        texto: "Proposta",
        idMensagemExterno: "waha_msg_outra_999",
      });
      assert.equal(evIdDiferente.entregueConfirmado, false, "ID inexistente no chat deve ser recusado");

      // Com idMensagemExterno exato: deve atestar positivamente
      const evIdCorreto = await maestro.consultarEvidenciaEntrega({
        destino: "5511999990001",
        texto: "Proposta",
        idMensagemExterno: "waha_msg_existente_1",
      });
      assert.equal(evIdCorreto.entregueConfirmado, true, "ID exato deve ser confirmado");
      assert.equal(evIdCorreto.idMensagemExterno, "waha_msg_existente_1");
    });
  });

  // ===========================================================================
  // FASE 2: Destinatário Obrigatório e Validação Estrita (ADV-04)
  // ===========================================================================
  describe("Fase 2 — Destinatário Obrigatório e Validação de Tenant/Conexão/Gateway", () => {
    it("deve rejeitar evidência sem destinatário informado", () => {
      const op = { destino: "5511999990001", user_id: tenantTeste, chave_operacao: "op1" };
      const ev = { entregueConfirmado: true, idMensagemExterno: "ext_1" }; // sem destino!
      const validacao = validarEvidenciaEntrega(op, ev);
      assert.equal(validacao.valida, false);
      assert.match(validacao.motivo, /sem destinatário/i);
    });

    it("deve rejeitar evidência com destinatário trocado entre clientes", () => {
      const op = { destino: "5511999990001", user_id: tenantTeste, chave_operacao: "op1" };
      const ev = { entregueConfirmado: true, idMensagemExterno: "ext_1", destino: "5511988889999" };
      const validacao = validarEvidenciaEntrega(op, ev);
      assert.equal(validacao.valida, false);
      assert.match(validacao.motivo, /Destinatário divergente/i);
    });

    it("deve rejeitar evidência com tenant trocado", () => {
      const op = { destino: "5511999990001", user_id: tenantTeste, chave_operacao: "op1" };
      const ev = {
        entregueConfirmado: true,
        idMensagemExterno: "ext_1",
        destino: "5511999990001",
        userId: "00000000-0000-4000-8000-999999999999", // Tenant diferente!
      };
      const validacao = validarEvidenciaEntrega(op, ev);
      assert.equal(validacao.valida, false);
      assert.match(validacao.motivo, /Tenant divergente/i);
    });

    it("deve aceitar evidência quando destinatário, tenant e chave conferem", () => {
      const op = {
        destino: "5511999990001@c.us",
        user_id: tenantTeste,
        chave_operacao: "op1",
        id_conexao: "default",
        gateway: "waha",
      };
      const ev = {
        entregueConfirmado: true,
        idMensagemExterno: "ext_1",
        destino: "5511999990001",
        userId: tenantTeste,
        idConexao: "default",
        gateway: "waha",
        chaveOperacao: "op1",
      };
      const validacao = validarEvidenciaEntrega(op, ev);
      assert.equal(validacao.valida, true);
    });

    it("verificarIdExternoEmOutraOperacao deve detectar colisão de ID externo no banco", async () => {
      const chaveA = `op_colisao_a_${Date.now()}`;
      const chaveB = `op_colisao_b_${Date.now()}`;
      const idExternoComum = `wamid_compartilhado_${Date.now()}`;

      await conn.query(`
        insert into public.operacoes_envio (
          user_id, chave_operacao, tipo_origem, id_origem, destino, texto_envio, texto_hash, estado, id_mensagem_externo
        ) values ($1, $2, 'rascunho', $3, '5511999990001', 'Txt A', 'hA', 'confirmado', $4);
      `, [tenantTeste, chaveA, crypto.randomUUID(), idExternoComum]);

      const colidiuComOutra = await verificarIdExternoEmOutraOperacao(
        supabase,
        idExternoComum,
        chaveB,
        tenantTeste
      );

      assert.notEqual(colidiuComOutra, null, "Deve detectar que o ID pertence à Operação A");
      assert.equal(colidiuComOutra.chave_operacao, chaveA);
    });
  });

  // ===========================================================================
  // FASE 3: Números Contextualizados (ADV-06)
  // ===========================================================================
  describe("Fase 3 — Interpretação Semântica e Contextual de Números Isolados", () => {
    it("deve interpretar '120' como valor de parcela quando a pergunta anterior é sobre parcela", () => {
      const contexto = { perguntaAnterior: "Qual o valor da sua parcela?" };
      const resultado = classificarNumeroIsoladoContextual("120", contexto);

      assert.equal(resultado.tipo, "parcela");
      assert.equal(resultado.valor, 120);
      assert.equal(resultado.formatado, "R$ 120,00");
      assert.equal(resultado.declaradoPeloCliente, true);
      assert.equal(resultado.verificado, false);
      assert.match(resultado.rotuloDeclarado, /ainda não verificado/i);

      const campos = extrairCamposFinanceirosEstruturados("120", contexto);
      assert.equal(campos.parcela, "R$ 120,00");
      assert.equal(campos.prazo, null, "Não pode virar prazo quando a pergunta era sobre parcela!");
    });

    it("deve interpretar '120' como prazo quando a pergunta anterior é sobre prazo/meses", () => {
      const contexto = { perguntaAnterior: "Em quantos meses?" };
      const resultado = classificarNumeroIsoladoContextual("120", contexto);

      assert.equal(resultado.tipo, "prazo");
      assert.equal(resultado.valor, 120);
      assert.equal(resultado.formatado, "120 meses");
      assert.equal(resultado.declaradoPeloCliente, true);

      const campos = extrairCamposFinanceirosEstruturados("120", contexto);
      assert.equal(campos.prazo, "120 meses");
      assert.equal(campos.parcela, null);
    });

    it("deve interpretar '15' como taxa com periodicidade pendente quando a pergunta é sobre taxa", () => {
      const contexto = { perguntaAnterior: "Qual a taxa?" };
      const resultado = classificarNumeroIsoladoContextual("15", contexto);

      assert.equal(resultado.tipo, "taxa");
      assert.equal(resultado.valor, 15);
      assert.equal(resultado.formatado, "15%");
      assert.equal(resultado.periodicidadePendente, true);
      assert.match(resultado.rotuloDeclarado, /periodicidade pendente de esclarecimento/i);

      const campos = extrairCamposFinanceirosEstruturados("15", contexto);
      assert.equal(campos.taxa, "15%");
      assert.equal(campos.periodicidadePendente, true);
    });

    it("deve classificar número isolado sem contexto como ambíguo e propor pergunta de esclarecimento", () => {
      const resultado = classificarNumeroIsoladoContextual("120", {});
      assert.equal(resultado.ambiguo, true);
      assert.equal(resultado.precisaEsclarecer, true);
      assert.match(resultado.perguntaEsclarecimento, /parcela.*prazo/i);

      const interp = interpretarNumeroDeclaradoContextual("120", {});
      assert.equal(interp.tipo, "ambiguo");
      assert.equal(interp.precisaEsclarecer, true);
    });

    it("NUNCA deve transformar valores declarados pelo cliente em condições bancárias confiáveis", () => {
      assert.equal(deFonteConfiavel("cliente"), false);
      assert.equal(deFonteConfiavel("declarado_pelo_cliente"), false);

      const checagem = valorConfiavel({
        simulacao: {
          valor: 5000,
          parcela: 120,
          de: "cliente", // Declarado pelo cliente!
          valida: true,
        },
      });

      assert.equal(checagem.tem, false, "Valor declarado pelo cliente não pode ser aceito como simulação confiável!");
      assert.match(checagem.porque, /sem procedência/i);
    });
  });
});
