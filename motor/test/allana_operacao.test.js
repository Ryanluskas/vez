import assert from "node:assert/strict";
import test from "node:test";
import { formatarCpf, montarPedidoAllana, interpretarAllana, compararAlternativas } from "../../painel/lib/operacao/allana.mjs";
import { calcularRefinanciamento, paraCentavos } from "../../painel/lib/operacao/financeiro.mjs";
import { montarTextoCorrentista, validarMargem } from "../../painel/lib/operacao/dossie.mjs";
import { criarIsolamentoWhatsApp, criarRecepcaoAllana, extrairGrupoEvolution, extrairGrupoWaha, idMensagemGrupo } from "../src/allana/recepcao.js";
import { criarServidorWebhook } from "../src/evolution/webhook.js";

export const LEGENDA = [
  "Nome do cliente: CLIENTE DE TESTE", "Margem: R$ 276,96", "Contratos vantajosos:",
  "• Santander — Contrato 6****07", "Parcela: R$ 151,51", "Saldo: R$ 1.013,23", "Taxa atual: 1,57%",
  "• Santander — Contrato 00002", "Parcela: R$ 320,00",
  "Simulação em 120x", "Liberação total: R$ 7.403,99", "Líquido cliente: R$ 4.590,47",
  "Simulação em 144x", "Liberação total: R$ 8.169,19", "Líquido cliente: R$ 4.084,60", "REQ012179",
].join("\n");

test("pedido de três linhas preserva o CPF e recusa CPF inválido ou campos injetados", () => {
  assert.equal(montarPedidoAllana({ nome: "Cliente de Teste", cpf: "01234567890", cidade: "Araguaína" }),
    "CLIENTE DE TESTE\n012.345.678-90\nAraguaína");
  assert.equal(formatarCpf("000.000.000-00"), null);
  assert.equal(formatarCpf("012.345.678-91"), null);
  assert.equal(montarPedidoAllana({ nome: "Cliente\nTeste", cpf: "01234567890", cidade: "Araguaína" }), null);
});

test("PS é arredondada primeiro, com a mesma versão em todas as faixas e prazos", () => {
  for (const [bruto, liquido, ps] of [[50000,30000,20000], [799999,479999,320000], [800000,480000,320000],
    [800001,480001,320000], [5000000,3000000,2000000], [740399,444239,296160], [816919,490151,326768]]) {
    const calc = calcularRefinanciamento(bruto);
    assert.deepEqual([calc.liquidoCentavos, calc.psCentavos], [liquido, ps]);
    assert.equal(calc.liquidoCentavos + calc.psCentavos, bruto);
  }
  assert.equal(paraCentavos("R$ 1.013,23"), 101323);
  assert.equal(paraCentavos("- R$ 38,03".replace("- R$", "R$ -")), -3803);
});

test("Allana com dois prazos preserva líquido original, máscara, taxa atual e divergência", () => {
  const resultado = interpretarAllana(LEGENDA);
  assert.equal(resultado.estado, "divergencia_comercial");
  assert.equal(resultado.original.margemCentavos, 27696);
  assert.equal(resultado.original.contratos.length, 2);
  assert.equal(resultado.original.contratos[0].numeroMascarado, "6****07");
  assert.equal(resultado.original.contratos[0].numeroCompleto, null);
  assert.equal(resultado.original.contratos[0].taxaAtualPercentual, "1.57");
  assert.equal(resultado.original.contratos[1].numeroCompleto, "00002");
  assert.equal(resultado.original.alternativas[0].taxaProposta, null);
  const [a, b] = resultado.recalculadas;
  assert.equal(a.liquidoOriginalCentavos - b.liquidoOriginalCentavos, 50587);
  assert.deepEqual(compararAlternativas(resultado.recalculadas), {
    maiorLiquido: 490151, menorPrazo: 120, menorParcela: null, menorCustoTotal: null, diferencaLiquido: 45912,
  });
});

test("fallback real da Allana, um prazo de cada vez e regras antigas 50/50 e 62/38", () => {
  for (const prazo of [120, 144]) {
    for (const [liquido, ps] of [["500,00", "500,00"], ["620,00", "380,00"]]) {
      const resultado = interpretarAllana(`*Comparação de refinanciamento*\n${prazo}x · Elegibilidade confirmada\nSimulação com liberação\nLiberação R$ 1.000,00 · Líquido do cliente R$ ${liquido}\nParte da empresa R$ ${ps}\nIncluídos Contrato 1 (seleção automática)\n🆔 REQ000001`);
      assert.equal(resultado.estado, "divergencia_comercial");
      assert.deepEqual(resultado.recalculadas.map((a) => a.prazo), [prazo]);
      assert.equal(resultado.recalculadas[0].liquidoCentavos, 60000);
    }
  }
  const legendaCurta = interpretarAllana("*Comparação de refinanciamento em 120x e 144x* · Cliente Teste\nREQ000002");
  assert.equal(legendaCurta.estado, "revisao");
  assert.deepEqual(legendaCurta.recalculadas, []);
  assert.equal(interpretarAllana(LEGENDA.replace("REQ012179", "")).estado, "revisao");
  assert.equal(interpretarAllana(LEGENDA + "\nREQ000001").estado, "revisao");
  assert.equal(interpretarAllana(LEGENDA.replace("Liberação total: R$ 7.403,99", "Liberação total: R$ 7.403,99\nLiberação total: R$ 8.403,99")).estado, "revisao");
});

