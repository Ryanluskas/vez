import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { criarRecepcaoAllana, criarIsolamentoWhatsApp } from "../src/allana/recepcao.js";
import { criarEscuta, idsMensagensEnviadasPorVez } from "../src/escuta.js";
import { criarSeguimento } from "../src/seguimento.js";
import { criarServidorWebhook } from "../src/evolution/webhook.js";
import { criarMaestroWaha } from "../src/provedores/waha_maestro.js";
import { decidirFollowup } from "../src/funil.js";
import { ESTADOS_ENVIO } from "../src/persistencia_envios.js";

/*
  ============================================================================
  AUDITORIA CORRETIVA P0 — TESTES DE REPRODUÇÃO E REGRESSÃO

  Dados 100% fictícios (DDD 11 fictício 551190000xxxx, grupos fictícios).
  Gateways falsos em memória. Nenhum envio real é efetuado.
  ============================================================================
*/

function criarBancoMemoriaP0(semente = {}) {
  const tabelas = {
    conversas: [...(semente.conversas ?? [])],
    conexoes: [...(semente.conexoes ?? [])],
    mensagens: [...(semente.mensagens ?? [])],
    rascunhos: [...(semente.rascunhos ?? [])],
    solicitacoes_followup: [...(semente.solicitacoes_followup ?? [])],
    pendencias: [...(semente.pendencias ?? [])],
    memoria: [...(semente.memoria ?? [])],
    operacoes_envio: [...(semente.operacoes_envio ?? [])],
    allana_solicitacoes: [...(semente.allana_solicitacoes ?? [])],
    bot_master_abordagens: [...(semente.bot_master_abordagens ?? [])],
    listas: [...(semente.listas ?? [])],
    clientes_lista: [...(semente.clientes_lista ?? [])],
  };

  const errosForcados = new Map();

  function aplicarFiltros(linhas, filtros) {
    return linhas.filter((linha) =>
      filtros.every((f) => {
        if (f.tipo === "eq") return linha[f.col] === f.val;
        if (f.tipo === "is") return f.val === null ? linha[f.col] == null : linha[f.col] === f.val;
        if (f.tipo === "in") return f.vals.includes(linha[f.col]);
        if (f.tipo === "not") {
          if (f.op === "is" && f.val === null) return linha[f.col] != null;
          return true;
        }
        if (f.tipo === "lt") return String(linha[f.col] ?? "") < String(f.val ?? "");
        if (f.tipo === "gte") return String(linha[f.col] ?? "") >= String(f.val ?? "");
        return true;
      })
    );
  }

  const supabase = {
    _tabelas: tabelas,
    _forcarErro(tabela, erro) {
      if (erro) errosForcados.set(tabela, erro);
      else errosForcados.delete(tabela);
    },
    async rpc() {
      return { data: null, error: { code: "PGRST202", message: "rpc_nao_disponivel_no_mock" } };
    },
    from(nome) {
      if (!tabelas[nome]) tabelas[nome] = [];
      let op = "select";
      let payload = null;
      const filtros = [];
      let lim = null;
      let orderCol = null;
      let orderAsc = true;
      let wantCount = false;
      let returningSelect = false;

      function executar() {
        if (errosForcados.has(nome)) {
          return { data: null, error: errosForcados.get(nome), count: null };
        }
        let rows = aplicarFiltros(tabelas[nome], filtros);

        if (orderCol) {
          rows = [...rows].sort((a, b) => {
            const av = String(a[orderCol] ?? "");
            const bv = String(b[orderCol] ?? "");
            return orderAsc ? av.localeCompare(bv) : bv.localeCompare(av);
          });
        }
        if (lim !== null) rows = rows.slice(0, lim);

        if (op === "select") {
          return { data: rows.map((r) => ({ ...r })), error: null, count: wantCount ? rows.length : null };
        }
        if (op === "insert") {
          const arr = Array.isArray(payload) ? payload : [payload];
          const inseridas = [];
          for (const item of arr) {
            // Simula UNIQUE (user_id, chave_operacao) em operacoes_envio
            if (nome === "operacoes_envio") {
              const dup = tabelas[nome].find(
                (r) => r.user_id === item.user_id && r.chave_operacao === item.chave_operacao
              );
              if (dup) {
                return { data: null, error: { code: "23505", message: "duplicate key operacoes_envio_chave_unica" } };
              }
            }
            const novo = { id: item.id || randomUUID(), ...item };
            tabelas[nome].push(novo);
            inseridas.push({ ...novo });
          }
          return { data: returningSelect ? inseridas : inseridas, error: null };
        }
        if (op === "update") {
          const afetadas = [];
          for (const r of rows) {
            Object.assign(r, payload);
            afetadas.push({ ...r });
          }
          return { data: returningSelect ? afetadas : afetadas, error: null };
        }
        return { data: [], error: null };
      }

      const b = {
        select(_cols = "*", opts = {}) {
          if (op === "insert" || op === "update") returningSelect = true;
          if (opts?.count === "exact") wantCount = true;
          return b;
        },
        insert(dados) { op = "insert"; payload = dados; return b; },
        update(dados) { op = "update"; payload = dados; return b; },
        eq(col, val) { filtros.push({ tipo: "eq", col, val }); return b; },
        is(col, val) { filtros.push({ tipo: "is", col, val }); return b; },
        in(col, vals) { filtros.push({ tipo: "in", col, vals }); return b; },
        not(col, opName, val) { filtros.push({ tipo: "not", col, op: opName, val }); return b; },
        lt(col, val) { filtros.push({ tipo: "lt", col, val }); return b; },
        gte(col, val) { filtros.push({ tipo: "gte", col, val }); return b; },
        or() { return b; },
        order(col, opts = {}) { orderCol = col; orderAsc = opts.ascending !== false; return b; },
        limit(n) { lim = n; return b; },
        async maybeSingle() {
          const res = executar();
          if (res.error) return { data: null, error: res.error };
          return { data: res.data[0] ?? null, error: null };
        },
        async single() {
          const res = executar();
          if (res.error) return { data: null, error: res.error };
          return { data: res.data[0] ?? null, error: res.data[0] ? null : { message: "not_found" } };
        },
        then(resolve, reject) {
          return Promise.resolve(executar()).then(resolve, reject);
        },
      };
      return b;
    },
  };

  return supabase;
}

