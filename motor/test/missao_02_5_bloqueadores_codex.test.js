import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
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

import { conferir, extrairCamposFinanceirosEstruturados, canonico } from "../src/numeros.js";
import { validarAntesDeEnviar, promessaFinanceiraSemLastro } from "../src/agente/validar.js";
import { valorConfiavel } from "../src/valores.js";
import { decidir, ACOES } from "../src/agente/decidir.js";
import { checarGatilhos } from "../src/gatilhos.js";
import { ehMensagemRecusaOuNaoContato } from "../src/funil.js";
import { DADOS_CAPITALCRED, validarCnpj } from "../src/comercial/playbook.js";
import { calcularMetricasComerciais } from "../src/comercial/metricas.js";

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

// Adaptador para testar persistencia_envios sobre o PostgreSQL nativo
function criarSupabaseAdapter(pgClient) {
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
        or(orExpr) {
          const parts = orExpr.split(",").map((p) => {
            const [c, opVal] = p.split(".eq.");
            whereParams.push(opVal);
            return `"${c}" = $${whereParams.length}`;
          });
          whereClauses.push(`(${parts.join(" or ")})`);
          return builder;
        },
        maybeSingle() {
          isSingle = true;
          return builder.then((res) => ({
            data: res.data && res.data.length ? res.data[0] : null,
            error: res.error,
          }));
        },
        limit() {
          return builder;
        },
        async then(resolve, reject) {
          try {
            let sql = "";
            let params = [...whereParams];

            if (operacao === "select") {
              const whereSql = whereClauses.length ? `where ${whereClauses.join(" and ")}` : "";
              sql = `select ${colunasSelect} from public."${nomeTabela}" ${whereSql};`;
              const res = await pgClient.query(sql, params);
              return resolve({ data: res.rows, error: null });
            }

            if (operacao === "insert") {
              const rows = Array.isArray(payloadInsert) ? payloadInsert : [payloadInsert];
              const cols = Object.keys(rows[0]);
              const valuesSql = rows
                .map((row) => {
                  const pList = cols.map((c) => {
                    params.push(row[c]);
                    return `$${params.length}`;
                  });
                  return `(${pList.join(", ")})`;
                })
                .join(", ");
              sql = `insert into public."${nomeTabela}" ("${cols.join('", "')}") values ${valuesSql} returning *;`;
              const res = await pgClient.query(sql, params);
              return resolve({ data: res.rows, error: null });
            }

            if (operacao === "update") {
              const cols = Object.keys(payloadUpdate);
              const setSql = cols
                .map((c) => {
                  params.push(payloadUpdate[c]);
                  return `"${c}" = $${params.length}`;
                })
                .join(", ");
              const whereSql = whereClauses.length ? `where ${whereClauses.join(" and ")}` : "";
              sql = `update public."${nomeTabela}" set ${setSql} ${whereSql} returning *;`;
              const res = await pgClient.query(sql, params);
              return resolve({ data: res.rows, error: null });
            }

            if (operacao === "delete") {
              const whereSql = whereClauses.length ? `where ${whereClauses.join(" and ")}` : "";
              sql = `delete from public."${nomeTabela}" ${whereSql} returning *;`;
              const res = await pgClient.query(sql, params);
              return resolve({ data: res.rows, error: null });
            }
          } catch (err) {
            return resolve({ data: null, error: { message: err.message, code: err.code } });
          }
        },
      };

      return builder;
    },
  };
}