test("negativas e erros são classificados sem reapresentação automática", () => {
  for (const [texto, codigo, tecnica] of [
    ["NEGADO PELA POLÍTICA DE CRÉDITO\nNÃO PASSÍVEL A DECISÃO MANUAL", "negativa_credito", false],
    ["MATRÍCULA REJEITADA", "matricula_rejeitada", true], ["SEM CONTRATOS VANTAJOSOS", "sem_contratos_vantajosos", false],
    ["SEM CONTRATOS", "sem_contratos", false], ["CLIENTE NÃO LOCALIZADO", "cliente_nao_localizado", true],
    ["DADOS INCONSISTENTES", "dados_inconsistentes", true], ["RESTRIÇÃO", "restricao", false],
    ["ERRO DE PROCESSAMENTO", "erro_processamento", true], ["BANCO INDISPONÍVEL", "banco_indisponivel", true],
    ["SIMULAÇÃO EXPIRADA", "expirada", true], ["Margem: R$ -12,34", "margem_negativa", true],
  ]) {
    const r = interpretarAllana(`${texto}\nREQ000001`);
    assert.equal(r.estado, "negativa");
    assert.deepEqual([r.negativas[0].codigo, r.negativas[0].revisaoTecnica], [codigo, tecnica]);
  }
});

test("margem positiva parte de zero e só usa o valor específico confirmado e simulado", () => {
  assert.equal(validarMargem({ disponivel: 27696 }).utilizada, 0);
  assert.equal(validarMargem({ disponivel: 27696, solicitada: 15000 }).valido, false);
  assert.equal(validarMargem({ disponivel: -1 }).valido, false);
  for (const valor of [15000, 27696]) {
    const autorizacao = { disponivel: 27696, solicitada: valor, confirmada: valor, simulada: valor, solicitacaoId: "m1", impactoId: "m2", confirmacaoId: "m3", revisada: true };
    assert.equal(validarMargem(autorizacao).utilizada, valor);
    assert.equal(validarMargem({ ...autorizacao, simulada: 0 }).valido, false);
    assert.equal(validarMargem({ ...autorizacao, confirmacaoId: "m1" }).valido, false);
  }
});

test("texto correntista exige fonte, número completo, soma e igualdade bruto = líquido + PS", () => {
  const dados = { nome: "Cliente Teste", cpf: "012.345.678-90", rg: "00070", telefone: "5562000000001", nascimento: "12/01/1980",
    matricula: "00010", endereco: "Rua de Teste, 1", banco: "Santander", cidade: "Araguaína", agencia: "0001", conta: "00002-1" };
  const fontes = Object.fromEntries([...Object.keys(dados), "ps", "contratos", "margemAtual"].map((chave) => [chave, "Conferência sintética"]));
  const insumo = { dados, fontes, contratos: [{ numero: "00013", parcelaCentavos: 15151 }, { numero: "00014", parcelaCentavos: 32000 }],
    financeiro: calcularRefinanciamento(740399), margemDisponivel: 27696, margemUtilizada: 0, totalDeclarado: 47151 };
  const completo = montarTextoCorrentista(insumo);
  assert.equal(completo.completo, true);
  assert.match(completo.final, /^TEXTO CORRENTISTA\nBanco: Santander\n\n\*Prefeitura de Araguaína\*/);
  assert.match(completo.final, /- USAR R\$ 0,00 DE MARGEM\n- SANTANDER AG: 0001 \/ Cc: 00002-1/);
  assert.match(completo.final, /\*Parcelas\*: 2\n\nR\$ 151,51 - n° 00013\nR\$ 320,00 - n° 00014\n\nValor total parcelas: R\$ 471,51/);
  assert.equal(montarTextoCorrentista({ ...insumo, fontes: {} }).final, null);
  assert.equal(montarTextoCorrentista({ ...insumo, contratos: [{ numero: "01****2", parcelaCentavos: 47151 }] }).final, null);
  assert.equal(montarTextoCorrentista({ ...insumo, totalDeclarado: 47150 }).final, null);
  assert.equal(montarTextoCorrentista({ ...insumo, financeiro: { ...insumo.financeiro, psCentavos: 1 } }).final, null);
});