const USER_ID = "11111111-1111-4111-8111-111111111111";
const CONEXAO_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CONEXAO_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CONVERSA_1 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const GRUPO_TESTE = "120363000000000001@g.us";
const PEDIDO_TEXTO_VALIDO = "MARIA TESTE\n529.982.247-25\nGoiania";

test("P0-1.1 Allana: dois processadores concorrentes não enviam o mesmo pedido duas vezes", async () => {
  process.env.PILOTO_TELEFONES_AUTORIZADOS = "5511900001001";
  const supabase = criarBancoMemoriaP0({
    conversas: [{ id: CONVERSA_1, user_id: USER_ID, telefone: "5511900001001", opt_out: false }],
    allana_solicitacoes: [{
      request_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      user_id: USER_ID,
      cliente_id: "5511900001001",
      conversa_id: CONVERSA_1,
      instancia_origem: CONEXAO_A,
      grupo_jid: GRUPO_TESTE,
      texto_pedido: PEDIDO_TEXTO_VALIDO,
      status: "aguardando_envio",
      estado_despacho: "aguardando_envio",
      mensagem_solicitacao_id: null,
      data_solicitacao: new Date().toISOString(),
    }],
  });

  const envios = [];
  const maestro = {
    async enviarPedidoSimulacaoGrupo(inst, payload) {
      await new Promise((r) => setTimeout(r, 25));
      envios.push({ inst, payload });
      return { ok: true, keyId: `MSG_${envios.length}`, nomeInstancia: "inst_a" };
    },
  };

  const w1 = criarRecepcaoAllana({ supabase, getMaestro: () => maestro, envioAutomatico: true, userId: USER_ID, workerId: "w1" });
  const w2 = criarRecepcaoAllana({ supabase, getMaestro: () => maestro, envioAutomatico: true, userId: USER_ID, workerId: "w2" });
  await Promise.all([w1.despacharPendentes(), w2.despacharPendentes()]);

  assert.equal(envios.length, 1, `Esperado exatamente 1 envio sob concorrência, obteve ${envios.length}`);
});

