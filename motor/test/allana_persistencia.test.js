import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { interpretarAllana } from "../../painel/lib/operacao/allana.mjs";
import { REGRA_REFINANCIAMENTO } from "../../painel/lib/operacao/financeiro.mjs";
import { montarTextoCorrentista } from "../../painel/lib/operacao/dossie.mjs";
import { criarRecepcaoAllana } from "../src/allana/recepcao.js";

const url = process.env.VEZ_ALLANA_TEST_PG;

test("Postgres isolado: 4 origens, deduplicação concorrente, fila após reinício e dossiê governado", { skip: !url }, async (t) => {
  const alvo = new URL(url);
  assert.ok(["127.0.0.1", "localhost"].includes(alvo.hostname) && alvo.pathname === "/vez_allana_test");
  const db = new pg.Pool({ connectionString: url });
  t.after(() => db.end());
  await db.query(`
    do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
    do $$ begin create role anon; exception when duplicate_object then null; end $$;
    create schema if not exists auth;
    create table if not exists auth.users(id uuid primary key);
    create or replace function auth.uid() returns uuid language sql stable as
      'select nullif(current_setting(''test.allana_uid'', true), '''')::uuid';
    grant usage on schema auth to authenticated, anon;
    create table if not exists public.conexoes(id uuid primary key, user_id uuid, ativa boolean, telefone text,
      evolution_instancia text, waha_session text, tipo_provedor text);
    create table if not exists public.conversas(id uuid primary key, user_id uuid, id_conexao uuid, telefone text, id_chat text,
      opt_out boolean default false);
    create table if not exists public.mensagens(id uuid primary key, user_id uuid, id_conversa uuid, direcao text,
      criado_em timestamptz default now(), texto text default 'mensagem sintética');
  `);
  const migracao = await readFile(new URL("../../banco/29_operacao_allana.sql", import.meta.url), "utf8");
  await db.query(migracao);
  await db.query(migracao);
  const dono = randomUUID();
  const outro = randomUUID();
  const conexoes = Array.from({ length: 4 }, () => randomUUID());
  const grupo = "123456789@g.us";
  const remetente = "5562000000000@s.whatsapp.net";
  const nomes = ["Cliente Sintético Um", "Cliente Sintético Dois", "Cliente Sintético Três", "Cliente Sintético Quatro"];
  const cpfs = ["012.345.678-90", "111.444.777-35", "529.982.247-25", "123.456.789-09"];
  const prefixo = dono.slice(0, 8);
  const origens = conexoes.map((_, i) => `${prefixo}-${i}`);
  const conversa = conexoes.map(() => randomUUID());
  const permissao = conversa.map(() => randomUUID());
  const proc = {
    allana_receber: "allana_receber($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
    allana_reservar: "allana_reservar()",
    allana_concluir_resposta: "allana_concluir_resposta($1,$2,$3,$4)",
  };

  async function como(usuario, sql, valores = []) {
    const con = await db.connect();
    try {
      await con.query("begin");
      await con.query("set local role authenticated");
      await con.query("select set_config('test.allana_uid',$1,true)", [usuario]);
      const resposta = await con.query(sql, valores);
      await con.query("commit");
      return resposta.rows;
    } catch (erro) {
      await con.query("rollback");
      throw erro;
    } finally { con.release(); }
  }
  const consultar = (sql, args) => como(dono, sql, args);
  const supabase = { async rpc(nome, params = {}) {
    const asTabela = nome === "allana_reservar";
    const rows = await consultar(`select ${asTabela ? "* from" : ""} ${proc[nome]}${asTabela ? "" : " as valor"}`, Object.values(params));
    return { data: asTabela ? rows : rows[0].valor, error: null };
  } };
  const criarMotor = () => criarRecepcaoAllana({ supabase });
  await db.query("insert into auth.users values($1),($2)", [dono, outro]);
  for (const [i, id] of conexoes.entries()) {
    await db.query("insert into conexoes values($1,$2,true,$3,$4,null,'evolution')", [id, dono, `556200000010${i}`, origens[i]]);
    await db.query("insert into conversas values($1,$2,$3,$4,$4 || '@s.whatsapp.net',false)", [conversa[i], dono, id, `556200000020${i}`]);
    await db.query("insert into mensagens(id,user_id,id_conversa,direcao) values($1,$2,$3,'recebida')", [permissao[i], dono, conversa[i]]);
  }
  await db.query("insert into allana_configuracao(user_id,grupo_jid,remetentes,conexoes) values($1,$2,$3,$4)", [dono, grupo, [remetente], conexoes]);
  const conversaDuplicada = randomUUID();
  await db.query("insert into conversas values($1,$2,$3,'5562000000200','5562000000200@c.us',false)",
    [conversaDuplicada, dono, conexoes[1]]);
  const autorizar = async (id) => (await consultar("select allana_autorizar_atendimento($1) as ok", [id]))[0].ok;
  const autorizarSimultaneo = await Promise.all([autorizar(conversa[0]), autorizar(conversaDuplicada)]);
  assert.equal(autorizarSimultaneo.filter(Boolean).length, 1);
  await db.query("update conversas set opt_out = true where id = $1", [conversaDuplicada]);
  assert.equal(await autorizar(conversa[0]), false);
  await db.query("update conversas set opt_out = false where id = $1", [conversaDuplicada]);
  const pedidos = await Promise.all(conversa.map(async (id, i) => (await consultar(
    "select allana_criar($1,$2,$3,$4,'Araguaína','Prefeitura de Araguaína') as id", [id, permissao[i], nomes[i], cpfs[i]]))[0].id));
  await assert.rejects(consultar("select allana_criar($1,$2,$3,$4,'Araguaína','Prefeitura de Araguaína')", [conversa[1], permissao[1], nomes[1], cpfs[0]]), { code: "23505" });
  const todos = await consultar("select request_id,texto_pedido from allana_solicitacoes");
  const motor = criarMotor();
  for (const [i, pedido] of pedidos.entries()) {
    const texto = todos.find((linha) => linha.request_id === pedido).texto_pedido;
    assert.equal(await motor.receber({ id: `PEDIDO-${i}`, provedor: "evolution", instancia: origens[i], grupo,
      remetentes: [], propria: true, imagem: false, texto }), "pedido_identificado");
  }

  const resposta = (i, instancia, overrides = {}) => ({ provedor: "evolution", instancia: origens[instancia], grupo,
    id: `RES-${i}-${instancia}`, citada: `PEDIDO-${i}`, remetentes: [remetente], propria: false, imagem: false,
    texto: `Margem: R$ 276,96\nSimulação em 120x\nLiberação total: R$ 7.403,99\nLíquido cliente: R$ 4.590,47\nREQ00000${i + 1}`,
    ...overrides });
  assert.equal(await motor.receber(resposta(0, 0, { citada: "OUTRO-CONSULTOR" })), "citacao_desconhecida");
  assert.equal(await motor.receber(resposta(0, 0, { remetentes: ["5562000100000@c.us"] })), "ignorado");
  assert.equal(await motor.receber(resposta(0, 0, { citada: null })), "ignorado");
  const concorrentes = await Promise.all(origens.map((_, j) => criarMotor().receber(resposta(3, j))));
  assert.equal(concorrentes.filter((r) => r === "enfileirada").length, 1);
  assert.equal(concorrentes.filter((r) => r === "duplicada").length, 3);
  // A ordem dos retornos difere da ordem dos pedidos; a fila sobrevive à troca de processo.
  await motor.receber(resposta(2, 0));
  await motor.receber(resposta(0, 1));
  await motor.receber(resposta(1, 2, { texto: resposta(1, 2).texto.replace("REQ000002", "REQ000004") }));
  const reservada = (await consultar("select * from allana_reservar()"))[0];
  await db.query("update allana_respostas set reservado_em = now() - interval '3 minutes' where id = $1", [reservada.id]);
  await Promise.all([criarMotor().drenar(), criarMotor().drenar()]);
  await criarMotor().drenar();
  const resultados = await consultar("select request_id, req_allana, versao, status from allana_solicitacoes");
  assert.equal(resultados.length, 4);
  assert.deepEqual(pedidos.map((p) => resultados.find((r) => r.request_id === p).req_allana), ["REQ000001", null, "REQ000003", "REQ000004"]);
  assert.ok(resultados.every((r) => r.versao === 1));
  assert.equal(resultados.find((r) => r.request_id === pedidos[1]).status, "revisao");
  assert.equal(await autorizar(conversa[0]), true);
  assert.equal(await autorizar(conversaDuplicada), false);
  assert.equal((await como(outro, "select request_id from allana_solicitacoes")).length, 0);
  await assert.rejects(como(dono, "update allana_solicitacoes set status='pronto_crm'"), { code: "42501" });
  await assert.rejects(consultar("select allana_operar($1,1,'divergencia_comercial','encaminhar')", [pedidos[0]]), /indisponível/);
  const operar = (estado, acao, dados = {}) => consultar("select allana_operar($1,1,$2,$3,$4) as status", [pedidos[0], estado, acao, dados]);
  const texto = "Apresentação sintética conferida";
  await assert.rejects(operar("divergencia_comercial", "aprovar", { prazo: 120, checado: false }), /conferência/);
  assert.equal((await operar("divergencia_comercial", "aprovar", { prazo: 120, checado: true, texto,
    validade: new Date(Date.now() + 86400000), margemUtilizada: 0 }))[0].status, "proposta_aprovada");
  const enviada = randomUUID();
  const confirmada = randomUUID();
  await db.query("insert into mensagens(id,user_id,id_conversa,direcao,texto) values($1,$2,$3,'enviada',$4)", [enviada, dono, conversa[0], texto]);
  await operar("proposta_aprovada", "apresentada", { mensagem: enviada });
  await db.query("insert into mensagens(id,user_id,id_conversa,direcao) values($1,$2,$3,'recebida')", [confirmada, dono, conversa[0]]);
  await operar("proposta_apresentada", "confirmar", { mensagem: confirmada, checado: true });
  await assert.rejects(operar("aguardando_documentos", "dossie", { completo: true, previa: "TEXTO CORRENTISTA\nSINTÉTICO" }), /incompleto/);
  const cadastro = { banco: "Santander", cidade: "Araguaína", nome: nomes[0], cpf: cpfs[0], rg: "00001",
    telefone: "5562000000200", nascimento: "12/01/1980", matricula: "00002", endereco: "Rua de Teste, 1", agencia: "0003", conta: "00004" };
  const fontes = Object.fromEntries([...Object.keys(cadastro), "ps", "contratos", "margemAtual"].map((k) => [k, "Teste"]));
  const dossie = montarTextoCorrentista({ dados: cadastro, fontes, contratos: [{ numero: "00013", parcelaCentavos: 15151 }],
    financeiro: staleFinanceiro(), margemDisponivel: 27696, margemUtilizada: 0 });
  function staleFinanceiro() { return interpretarAllana(resposta(0, 0).texto).recalculadas[0]; }
  await operar("aguardando_documentos", "dossie", { ...dossie, dados: cadastro, fontes, contratosTexto: "00013 | 151,51" });
  await assert.rejects(operar("aguardando_conferencia", "conferir", { checado: true }), /documentos obrigatórios/);
  for (const tipo of ["documento_foto", "comprovante_endereco", "extrato_margem", "contratos", "dados_bancarios", "contracheque"]) {
    await consultar("select allana_documento($1,$2,'recebido','teste.pdf','application/pdf',$3)", [pedidos[0], tipo, Buffer.from("%PDF-1.7\nTeste sintético").toString("base64")]);
    await consultar("select allana_documento($1,$2,'validado')", [pedidos[0], tipo]);
  }
  assert.equal((await operar("aguardando_conferencia", "conferir", { checado: true }))[0].status, "pronto_crm");
  assert.equal((await consultar("select jsonb_array_length(arquivos) as total from allana_exportar($1)", [pedidos[0]]))[0].total, 6);
  assert.equal((await como(outro, "select * from allana_exportar($1)", [pedidos[0]])).length, 0);
  assert.equal((await operar("pronto_crm", "encaminhar"))[0].status, "encaminhado_crm");
  assert.equal((await operar("encaminhado_crm", "finalizar", { comissaoCentavos: 12000 }))[0].status, "finalizado");
  const [indicadores] = await consultar("select allana_indicadores() as dados");
  assert.equal(indicadores.dados.comissaoConfirmada, 12000);
  assert.equal(indicadores.dados.psConfirmada, 296160);
  const ajuste = resposta(2, 1, { id: "AJUSTE-INDEPENDENTE", texto: resposta(2, 1).texto.replace("7.403,99", "7.503,99") });
  await consultar("select allana_operar($1,1,'divergencia_comercial','aprovar',$2)", [pedidos[2], {
    prazo: 120, checado: true, texto, validade: new Date(Date.now() + 86400000), margemUtilizada: 0,
  }]);
  assert.equal(await motor.receber(ajuste), "enfileirada");
  const [invalidada] = await consultar("select status,proposta from allana_solicitacoes where request_id = $1", [pedidos[2]]);
  assert.equal(invalidada.status, "validando");
  assert.equal(invalidada.proposta, null);
  await criarMotor().drenar();
  const [revisada] = await consultar("select status,versao from allana_solicitacoes where request_id = $1", [pedidos[2]]);
  assert.deepEqual(revisada, { status: "revisao", versao: 2 });
  await db.query("update allana_configuracao set janela_resposta_minutos = 60 where user_id = $1", [dono]);
  await db.query("update allana_solicitacoes set data_solicitacao = now() - interval '2 hours' where request_id = $1", [pedidos[3]]);
  await motor.receber(resposta(3, 1, { id: "RETORNO-ATRASADO", texto: resposta(3, 1).texto.replace("7.403,99", "7.503,99") }));
  await criarMotor().drenar();
  assert.equal((await consultar("select status from allana_solicitacoes where request_id = $1", [pedidos[3]]))[0].status, "expirada");

  // Reserva anterior não pode concluir depois de uma nova tentativa.
  const stale = interpretarAllana(resposta(3, 0).texto);
  assert.equal((await consultar("select allana_concluir_resposta($1,$2,$3,$4) as ok", [reservada.id, reservada.reserva, stale, REGRA_REFINANCIAMENTO.versao]))[0].ok, false);
});