test("webhook isola grupo, números próprios e aliases; citação WAHA usa a chave canônica", async () => {
  const grupo = "123456789@g.us";
  const allana = [];
  const isolamento = criarIsolamentoWhatsApp({ userId: "teste", aliases: "10001@lid", supabase: { from: () => ({ select: () => ({ eq: async () => ({ data: [{ telefone: "5562000000002" }] }) }) }) } });
  assert.equal(await isolamento("5562000000002@c.us"), true);
  assert.equal(await isolamento("10001@lid"), true);
  assert.equal(await isolamento("5562000000003@c.us"), false);
  const waha = extrairGrupoWaha({ id: `false_${grupo}_RESPOSTA_77`, replyTo: { id: `true_${grupo}_PEDIDO` }, participant: "10001@lid" }, grupo, "w1");
  assert.equal(idMensagemGrupo(waha.citada, grupo), "PEDIDO");
  assert.equal(idMensagemGrupo(waha.citada, "999@g.us"), null);
  const item = { key: { remoteJid: grupo, participant: "10001@lid", id: "RESPOSTA" }, message: { imageMessage: { caption: "REQ000001", contextInfo: { stanzaId: "PEDIDO" } } } };
  assert.equal(extrairGrupoEvolution(item, "e1").citada, "PEDIDO");
  const webhook = criarServidorWebhook({ webhookSecret: "local-sintetico", allana: { receber: async (e) => allana.push(e) }, identidadeInterna: isolamento,
    fluxo: { registrar: () => assert.fail("Grupo e identidades internas não passam pelo atendimento") } });
  await webhook.processarEvento({ event: "messages.upsert", instance: "e1", data: [item, { key: { remoteJid: "5562000000002@s.whatsapp.net", id: "LOOP", fromMe: false } }] });
  assert.equal(allana.length, 1);
  assert.equal(allana[0].texto, "REQ000001");
});