test("P0-1.2 Allana: novo processo após resultado incerto NÃO reenvia pedido", async () => {
  process.env.PILOTO_TELEFONES_AUTORIZADOS = "5511900001002";
  const supabase = criarBancoMemoriaP0({
    conversas: [{ id: CONVERSA_1, user_id: USER_ID, telefone: "5511900001002", opt_out: false }],
    allana_solicitacoes: [{
      request_id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      user_id: USER_ID,
      cliente_id: "5511900001002",
      conversa_id: CONVERSA_1,
      instancia_origem: CONEXAO_A,
      grupo_jid: GRUPO_TESTE,
      texto_pedido: PEDIDO_TEXTO_VALIDO,
      status: "aguardando_envio",
      estado_despacho: "aguardando_envio",
      mensagem_solicitacao_id: null,
      data_solicitacao: new Date().toISOString(),
    }],
  });

  let tentativas = 0;
  const maestroTimeout = {
    async enviarPedidoSimulacaoGrupo() {
      tentativas++;
      const e = new Error("timeout na Evolution");
      e.resultadoIncerto = true;
      throw e;
    },
  };

  const proc1 = criarRecepcaoAllana({ supabase, getMaestro: () => maestroTimeout, envioAutomatico: true, userId: USER_ID, workerId: "p1" });
  await proc1.despacharPendentes();
  assert.equal(tentativas, 1);

  // Simula reinício do motor (nova instância, memória zerada)
  const proc2 = criarRecepcaoAllana({
    supabase,
    getMaestro: () => ({
      async enviarPedidoSimulacaoGrupo() {
        tentativas++;
        return { ok: true, keyId: "DUP_NAO_PODE", nomeInstancia: "inst_a" };
      },
    }),
    envioAutomatico: true,
    userId: USER_ID,
    workerId: "p2",
  });
  await proc2.despacharPendentes();
  assert.equal(tentativas, 1, "Novo processo NÃO pode reenviar após resultado incerto!");
});

test("P0-1.3 Allana: erro na leitura de opt_out é fail-closed e bloqueia envio", async () => {
  process.env.PILOTO_TELEFONES_AUTORIZADOS = "5511900001003";
  const supabase = criarBancoMemoriaP0({
    allana_solicitacoes: [{
      request_id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      user_id: USER_ID,
      cliente_id: "5511900001003",
      conversa_id: CONVERSA_1,
      instancia_origem: CONEXAO_A,
      grupo_jid: GRUPO_TESTE,
      texto_pedido: PEDIDO_TEXTO_VALIDO,
      status: "aguardando_envio",
      estado_despacho: "aguardando_envio",
      mensagem_solicitacao_id: null,
      data_solicitacao: new Date().toISOString(),
    }],
  });
  supabase._forcarErro("conversas", { message: "supabase_timeout_opt_out" });

  let enviou = 0;
  const r = criarRecepcaoAllana({
    supabase,
    getMaestro: () => ({
      async enviarPedidoSimulacaoGrupo() {
        enviou++;
        return { ok: true, keyId: "NAO_DEVIA", nomeInstancia: "inst_a" };
      },
    }),
    envioAutomatico: true,
    userId: USER_ID,
  });
  await r.despacharPendentes();
  assert.equal(enviou, 0, "Falha ao ler opt_out deve bloquear envio (fail-closed)!");
});

test("P0-1.4 Isolamento WhatsApp: considera todos os números internos inclusive inativos", async () => {
  const supabase = criarBancoMemoriaP0({
    conexoes: [
      { id: CONEXAO_A, user_id: USER_ID, telefone: "5511900009001", ativa: true },
      { id: CONEXAO_B, user_id: USER_ID, telefone: "5511900009002", ativa: false },
    ],
  });
  const ehInterno = criarIsolamentoWhatsApp({ supabase, userId: USER_ID });
  assert.equal(await ehInterno("5511900009001@s.whatsapp.net"), true);
  assert.equal(await ehInterno("5511900009002@s.whatsapp.net"), true, "Instância pausada ainda é número interno!");
  assert.equal(await ehInterno("5511900009999@s.whatsapp.net"), false);
});

test("P0-2.1 Escuta: instância original offline NÃO troca para outro chip nem chama qualquerCliente()", async () => {
  process.env.PILOTO_TELEFONES_AUTORIZADOS = "5511900002001";
  const supabase = criarBancoMemoriaP0({
    conversas: [{
      id: CONVERSA_1,
      user_id: USER_ID,
      telefone: "5511900002001",
      nome: "Cliente Teste",
      id_conexao: CONEXAO_A,
      id_chat: "5511900002001@s.whatsapp.net",
      opt_out: false,
      atender: true,
      so_voce: false,
      estagio: "rascunho_pronto",
    }],
    rascunhos: [{
      id: "12345678-1234-4123-8123-123456789001",
      user_id: USER_ID,
      id_conversa: CONVERSA_1,
      texto_sugerido: "Olá, tudo bem?",
      categoria: "saudacao",
      status: "aprovado",
      automatico: false,
      enviado_em: null,
      estado_envio: ESTADOS_ENVIO.PENDENTE,
      criado_em: new Date().toISOString(),
    }],
  });

  let chamouQualquer = 0;
  let enviouChipB = 0;
  const maestro = {
    clientePara: (id) => (id === CONEXAO_B ? { sendMessage: async () => { enviouChipB++; return { keyId: "B1" }; } } : null),
    qualquerCliente: () => { chamouQualquer++; return { sendMessage: async () => { enviouChipB++; return { keyId: "B2" }; } }; },
  };

  const escuta = criarEscuta({ supabase, fluxo: {}, maestro, userId: USER_ID });
  await escuta.varrerRascunhosAprovados();

  assert.equal(chamouQualquer, 0, "Escuta NUNCA deve chamar qualquerCliente()");
  assert.equal(enviouChipB, 0, "Escuta NUNCA deve enviar pelo chip B uma conversa do chip A");
  assert.equal(supabase._tabelas.rascunhos[0].enviado_em, null, "Rascunho deve permanecer pendente aguardando reconexão");
});