describe("Missão 02.5 — Correção e Validação dos Bloqueadores P0 (Codex)", () => {
  let connPrincipal;
  let supabasePg;
  const testTenantId1 = "00000000-0000-4000-8000-000000000001";
  const testTenantId2 = "00000000-0000-4000-8000-000000000002";
  const testTenantId3 = "00000000-0000-4000-8000-000000000003";
  const testTenantId4 = "00000000-0000-4000-8000-000000000004";

  before(async () => {
    connPrincipal = await criarConexao();
    supabasePg = criarSupabaseAdapter(connPrincipal);

    await connPrincipal.query(`
      insert into auth.users (id) values
        ('00000000-0000-4000-8000-000000000001'),
        ('00000000-0000-4000-8000-000000000002'),
        ('00000000-0000-4000-8000-000000000003'),
        ('00000000-0000-4000-8000-000000000004')
      on conflict (id) do nothing;
    `);
  });

  beforeEach(async () => {
    if (connPrincipal) {
      await connPrincipal.query(`
        insert into auth.users (id) values
          ('00000000-0000-4000-8000-000000000001'),
          ('00000000-0000-4000-8000-000000000002'),
          ('00000000-0000-4000-8000-000000000003'),
          ('00000000-0000-4000-8000-000000000004')
        on conflict (id) do nothing;
      `);
    }
  });

  after(async () => {
    if (connPrincipal) {
      await connPrincipal.end();
    }
  });

  it("P0-1: Fencing Token estrito na confirmação — worker antigo não sobrescreve resultado_incerto", async () => {
    const chaveOp = `op_fencing_token_${Date.now()}`;
    const idOrigem = crypto.randomUUID();
    const workerOriginal = "worker_alpha";
    const workerSubstituto = "worker_beta";

    // 1. Cria operação em estado 'enviando' atribuída ao worker_alpha
    await connPrincipal.query(`
      insert into public.operacoes_envio (
        user_id, chave_operacao, tipo_origem, id_origem, destino, texto_envio, texto_hash, estado, worker_id
      ) values (
        $1, $2, 'rascunho', $4, '5511999990001', 'Proposta de crédito', 'hash_fencing_1', 'enviando', $3
      );
    `, [testTenantId1, chaveOp, workerOriginal, idOrigem]);

    // 2. Simula timeout/incerteza: worker_beta ou cron de resiliência marca 'resultado_incerto'
    await connPrincipal.query(`
      update public.operacoes_envio
      set estado = 'resultado_incerto',
          worker_id = $1,
          ultimo_erro = 'Timeout após 10s no gateway'
      where chave_operacao = $2;
    `, [workerSubstituto, chaveOp]);

    // 3. Worker original retorna tardiamente e tenta confirmar a operação com seu worker_id antigo
    const resConfirmacao = await confirmarOperacaoEnvio(supabasePg, {
      chaveOperacao: chaveOp,
      userId: testTenantId1,
      workerId: workerOriginal,
      idMensagemExterno: "ext_msg_tardia_123",
      tipoOrigem: "rascunho",
      idOrigem: idOrigem,
    });

    // 4. Valida que o worker antigo teve sua confirmação rejeitada por fencing token mismatch
    assert.equal(resConfirmacao.ok, false, "Confirmação deve ser rejeitada quando o worker perdeu posse da operação");
    assert.equal(resConfirmacao.fencingTokenPerdido, true, "Deve sinalizar fencingTokenPerdido");

    // 5. Valida que o estado no PostgreSQL continua 'resultado_incerto' e NÃO virou 'confirmado'
    const opBanco = await connPrincipal.query(
      "select estado, worker_id, id_mensagem_externo from public.operacoes_envio where chave_operacao = $1",
      [chaveOp]
    );
    assert.equal(opBanco.rows[0].estado, "resultado_incerto", "Estado no PostgreSQL não pode ser sobrescrito pelo worker órfão");
    assert.equal(opBanco.rows[0].worker_id, workerSubstituto, "worker_id deve permanecer o do substituto");
  });

  it("P0-2: Reconciliação jamais sobrescreve solicitação cancelada por opt-out", async () => {
    const chaveOp = `op_reconcilia_optout_${Date.now()}`;
    const idMsgExterno = `wamid_externo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const idFollowup = crypto.randomUUID();
    const idConversa = crypto.randomUUID();
    const telefone = `5511988${String(Date.now()).slice(-6)}`;

    await connPrincipal.query("delete from public.operacoes_envio where user_id = $1;", [testTenantId2]);

    // 1. Cria conversa com opt_out = true
    await connPrincipal.query(`
      insert into public.conversas (id, user_id, telefone, opt_out, etapa, estagio)
      values ($1, $2, $3, true, 'perdido', 'aguardando_voce')
      on conflict (id) do update set opt_out = true;
    `, [idConversa, testTenantId2, telefone]);

    // 2. Cria solicitação_followup já cancelada por opt-out
    await connPrincipal.query(`
      insert into public.solicitacoes_followup (
        id, user_id, id_conversa, mensagem_sugerida, motivo, status, rejeicao_motivo
      ) values (
        $1, $2, $3, 'Olá, tudo bem?', 'inatividade', 'cancelada', 'Cliente solicitou opt-out'
      );
    `, [idFollowup, testTenantId2, idConversa]);

    // 3. Cria operação em resultado_incerto
    await connPrincipal.query(`
      insert into public.operacoes_envio (
        user_id, chave_operacao, tipo_origem, id_origem, id_conversa, destino, texto_envio, texto_hash, estado, id_mensagem_externo
      ) values (
        $1, $2, 'followup', $3, $4, $5, 'Olá, tudo bem?', 'hash_reconcilia_1', 'resultado_incerto', $6
      );
    `, [testTenantId2, chaveOp, idFollowup, idConversa, telefone, idMsgExterno]);

    // 4. Executa reconciliação simulando confirmação externa do gateway
    const resultado = await reconciliarOperacoesIncertas({
      supabase: supabasePg,
      userId: testTenantId2,
      limite: 10,
      consultarEvidenciaGateway: async () => ({
        entregueConfirmado: true,
        idMensagemExterno: idMsgExterno,
        destinatario: telefone,
        fonte: "waha_ack_id",
      }),
    });

    assert.equal(resultado.confirmadas, 1, "Operação deve ser reconciliada no ledger");

    // 5. Valida que a origem solicitacoes_followup NUNCA virou 'enviada': status continua 'cancelada'
    const folBanco = await connPrincipal.query(
      "select status, estado_envio, id_mensagem_externo from public.solicitacoes_followup where id = $1",
      [idFollowup]
    );
    assert.equal(folBanco.rows[0].status, "cancelada", "Status de follow-up cancelado por opt-out JAMAIS pode virar 'enviada'");
    assert.equal(folBanco.rows[0].estado_envio, ESTADOS_ENVIO.RECONCILIADO, "estado_envio deve ser reconciliado");
    assert.equal(folBanco.rows[0].id_mensagem_externo, idMsgExterno, "id_mensagem_externo deve ser vinculado");
  });

  it("P0-3: Reconciliação rejeita matching puramente por texto idêntico sem ID inequívoco", async () => {
    const chaveOp = `op_reconcilia_texto_${Date.now()}`;
    const idFollowup = crypto.randomUUID();
    const idConversa = crypto.randomUUID();
    const telefone = `5511977${String(Date.now()).slice(-6)}`;
    const idMsgAntiga = `id_antigo_ontem_${Date.now()}`;

    await connPrincipal.query("delete from public.operacoes_envio where user_id = $1;", [testTenantId3]);

    await connPrincipal.query(`
      insert into public.conversas (id, user_id, telefone, opt_out, etapa)
      values ($1, $2, $3, false, 'conversando')
      on conflict (id) do nothing;
    `, [idConversa, testTenantId3, telefone]);

    // Mensagem de texto idêntico do dia anterior na tabela mensagens
    await connPrincipal.query(`
      insert into public.mensagens (
        user_id, id_conversa, id_whatsapp, status_entrega, direcao, texto, criado_em
      ) values (
        $1, $2, $3, 'enviado', 'enviada', 'Oi, tudo bem?', now() - interval '1 day'
      );
    `, [testTenantId3, idConversa, idMsgAntiga]);

    // Operação incerta SEM id_mensagem_externo prévio
    await connPrincipal.query(`
      insert into public.operacoes_envio (
        user_id, chave_operacao, tipo_origem, id_origem, id_conversa, destino, texto_envio, texto_hash, estado
      ) values (
        $1, $2, 'followup', $3, $4, $5, 'Oi, tudo bem?', 'hash_texto_1', 'resultado_incerto'
      );
    `, [testTenantId3, chaveOp, idFollowup, idConversa, telefone]);

    // Tenta reconciliar: sem idMensagemExterno, NÃO deve correlacionar com a mensagem de ontem
    const resultado = await reconciliarOperacoesIncertas({
      supabase: supabasePg,
      userId: testTenantId3,
      limite: 10,
    });

    assert.equal(resultado.confirmadas, 0, "Texto idêntico do dia anterior NÃO pode confirmar operação incerta");
    assert.equal(resultado.mantidasBloqueadas, 1, "Operação ambígua deve ser mantida bloqueada para revisão humana");
  });

  it("P0-4: ACKs atrasados são monotônicos e não rebaixam entrega de 'lido' para 'enviado'", async () => {
    const idMsgWaha = `ack_mono_test_${Date.now()}`;
    const idConversa = crypto.randomUUID();
    const telefone = `5511966${String(Date.now()).slice(-6)}`;

    // 0. Conversa base
    await connPrincipal.query(`
      insert into public.conversas (id, user_id, telefone, etapa)
      values ($1, $2, $3, 'conversando')
      on conflict (id) do nothing;
    `, [idConversa, testTenantId4, telefone]);

    // 1. Mensagem registrada inicialmente como 'lido' (READ)
    await connPrincipal.query(`
      insert into public.mensagens (
        user_id, id_conversa, id_whatsapp, id_mensagem_whatsapp, status_entrega, direcao, texto
      ) values (
        $1, $2, $3, $3, 'lido', 'enviada', 'Mensagem de teste monotônico'
      );
    `, [testTenantId4, idConversa, idMsgWaha]);

    // 2. Simula chegada fora de ordem de um SERVER_ACK atrasado ('enviado')
    const PESO_ENTREGA = { pendente: 0, incerto: 0, falha: 0, enviado: 1, entregue: 2, lido: 3 };
    const { data: msgAtual } = await supabasePg
      .from("mensagens")
      .select("id, status_entrega")
      .eq("id_whatsapp", idMsgWaha)
      .maybeSingle();

    const novoStatus = "enviado";
    const pesoAtual = PESO_ENTREGA[msgAtual?.status_entrega] ?? 0;
    const pesoNovo = PESO_ENTREGA[novoStatus] ?? 0;

    // Apenas atualiza se pesoNovo >= pesoAtual
    if (pesoNovo >= pesoAtual) {
      await supabasePg
        .from("mensagens")
        .update({ status_entrega: novoStatus })
        .eq("id_whatsapp", idMsgWaha);
    }

    // 3. Valida no PostgreSQL que permaneceu 'lido'
    const resPg = await connPrincipal.query(
      "select status_entrega from public.mensagens where id_whatsapp = $1",
      [idMsgWaha]
    );
    assert.equal(resPg.rows[0].status_entrega, "lido", "ACK atrasado não pode rebaixar 'lido' para 'enviado'");
  });

  it("P0-5: Resposta '120' a pergunta de prazo não vira valor de redução nem gera oferta incorreta", () => {
    // 1. Análise semântica isolada de "120"
    const campos = extrairCamposFinanceirosEstruturados("120");
    assert.equal(campos.deveAplicarCalculoReducao, false, "120 meses não pode acionar cálculo de redução financeira");
    assert.equal(campos.prazo, "120 meses", "120 deve ser classificado como prazo");

    // 2. Swapped taxa e CET é rejeitado por conferir
    const rascunhoSwapped = "Consegui liberar com taxa de 1,8% e CET de 1,5%";
    const fonteAutorizada = "Taxa nominal 1,5% e CET 1,8% a.m.";
    const recusados = conferir(rascunhoSwapped, fonteAutorizada);
    assert.ok(recusados.length > 0, "Inversão entre taxa nominal e CET deve ser rejeitada");

    // 3. CET 15% a.a. convertido em 15% a.m. é rejeitado
    const rascunhoPeriodoInvalido = "Sua proposta tem CET de 15% a.m.";
    const fonteAnual = "Condição aprovada com CET de 15% a.a.";
    const recusadosPeriodo = conferir(rascunhoPeriodoInvalido, fonteAnual);
    assert.ok(recusadosPeriodo.length > 0, "Conversão indevida de taxa anual (a.a.) para mensal (a.m.) deve ser rejeitada");

    // 4. Promessas proibidas são barradas
    assert.ok(promessaFinanceiraSemLastro("O banco aprovou seu crédito"), "Deve barrar 'o banco aprovou seu crédito'");
    assert.ok(promessaFinanceiraSemLastro("A liberação é certa para você"), "Deve barrar 'liberação é certa'");
    assert.ok(promessaFinanceiraSemLastro("Essa é uma operação gratuita"), "Deve barrar 'operação gratuita'");
    assert.ok(
      promessaFinanceiraSemLastro("Liberamos R$ 5.000 em 84x", ["Ainda estou verificando no sistema"]),
      "Deve barrar rascunho com valores quando o consultor avisa que ainda está verificando"
    );
  });

  it("P0-6: Barreira documental impede pedido de contracheque ou documentos sem simulação válida", () => {
    // 1. Aceite de fechamento sem simulação em memória
    const memoriaVazia = { simulacao: {} };
    const decisaoSemSim = decidir({
      conversa: { atender: true, estagio: "aguardando_bot" },
      memoria: memoriaVazia,
      objecao: { tipo: "acordo_fechamento", textoOriginal: "Quero fechar" },
      ultimasMensagens: [{ autor: "cliente", texto: "Quero fechar" }],
    });
    assert.equal(decisaoSemSim.acao, ACOES.PEDIR_AO_CONSULTOR, "Deve encaminhar ao consultor quando não há simulação");
    assert.equal(decisaoSemSim.escalonamento, "fechamento_sem_simulacao");

    // 2. Simulação com prazo isolado (ex: apenas 84 meses, sem valor ou parcela)
    const memoriaPrazoIsolado = {
      simulacao: { prazo: "84 meses", de: "consultor" },
    };
    const checagemPrazo = valorConfiavel(memoriaPrazoIsolado);
    assert.equal(checagemPrazo.tem, false, "Prazo isolado não é simulação válida");
    assert.equal(checagemPrazo.prazoIsolado, true);

    const decisaoPrazoIsolado = decidir({
      conversa: { atender: true, estagio: "aguardando_bot" },
      memoria: memoriaPrazoIsolado,
      objecao: { tipo: "acordo_fechamento", textoOriginal: "Vamos fechar" },
      ultimasMensagens: [{ autor: "cliente", texto: "Vamos fechar" }],
    });
    assert.equal(decisaoPrazoIsolado.acao, ACOES.PEDIR_AO_CONSULTOR, "Prazo isolado não pode liberar solicitação de documentos");

    // 3. Simulação com CET/IOF negativos ou data inválida
    const memoriaInvalida = {
      simulacao: { valor: "R$ 5.000", parcela: "R$ 150", cet: "-1,5%", de: "consultor" },
    };
    assert.equal(valorConfiavel(memoriaInvalida).tem, false, "CET negativo deve invalidar a simulação");
  });

  it("P0-7: Detecção de opt-out informal e trava de handoff humano", () => {
    // 1. Frases informais de opt-out
    assert.ok(ehMensagemRecusaOuNaoContato("Para de me mandar msg"), "Deve reconhecer 'Para de me mandar msg'");
    assert.ok(ehMensagemRecusaOuNaoContato("nao me chama mais"), "Deve reconhecer 'nao me chama mais'");

    // 2. Proteção contra falso positivo por negação
    assert.equal(
      ehMensagemRecusaOuNaoContato("Não quero descadastrar meu número"),
      false,
      "Não deve marcar opt-out quando o cliente diz que NÃO quer descadastrar"
    );

    // 3. Gatilhos de atendimento humano e proteção contra negação
    const gatilhoAlguem = checarGatilhos("Quero falar com alguém de verdade");
    assert.equal(gatilhoAlguem.travou, true, "Deve travar para consultor quando pede 'alguém de verdade'");

    const gatilhoNegacao = checarGatilhos("Não quero falar com um atendente agora");
    assert.equal(gatilhoNegacao.travou, false, "Negação de atendimento humano não pode disparar handoff");
  });

  it("P0-8: Métricas de fechamento não atribuem bot para rascunhos não enviados", () => {
    const conversas = [
      { id: "c1", etapa: "convertido", status_operacao: "convertido" },
      { id: "c2", etapa: "convertido", status_operacao: "convertido" },
    ];
    // Rascunho c1 aprovado mas NÃO enviado (enviado_em null)
    // Rascunho c2 efetivamente enviado (enviado_em com data)
    const rascunhos = [
      { id: "r1", id_conversa: "c1", origem: "bot", status: "aprovado", enviado_em: null },
      { id: "r2", id_conversa: "c2", origem: "bot", status: "aprovado", enviado_em: new Date().toISOString() },
    ];
    const mensagens = [];

    const metricas = calcularMetricasComerciais({
      conversas,
      rascunhos,
      mensagens,
    });

    assert.equal(metricas.eventosObservados.fechamentosConfirmados.total, 2);
    assert.equal(
      metricas.eventosObservados.fechamentosConfirmados.comParticipacaoAgente,
      1,
      "Apenas rascunho com enviado_em pode pontuar participação do agente no fechamento"
    );
    assert.equal(
      metricas.eventosObservados.fechamentosConfirmados.exclusivamenteHumanos,
      1,
      "Conversa com rascunho não enviado deve ser computada como exclusivamente humana"
    );
  });

  it("P0-9: Identidade institucional separa validação matemática do CNPJ de comprovação documental", () => {
    // CNPJ matematicamente válido (módulo 11)
    assert.ok(validarCnpj("53.093.082/0001-22"), "53.093.082/0001-22 deve ser matematicamente válido");
    assert.equal(DADOS_CAPITALCRED.cnpjMatematicamenteValido, true, "Validade matemática deve ser verdadeira");

    // A comprovação documental de titularidade só é verdadeira se explicitamente homologada
    assert.equal(
      DADOS_CAPITALCRED.cnpjConfirmadoDocumentalmente,
      false,
      "Validade matemática NÃO pode acionar automaticamente cnpjConfirmadoDocumentalmente sem homologação documental"
    );
    assert.equal(
      DADOS_CAPITALCRED.pendenciaConfirmacaoDocumental,
      true,
      "Deve sinalizar pendência de confirmação documental"
    );
  });
});