test("despacharPendentes envia pedido válido de 3 linhas no piloto, registra keyId e não duplica", async () => {
  const prevPiloto = process.env.VEZ_MODO_PILOTO_OBRIGATORIO;
  const prevAllow = process.env.PILOTO_TELEFONES_AUTORIZADOS;
  process.env.VEZ_MODO_PILOTO_OBRIGATORIO = "1";
  process.env.PILOTO_TELEFONES_AUTORIZADOS = "5511900001122";
  try {
    const enviados = [];
    const rpcs = [];
    const pedido = {
      request_id: "req-1",
      cliente_id: "5511900001122",
      conversa_id: "conv-1",
      instancia_origem: "cnx-1",
      grupo_jid: "120363000000000001@g.us",
      texto_pedido: "MARIA DA SILVA TESTE\n529.982.247-25\nGoiânia",
      status: "aguardando_envio",
      mensagem_solicitacao_id: null,
    };
    const operacoes = new Map();
    const supabase = {
      from(tabela) {
        if (tabela === "allana_solicitacoes") {
          return {
            select: () => ({
              eq: () => ({
                is: () => ({
                  order: () => ({
                    limit: async () => ({
                      data: pedido.status === "aguardando_envio" && !pedido.mensagem_solicitacao_id ? [{ ...pedido }] : [],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
            update(campos) {
              return {
                eq: async (_c, val) => {
                  if (val === pedido.request_id) Object.assign(pedido, campos);
                  return { error: null };
                },
              };
            },
          };
        }
        if (tabela === "operacoes_envio") {
          return {
            select: () => ({
              eq: (_c, val) => ({
                maybeSingle: async () => ({ data: operacoes.get(val) || null, error: null }),
              }),
            }),
            insert(row) {
              return {
                select: () => ({
                  maybeSingle: async () => {
                    if (operacoes.has(row.chave_operacao)) {
                      return { data: null, error: { code: "23505", message: "duplicate key" } };
                    }
                    operacoes.set(row.chave_operacao, { ...row });
                    return { data: { ...row }, error: null };
                  },
                }),
              };
            },
            update(campos) {
              return {
                eq: (_c, val) => {
                  const cur = operacoes.get(val);
                  if (cur) Object.assign(cur, campos);
                  return {
                    eq: async () => ({ error: null }),
                    select: async () => ({ data: cur ? [cur] : [], error: null }),
                  };
                },
              };
            },
          };
        }
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { id: "conv-1", opt_out: false }, error: null }),
            }),
          }),
        };
      },
      async rpc(nome, params) {
        if (nome === "allana_reservar_envio" || nome === "allana_atualizar_despacho") {
          return { data: null, error: { code: "42883", message: "function does not exist" } };
        }
        rpcs.push({ nome, params });
        return { data: "pedido_identificado", error: null };
      },
    };
    const maestro = {
      async enviarPedidoSimulacaoGrupo(idConexao, payload) {
        enviados.push({ idConexao, ...payload });
        return { ok: true, keyId: "KEY_SIM_1", nomeInstancia: "vez_d0c6e0c657" };
      },
    };
    const recepcao = criarRecepcaoAllana({
      supabase,
      getMaestro: () => maestro,
      tipoProvedor: "evolution",
      envioAutomatico: true,
    });
    await recepcao.despacharPendentes();
    await recepcao.despacharPendentes();
    assert.equal(enviados.length, 1);
    assert.equal(enviados[0].idConexao, "cnx-1");
    assert.equal(enviados[0].grupoJid, "120363000000000001@g.us");
    assert.equal(enviados[0].textoPedido, pedido.texto_pedido);
    assert.equal(rpcs.length, 1);
    assert.equal(rpcs[0].nome, "allana_receber");
    assert.equal(rpcs[0].params.p_propria, true);
    assert.equal(rpcs[0].params.p_mensagem, "KEY_SIM_1");
  } finally {
    if (prevPiloto === undefined) delete process.env.VEZ_MODO_PILOTO_OBRIGATORIO;
    else process.env.VEZ_MODO_PILOTO_OBRIGATORIO = prevPiloto;
    if (prevAllow === undefined) delete process.env.PILOTO_TELEFONES_AUTORIZADOS;
    else process.env.PILOTO_TELEFONES_AUTORIZADOS = prevAllow;
  }
});

test("despacharPendentes bloqueia fora do piloto, opt-out e pedido inválido", async () => {
  const prevPiloto = process.env.VEZ_MODO_PILOTO_OBRIGATORIO;
  const prevAllow = process.env.PILOTO_TELEFONES_AUTORIZADOS;
  process.env.VEZ_MODO_PILOTO_OBRIGATORIO = "1";
  process.env.PILOTO_TELEFONES_AUTORIZADOS = "5511900001122";
  try {
    const enviados = [];
    const pedidos = [
      {
        request_id: "req-fora-piloto",
        cliente_id: "5562999999999",
        conversa_id: "conv-fora",
        instancia_origem: "cnx-1",
        grupo_jid: "120363000000000001@g.us",
        texto_pedido: "MARIA DA SILVA TESTE\n529.982.247-25\nGoiânia",
        status: "aguardando_envio",
        mensagem_solicitacao_id: null,
      },
      {
        request_id: "req-optout",
        cliente_id: "5511900001122",
        conversa_id: "conv-optout",
        instancia_origem: "cnx-1",
        grupo_jid: "120363000000000001@g.us",
        texto_pedido: "MARIA DA SILVA TESTE\n529.982.247-25\nGoiânia",
        status: "aguardando_envio",
        mensagem_solicitacao_id: null,
      },
      {
        request_id: "req-invalido",
        cliente_id: "5511900001122",
        conversa_id: "conv-ok",
        instancia_origem: "cnx-1",
        grupo_jid: "120363000000000001@g.us",
        texto_pedido: "texto livre com documento",
        status: "aguardando_envio",
        mensagem_solicitacao_id: null,
      },
    ];
    const supabase = {
      from(tabela) {
        if (tabela === "allana_solicitacoes") {
          return {
            select: () => ({
              eq: () => ({
                is: () => ({
                  order: () => ({
                    limit: async () => ({ data: pedidos, error: null }),
                  }),
                }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: (_campo, val) => ({
              maybeSingle: async () => ({
                data: { id: val, opt_out: val === "conv-optout" },
                error: null,
              }),
            }),
          }),
        };
      },
      async rpc() {
        return { data: "ignorado", error: null };
      },
    };
    const maestro = {
      async enviarPedidoSimulacaoGrupo(idConexao, payload) {
        enviados.push({ idConexao, ...payload });
        return { ok: true, keyId: "NUNCA_DEVE_SAIR", nomeInstancia: "vez_d0c6e0c657" };
      },
    };
    const recepcao = criarRecepcaoAllana({
      supabase,
      getMaestro: () => maestro,
      tipoProvedor: "evolution",
      envioAutomatico: true,
    });
    await recepcao.despacharPendentes();
    assert.equal(enviados.length, 0);
  } finally {
    if (prevPiloto === undefined) delete process.env.VEZ_MODO_PILOTO_OBRIGATORIO;
    else process.env.VEZ_MODO_PILOTO_OBRIGATORIO = prevPiloto;
    if (prevAllow === undefined) delete process.env.PILOTO_TELEFONES_AUTORIZADOS;
    else process.env.PILOTO_TELEFONES_AUTORIZADOS = prevAllow;
  }
});