test("P0-2.2 Escuta: erro 404 na instância original NÃO dispara fallback para outro chip sem operacaoEnvio", async () => {
  process.env.PILOTO_TELEFONES_AUTORIZADOS = "5511900002002";
  const supabase = criarBancoMemoriaP0({
    conversas: [{
      id: CONVERSA_1,
      user_id: USER_ID,
      telefone: "5511900002002",
      nome: "Cliente 404",
      id_conexao: CONEXAO_A,
      id_chat: "5511900002002@s.whatsapp.net",
      opt_out: false,
      atender: true,
      so_voce: false,
      estagio: "rascunho_pronto",
    }],
    rascunhos: [{
      id: "12345678-1234-4123-8123-123456789002",
      user_id: USER_ID,
      id_conversa: CONVERSA_1,
      texto_sugerido: "Oi, posso confirmar um detalhe?",
      categoria: "informacao",
      status: "aprovado",
      automatico: false,
      enviado_em: null,
      estado_envio: ESTADOS_ENVIO.PENDENTE,
      criado_em: new Date().toISOString(),
    }],
  });

  let enviouFallback = 0;
  const maestro = {
    clientePara: (id) =>
      id === CONEXAO_A
        ? { sendMessage: async () => { throw new Error("404 instance does not exist"); } }
        : { sendMessage: async () => { enviouFallback++; return { keyId: "FALLBACK_B" }; } },
    qualquerCliente: () => ({ sendMessage: async () => { enviouFallback++; return { keyId: "FALLBACK_B2" }; } }),
  };

  const escuta = criarEscuta({ supabase, fluxo: {}, maestro, userId: USER_ID });
  await escuta.varrerRascunhosAprovados();

  assert.equal(enviouFallback, 0, "Erro 404 NUNCA pode acionar outra instância automaticamente");
});

test("P0-2.3 Seguimento: instância original offline NÃO chama qualquerCliente()", async () => {
  process.env.PILOTO_TELEFONES_AUTORIZADOS = "5511900002003";
  const agora = new Date("2026-12-30T14:00:00-03:00");
  const supabase = criarBancoMemoriaP0({
    conversas: [{
      id: CONVERSA_1,
      user_id: USER_ID,
      telefone: "5511900002003",
      nome: "Cliente Follow",
      id_conexao: CONEXAO_A,
      id_chat: "5511900002003@s.whatsapp.net",
      opt_out: false,
      atender: true,
      seguir: true,
      so_voce: false,
      estagio: "respondido",
      etapa: "conversando",
      ultima_recebida_em: new Date("2026-12-29T10:00:00-03:00").toISOString(),
    }],
    solicitacoes_followup: [{
      id: "22345678-1234-4123-8123-123456789003",
      user_id: USER_ID,
      id_conversa: CONVERSA_1,
      id_conexao: CONEXAO_A,
      mensagem_sugerida: "Oi, conseguiu ver a mensagem?",
      mensagem_aprovada: "Oi, conseguiu ver a mensagem?",
      tentativa: 1,
      status: "aprovada",
      aprovado_em: new Date("2026-12-30T13:00:00-03:00").toISOString(),
      criado_em: new Date("2026-12-30T12:00:00-03:00").toISOString(),
      estado_envio: ESTADOS_ENVIO.PENDENTE,
      enviado_em: null,
    }],
  });

  let chamouQualquer = 0;
  const maestro = {
    clientePara: () => null,
    qualquerCliente: () => { chamouQualquer++; return { sendMessage: async () => ({ keyId: "B" }) }; },
  };

  const seg = criarSeguimento({ supabase, maestro, userId: USER_ID });
  await seg.varrerEnviosAprovados(agora);
  assert.equal(chamouQualquer, 0, "Seguimento NUNCA deve trocar de instância automaticamente");
});

test("P0-2.4 WAHA maestro: clientePara(null) não cai em qualquerCliente()", () => {
  const wm = criarMaestroWaha({ supabase: criarBancoMemoriaP0(), userId: USER_ID });
  assert.equal(wm.clientePara(null), null);
});

test("P0-4.1 Webhook: mensagem manual do Ryan com texto IDÊNTICO ao do bot pausa bot e cancela rascunhos pendentes", async () => {
  const textoIdentico = "Tudo bem! Posso te explicar como funciona a análise?";
  const supabase = criarBancoMemoriaP0({
    conexoes: [{ id: CONEXAO_A, evolution_instancia: "inst_a", apelido: "Linha A", ativa: true }],
    conversas: [{
      id: CONVERSA_1,
      user_id: USER_ID,
      id_conexao: CONEXAO_A,
      telefone: "5511900004001",
      etapa: "em_negociacao",
      estagio: "aguardando_bot",
      so_voce: false,
      ultima_mensagem: textoIdentico,
    }],
    rascunhos: [{
      id: "32345678-1234-4123-8123-123456789001",
      user_id: USER_ID,
      id_conversa: CONVERSA_1,
      texto_sugerido: "Rascunho pendente automático",
      status: "pendente",
      enviado_em: null,
    }],
    solicitacoes_followup: [{
      id: "42345678-1234-4123-8123-123456789001",
      user_id: USER_ID,
      id_conversa: CONVERSA_1,
      status: "aprovada",
      enviado_em: null,
    }],
  });

  const fluxo = {
    async registrar({ texto }) {
      const conv = supabase._tabelas.conversas[0];
      return { ...conv, ultima_mensagem_anterior: texto, jaVista: false };
    },
    async processarRecebida() {
      throw new Error("Não deveria processar fromMe como cliente!");
    },
  };

  const wh = criarServidorWebhook({ fluxo, supabase, webhookSecret: "sec" });
  await wh.processarEvento({
    event: "messages.upsert",
    instance: "inst_a",
    data: [{
      key: { id: "MANUAL_ID_999", remoteJid: "5511900004001@s.whatsapp.net", fromMe: true },
      message: { conversation: textoIdentico },
      messageTimestamp: Math.floor(Date.now() / 1000),
    }],
  });

  assert.equal(supabase._tabelas.conversas[0].so_voce, true, "Mensagem manual idêntica ao texto do bot DEVE pausar o bot!");
  assert.equal(supabase._tabelas.rascunhos[0].status, "descartado", "Envio manual deve cancelar rascunhos pendentes!");
  assert.equal(supabase._tabelas.solicitacoes_followup[0].status, "cancelada", "Envio manual deve cancelar follow-ups pendentes!");
});

test("P0-4.2 Webhook: cliente repetindo texto do bot É processado normalmente", async () => {
  const textoBot = "Posso verificar sua simulação?";
  const supabase = criarBancoMemoriaP0({
    conexoes: [{ id: CONEXAO_A, evolution_instancia: "inst_a", apelido: "Linha A", ativa: true }],
    conversas: [{
      id: CONVERSA_1,
      user_id: USER_ID,
      id_conexao: CONEXAO_A,
      telefone: "5511900004002",
      etapa: "em_negociacao",
      so_voce: false,
      ultima_mensagem: textoBot,
    }],
  });

  let processou = 0;
  const fluxo = {
    async registrar() {
      return { ...supabase._tabelas.conversas[0], ultima_mensagem_anterior: textoBot, jaVista: false };
    },
    async processarRecebida() { processou++; },
  };
  const wh = criarServidorWebhook({ fluxo, supabase, webhookSecret: "sec" });
  await wh.processarEvento({
    event: "messages.upsert",
    instance: "inst_a",
    data: [{
      key: { id: "CLI_REPEAT_1", remoteJid: "5511900004002@s.whatsapp.net", fromMe: false },
      message: { conversation: textoBot },
      messageTimestamp: Math.floor(Date.now() / 1000),
    }],
  });
  assert.equal(processou, 1);
});

test("P0-4.3 Webhook: evento fromMe SEM ID pausa conversa para revisão (autoria DESCONHECIDO)", async () => {
  const supabase = criarBancoMemoriaP0({
    conexoes: [{ id: CONEXAO_A, evolution_instancia: "inst_a", apelido: "Linha A", ativa: true }],
    conversas: [{
      id: CONVERSA_1,
      user_id: USER_ID,
      id_conexao: CONEXAO_A,
      telefone: "5511900004003",
      etapa: "em_negociacao",
      so_voce: false,
      estagio: "aguardando_bot",
    }],
  });
  const fluxo = {
    async registrar() { return { ...supabase._tabelas.conversas[0], jaVista: false }; },
    async processarRecebida() {},
  };
  const wh = criarServidorWebhook({ fluxo, supabase, webhookSecret: "sec" });
  await wh.processarEvento({
    event: "messages.upsert",
    instance: "inst_a",
    data: [{
      key: { remoteJid: "5511900004003@s.whatsapp.net", fromMe: true },
      message: { conversation: "Oi, mensagem sem id" },
      messageTimestamp: Math.floor(Date.now() / 1000),
    }],
  });
  assert.equal(supabase._tabelas.conversas[0].so_voce, true, "fromMe sem ID deve pausar conversa para revisão!");
  assert.equal(supabase._tabelas.conversas[0].estagio, "aguardando_voce");
});

test("P0-4.4 Webhook: mesmo evento entregue por 4 instâncias e mensagem fora de ordem", async () => {
  const supabase = criarBancoMemoriaP0({
    conexoes: [
      { id: CONEXAO_A, evolution_instancia: "inst_1", apelido: "L1", ativa: true },
      { id: CONEXAO_B, evolution_instancia: "inst_2", apelido: "L2", ativa: true },
      { id: "c3", evolution_instancia: "inst_3", apelido: "L3", ativa: true },
      { id: "c4", evolution_instancia: "inst_4", apelido: "L4", ativa: true },
    ],
    conversas: [{ id: CONVERSA_1, user_id: USER_ID, id_conexao: CONEXAO_A, telefone: "5511900004004", etapa: "em_negociacao", so_voce: false }],
  });

  const recebidas = [];
  const fluxo = {
    async registrar({ texto }) { return { ...supabase._tabelas.conversas[0], texto, jaVista: false }; },
    async processarRecebida(_c, texto) { recebidas.push(texto); },
  };
  const wh = criarServidorWebhook({ fluxo, supabase, webhookSecret: "sec" });
  const tsNovo = Math.floor(Date.now() / 1000);
  const ev = (inst, id, txt, ts) => ({
    event: "messages.upsert",
    instance: inst,
    data: [{ key: { id, remoteJid: "5511900004004@s.whatsapp.net", fromMe: false }, message: { conversation: txt }, messageTimestamp: ts }],
  });

  await Promise.all(["inst_1", "inst_2", "inst_3", "inst_4"].map((inst) => wh.processarEvento(ev(inst, "DUP_4_INST", "Quero saber mais", tsNovo))));
  await wh.processarEvento(ev("inst_1", "MSG_VELHA_ATRASADA", "Oi antigo", tsNovo - 120));

  assert.equal(recebidas.length, 1, `Esperado 1 processamento único entre 4 instâncias + fora de ordem, obteve ${recebidas.length}`);
});

test("P0-4.5 Webhook: envio reconhecido via operacoes_envio (VEZ_APROVADO) NÃO pausa o bot", async () => {
  const idEnvio = "VEZ_LEDGER_ID_777";
  idsMensagensEnviadasPorVez.delete(idEnvio);
  const supabase = criarBancoMemoriaP0({
    conexoes: [{ id: CONEXAO_A, evolution_instancia: "inst_a", apelido: "Linha A", ativa: true }],
    conversas: [{ id: CONVERSA_1, user_id: USER_ID, id_conexao: CONEXAO_A, telefone: "5511900004005", etapa: "em_negociacao", so_voce: false }],
    operacoes_envio: [{
      id: randomUUID(),
      user_id: USER_ID,
      id_conversa: CONVERSA_1,
      id_conexao: CONEXAO_A,
      chave_operacao: "rascunho:abc",
      id_mensagem_externo: idEnvio,
      destino: "5511900004005@s.whatsapp.net",
      estado: ESTADOS_ENVIO.CONFIRMADO,
      origem_autoria: "VEZ_APROVADO",
    }],
  });
  const fluxo = {
    async registrar() { return { ...supabase._tabelas.conversas[0], jaVista: false }; },
    async processarRecebida() {},
  };
  const wh = criarServidorWebhook({ fluxo, supabase, webhookSecret: "sec" });
  await wh.processarEvento({
    event: "messages.upsert",
    instance: "inst_a",
    data: [{
      key: { id: idEnvio, remoteJid: "5511900004005@s.whatsapp.net", fromMe: true },
      message: { conversation: "Texto enviado pelo Vez" },
      messageTimestamp: Math.floor(Date.now() / 1000),
    }],
  });
  assert.equal(supabase._tabelas.conversas[0].so_voce, false, "Envio confirmado no ledger persistente NÃO pode pausar o bot");
});

test("P0-5.1 Áudio: persistência bloqueia áudio repetido após reinício e NÃO reenvia áudio incerto como texto", async () => {
  const tmpArq = path.join(os.tmpdir(), `vez_audio_estado_${randomUUID()}.json`);
  const prevArq = process.env.VEZ_ESTADO_AUDIO_ARQUIVO;
  const prevVoz = process.env.VEZ_VOZ_ATIVA;
  const prevModo = process.env.VEZ_VOZ_MODO;
  const prevUrl = process.env.VEZ_VOZ_URL;
  const prevPiloto = process.env.PILOTO_TELEFONES_AUTORIZADOS;
  const origFetch = globalThis.fetch;

  process.env.VEZ_ESTADO_AUDIO_ARQUIVO = tmpArq;
  process.env.VEZ_VOZ_ATIVA = "1";
  process.env.VEZ_VOZ_MODO = "seletivo";
  process.env.VEZ_VOZ_URL = "http://voz-falso.local";
  process.env.PILOTO_TELEFONES_AUTORIZADOS = "5511900005001";

  const textoAudio = "Super entendo o receio, tá cheio de ligação estranha mesmo. Sem cobrança antes e sem pedir senha: tudo passa pelo canal oficial do banco. Quer ver a simulação?";
  globalThis.fetch = async (url) => {
    if (String(url).includes("/biblioteca")) {
      return {
        ok: true,
        async json() {
          return {
            itens: [{
              id: "aud_aprovado_1",
              categoria: "gerado",
              status: "aprovado",
              avaliacao_humana: "natural",
              texto: textoAudio,
              url_ogg: "http://voz-falso.local/a.ogg",
              duracao_seg: 9.2,
            }],
          };
        },
      };
    }
    if (String(url).includes("/gerar")) {
      return {
        ok: true,
        async json() { return { item: { id: "aud_1", url_ogg: "http://voz-falso.local/a.ogg", duracao_seg: 9.2 }, cache_hit: false }; },
      };
    }
    return {
      ok: true,
      async arrayBuffer() { return Buffer.from("OggS_fake_audio").buffer; },
    };
  };

  try {
    const supabase = criarBancoMemoriaP0({
      conversas: [{
        id: CONVERSA_1,
        user_id: USER_ID,
        telefone: "5511900005001",
        nome: "Cliente Audio",
        id_conexao: CONEXAO_A,
        id_chat: "5511900005001@s.whatsapp.net",
        opt_out: false,
        atender: true,
        so_voce: false,
        estagio: "rascunho_pronto",
      }],
      rascunhos: [{
        id: "52345678-1234-4123-8123-123456789001",
        user_id: USER_ID,
        id_conversa: CONVERSA_1,
        texto_sugerido: textoAudio,
        categoria: "objecao",
        status: "aprovado",
        automatico: false,
        enviado_em: null,
        estado_envio: ESTADOS_ENVIO.PENDENTE,
        criado_em: new Date().toISOString(),
      }],
    });

    const audiosEnviados = [];
    const textosEnviados = [];
    const maestro = {
      clientePara: (id) =>
        id === CONEXAO_A
          ? {
              sendAudio: async (_d, b64) => { audiosEnviados.push(b64); return { ok: true, keyId: "AUD_KEY_1" }; },
              sendMessage: async (_d, t) => { textosEnviados.push(t); return { ok: true, keyId: "TXT_KEY_1" }; },
            }
          : null,
    };

    const escuta1 = criarEscuta({ supabase, fluxo: {}, maestro, userId: USER_ID });
    await escuta1.varrerRascunhosAprovados();
    assert.equal(audiosEnviados.length, 1);

    // Simula reinício do motor com novo rascunho de MESMO conteúdo
    supabase._tabelas.rascunhos.push({
      id: "52345678-1234-4123-8123-123456789002",
      user_id: USER_ID,
      id_conversa: CONVERSA_1,
      texto_sugerido: textoAudio,
      categoria: "objecao",
      status: "aprovado",
      automatico: false,
      enviado_em: null,
      estado_envio: ESTADOS_ENVIO.PENDENTE,
      criado_em: new Date().toISOString(),
    });
    const escuta2 = criarEscuta({ supabase, fluxo: {}, maestro, userId: USER_ID });
    await escuta2.varrerRascunhosAprovados();
    assert.equal(audiosEnviados.length, 1, "Após reinício, NÃO pode enviar o mesmo áudio novamente!");
    assert.equal(textosEnviados.length, 0, "Após reinício, NÃO pode reenviar conteúdo já enviado em áudio como texto!");
  } finally {
    globalThis.fetch = origFetch;
    if (prevArq === undefined) delete process.env.VEZ_ESTADO_AUDIO_ARQUIVO; else process.env.VEZ_ESTADO_AUDIO_ARQUIVO = prevArq;
    if (prevVoz === undefined) delete process.env.VEZ_VOZ_ATIVA; else process.env.VEZ_VOZ_ATIVA = prevVoz;
    if (prevModo === undefined) delete process.env.VEZ_VOZ_MODO; else process.env.VEZ_VOZ_MODO = prevModo;
    if (prevUrl === undefined) delete process.env.VEZ_VOZ_URL; else process.env.VEZ_VOZ_URL = prevUrl;
    if (prevPiloto === undefined) delete process.env.PILOTO_TELEFONES_AUTORIZADOS; else process.env.PILOTO_TELEFONES_AUTORIZADOS = prevPiloto;
    try { fs.unlinkSync(tmpArq); } catch {}
  }
});

test("P0-6.1 Bot Master / Listas: sem resposta à abordagem atual ou resposta antiga de outra campanha bloqueia follow-up", () => {
  const agora = new Date("2026-12-30T14:00:00-03:00");
  const base = {
    atender: true,
    seguir: true,
    opt_out: false,
    so_voce: false,
    etapa: "conversando",
    estagio: "respondido",
    followups_enviados: 0,
    ultima_mensagem: "Oi",
    ultima_recebida_em: "2026-12-20T12:00:00Z",
  };

  // Sem resposta nenhuma
  assert.equal(decidirFollowup({ ...base, ultima_recebida_em: null, abordado_em: "2026-12-29T12:00:00Z" }, agora).seguir, false);

  // Resposta antiga em campanha anterior (20/12), nova abordagem em campanha atual (29/12) SEM resposta
  const res = decidirFollowup(
    { ...base, ultima_recebida_em: "2026-12-20T12:00:00Z", abordagem_atual_em: "2026-12-29T12:00:00Z" },
    agora,
    { abordagemAtual: { id_lista: "camp-2", enviada_em: "2026-12-29T12:00:00Z", respondeu: false } }
  );
  assert.equal(res.seguir, false, "Resposta antiga de outra campanha NÃO pode autorizar follow-up da campanha atual!");
});

test("P0-6.2 Portão Bot Master: contato pessoal fora de lista e contato apenas importado ficam bloqueados", async () => {
  const { criarPortaoBotMaster } = await import("../src/integracoes/portao_bot_master.js");
  const portao = criarPortaoBotMaster({
    supabase: criarBancoMemoriaP0({
      bot_master_abordagens: [
        { user_id: USER_ID, telefone: "5511900006001", id_lista: "camp-1", status: "importado", respondeu: false },
        { user_id: USER_ID, telefone: "5511900006002", id_lista: "camp-1", status: "abordagem_enviada", enviada_em: "2026-12-29T10:00:00Z", respondeu: false },
        { user_id: USER_ID, telefone: "5511900006002", id_lista: "camp-2", status: "abordagem_enviada", enviada_em: "2026-12-30T10:00:00Z", respondeu: false },
      ],
    }),
    userId: USER_ID,
    carregarArquivoLocal: () => [],
  });

  const pessoal = await portao.avaliarEntradaCliente({ telefone: "5511900006999", idChat: "5511900006999@s.whatsapp.net" });
  assert.equal(pessoal.autorizado, false);
  assert.equal(pessoal.motivo, "contato_fora_de_lista");

  const apenasImportado = await portao.avaliarElegibilidadeProativa({
    telefone: "5511900006001",
    conversa: { ultima_recebida_em: "2026-12-29T11:00:00Z" },
  });
  assert.equal(apenasImportado.permitido, false);

  const respostaAntiga = await portao.avaliarElegibilidadeProativa({
    telefone: "5511900006002",
    conversa: { ultima_recebida_em: "2026-12-29T15:00:00Z" },
  });
  assert.equal(respostaAntiga.permitido, false);
  assert.equal(respostaAntiga.motivo, "resposta_antiga_outra_campanha");
});
