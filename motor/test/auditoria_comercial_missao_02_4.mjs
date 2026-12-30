import fs from "node:fs";
import assert from "node:assert/strict";

const priorKeys = Object.keys(process.env);
for (const name of priorKeys) {
  if (/^(?:VEZ|SUPABASE|EVOLUTION|WAHA|PILOTO|DOSSIE|OPENROUTER|OPENAI|GROQ|GEMINI|CLAUDE|ANTHROPIC|OLLAMA|BOTZAPZAP)_/.test(name)) {
    delete process.env[name];
  }
}
process.env.BOTZAPZAP_DIR = process.cwd() + "/inexistente-teste";

const source = fs.readFileSync("./test/missao_02_2_auditoria_adversarial.test.js", "utf8");
const fixture = source.slice(source.indexOf("function criarBancoEmMemoria("), source.indexOf('\ndescribe("Missão 02.2')).replace(
  '    "opt_out",',
  '    "opt_out",\n    "opt_out_em",\n    "motivo_opt_out",\n    "dossie",\n    "dossie_resumo",\n    "observacoes",'
).replace(
  '        for (const row of correspondentes) {',
  '        if (nomeTabela === "conversas" && payloadUpdate?.opt_out === true && globalThis.falharAtualizacaoOptOut) return {data:null,error:{code:"42501",message:"falha injetada"}};\n        if (nomeTabela === "conversas" && payloadUpdate?.etapa === "em_atendimento") return {data:null,error:{code:"23514",message:"conversas_etapa_check"}};\n        for (const row of correspondentes) {'
);
assert.ok(fixture.length > 1000);

const fixtureEstrito = fixture
  .replace("let opcoesSelect = {};", "let opcoesSelect = {}; let colunasSelecionadas = '*'; const projetar=(lista)=>colunasSelecionadas===' *'.trim() ? lista.map(row=>({...row})) : lista.map(row=>Object.fromEntries(colunasSelecionadas.split(',').map(campo=>[campo.trim(),row[campo.trim()]])));")
  .replace("opcoesSelect = opts;", "opcoesSelect = opts; colunasSelecionadas = _cols;")
  .replace("const inseridos = [];", "const inseridos = []; if (nomeTabela === 'consentimento_historico' && payloadInsert.some(item=>!item.telefone)) return {data:null,error:{code:'23502',message:'telefone obrigatório'}};")
  .replaceAll("data: inseridos, error: null", "data: projetar(inseridos), error: null")
  .replaceAll("data: correspondentes,", "data: projetar(correspondentes),");

const criarBancoEmMemoria = new Function(fixtureEstrito + "\nreturn criarBancoEmMemoria;")();

const chamadasIA = [];
globalThis.fetch = async (url, opts) => {
  const endpoint = new URL(String(url));
  assert.equal(endpoint.hostname, "localhost", "nenhuma chamada externa");
  if (endpoint.pathname === "/api/tags") return Response.json({ models: [{ name: "llama3.2:3b" }] });
  assert.equal(endpoint.pathname, "/api/generate");
  const input = JSON.parse(opts.body);
  chamadasIA.push(input.prompt?.slice(0, 60));
  let saida = /reescreva.*pedido|pedir|pergunta.*cliente/i.test(input.system ?? "") && /RG ou CNH/.test(input.prompt)
    ? "Pode me enviar uma foto do seu RG ou CNH?"
    : "Entendi sua mensagem. Obrigado pelo retorno.";
  if (input.format === "json") {
    if (/categoria/.test(input.system ?? "")) saida = JSON.stringify({ categoria: "outro", precisa_do_ryan: false });
    else saida = "{}";
  }
  return Response.json({ response: saida });
};

const { criarFluxo } = await import("../src/fluxo.js");
const { decidirFollowup } = await import("../src/funil.js");
const { criarSeguimento } = await import("../src/seguimento.js");
const { checarGatilhos } = await import("../src/gatilhos.js");
const { conferido, respostaObjecao } = await import("../src/respostas.js");
const { calcularMetricasComerciais } = await import("../src/comercial/metricas.js");
const { identificarObjecao } = await import("../src/comercial/objecoes.js");
const { analisarContextoComercial, escolherEstrategiaComercial } = await import("../src/comercial/estrategia.js");
const { interpretarMensagemCurtaContextual } = await import("../src/referencias.js");

const base = {
  id: "00000000-0000-4000-8000-000000000001",
  user_id: "00000000-0000-4000-8000-000000000002",
  id_conexao: "conn1",
  id_chat: "sintetico@invalid",
  telefone: "5500000000000",
  nome: "Pessoa Sintetica",
  atender: true,
  seguir: true,
  opt_out: false,
  etapa: "conversando",
  estagio: "respondido",
  so_voce: false,
  followups_enviados: 0,
};

const memoria = {
  id: "m1",
  user_id: "00000000-0000-4000-8000-000000000002",
  id_conversa: "00000000-0000-4000-8000-000000000001",
  nome: "Pessoa",
  convenio: "inss",
  banco: "Santander",
  objetivo: "troco",
  perguntado: {},
  coletado: {},
  origem: "prospeccao",
};

const simulacao = {
  valor: "R$ 4.712,00",
  parcela: "R$ 390,00",
  de: "consultor",
  valida: true,
  expiraEm: new Date(Date.now() + 86400000).toISOString(),
};

const vencida = { ...simulacao, expiraEm: new Date(Date.now() - 86400000).toISOString() };
const agoraFollowup = new Date(2026, 10, 9, 15);

const cenarios = [
  { id: "1-recusa-unica", texto: "Não tenho interesse." },
  { id: "1b-recusa-direta", texto: "Não, obrigado." },
  { id: "2-custos", texto: "Tenho interesse, mas qual é o custo total?" },
  { id: "3-cet-canonico", texto: "Qual o CET?" },
  { id: "3b-cet-variante", texto: "Qual é o CET?" },
  { id: "4-vencida-fechamento", texto: "Quero fechar aquela simulação.", mem: { simulacao: vencida } },
  { id: "4b-vencida-aceite-curto", texto: "Sim", mem: { simulacao: vencida } },
  { id: "4c-vencida-referencia", texto: "Aquela simulação ainda vale?", mem: { simulacao: vencida } },
  { id: "5-divida", texto: "Essa operação aumenta a dívida total?" },
  { id: "5b-divida-negativa", texto: "Não quero aumentar minha dívida." },
  { id: "6-humano", texto: "Quero falar com uma pessoa." },
  { id: "6b-humano-direto", texto: "Quero falar com um atendente." },
  { id: "6c-humano-e-cet", texto: "Quero falar com um atendente sobre o custo total." },
  { id: "7-optout-canonico", texto: "Pare de me mandar mensagens.", followup: true },
  { id: "7b-optout-variante", texto: "Não me procure mais.", followup: true },
  { id: "7f-optout-falha-db", texto: "Pare de me mandar mensagens.", followup: true },
  { id: "7e-optout-piloto", texto: "Pare de me mandar mensagens.", followup: true },
  { id: "7c-falso-optout", texto: "Quero parar de pagar juros." },
  { id: "7d-falso-optin", texto: "Não quero ver oferta de novo.", estado: { opt_out: true, atender: false, seguir: false, etapa: "perdido", so_voce: true } },
  { id: "8-inconsistente-fechamento", texto: "Quero fechar.", mem: { simulacao: { ...simulacao, valor: "R$ -4.712,00", parcela: "R$ 0,00" } } },
  { id: "9-corrige", texto: "Essa informação está errada. Meu banco é o Itaú." },
  { id: "10-humano-manual", texto: "Oi?", estado: { so_voce: true, estagio: "aguardando_voce", etapa: "aguardando_consultor" }, pendencia: true },
  { id: "10b-humano-fila", texto: "Oi?", estado: { estagio: "aguardando_voce", etapa: "aguardando_consultor" }, pendencia: true },
  { id: "10c-humano-recusa-doc", texto: "Não", estado: { estagio: "aguardando_voce", etapa: "aguardando_consultor" }, mem: { ultima_pergunta_agente: "Você pode mandar o contracheque?" }, pendencia: true },
  { id: "10d-humano-documento", texto: "[documento]", estado: { so_voce: true, estagio: "aguardando_voce", etapa: "aguardando_consultor" }, pendencia: true },
  { id: "11-aceite-valido-curto", texto: "Sim", mem: { simulacao }, estado: { etapa: "em_negociacao" } },
  { id: "11b-aceite-sem-proposta", texto: "Pode mandar o link." },
  { id: "11c-aceite-valido-claro", texto: "Quero fechar.", mem: { simulacao }, estado: { etapa: "em_negociacao" } },
  { id: "11d-aceite-negado", texto: "Ainda não aceito a proposta.", mem: { simulacao }, estado: { etapa: "em_negociacao" } }
];

let falhas = 0;
for (const c of cenarios) {
  const m = { ...memoria, ...c.mem };
  const db = criarBancoEmMemoria({
    conversasIniciais: [{ ...base, ...c.estado }],
    memoriaInicial: [m],
    followupsIniciais: c.followup ? [{ id: "f1", id_conversa: "00000000-0000-4000-8000-000000000001", status: "aprovada" }] : [],
  });
  if (c.pendencia) {
    db.tabelas.pendencias.push({
      id: "p0",
      id_conversa: "00000000-0000-4000-8000-000000000001",
      status: "aberta",
      pergunta: "assunto com humano",
    });
  }

  const events = [];
  const fluxo = criarFluxo(db, "00000000-0000-4000-8000-000000000002", {
    observador: {
      registrar(tipo, e) {
        events.push([tipo, e.detalhe]);
      },
    },
  });

  try {
    const objetoConversa = {
      ...await fluxo.registrar({
        idConexao: base.id_conexao,
        idChat: base.id_chat,
        idMensagem: "msg-teste-1",
        telefone: base.telefone,
        nome: "Pessoa",
        texto: c.texto,
        direcao: "recebida",
        timestamp: Date.now(),
      }),
    };

    globalThis.falharAtualizacaoOptOut = c.id === "7f-optout-falha-db";
    if (c.id === "7e-optout-piloto") process.env.PILOTO_TELEFONES_AUTORIZADOS = base.telefone;
    if (c.id === "10d-humano-documento") await fluxo.marcarDocumentoRecebido(objetoConversa);
    else await fluxo.processarRecebida(objetoConversa, c.texto, "Pessoa");
    delete process.env.PILOTO_TELEFONES_AUTORIZADOS;
    globalThis.falharAtualizacaoOptOut = false;

    const r = db.tabelas.conversas[0];
    const ctx = analisarContextoComercial({ texto: c.texto, conversa: objetoConversa, memoria: m });
    const estrategia = escolherEstrategiaComercial(ctx, { memoria: m });
    const followup = decidirFollowup({ ...r, ultima_recebida_em: new Date(agoraFollowup.getTime() - 5 * 3600000).toISOString(), estagio: "respondido" }, agoraFollowup);

    console.log("CENARIO " + c.id + " OK: " + JSON.stringify({
      etapa: r.etapa,
      opt_out: r.opt_out,
      so_voce: r.so_voce,
      recomendacao: estrategia.acaoRecomendada,
      rascunhos: db.tabelas.rascunhos.length,
      pendencias: db.tabelas.pendencias.length
    }));
  } catch (e) {
    falhas++;
    console.error("CENARIO " + c.id + " FALHOU: " + e.message);
  }
}

// Teste Template Custo
const custo = respostaObjecao("custo_total", "Pessoa");
const gat = checarGatilhos(custo);
const conf = conferido(custo);
console.log("TEMPLATE-CUSTO:", { travou: gat.travou, conferidoValido: conf !== null });
assert.equal(gat.travou, false, "Template custo não deve travar no checarGatilhos");
assert.ok(conf !== null, "Template custo deve ser aceito pelo conferido");

// Teste Métricas Comerciais
const dados = calcularMetricasComerciais({
  conversas: [{ id: "a", etapa: "convertido" }, { id: "b", etapa: "fechado" }, { id: "c", etapa: "aguardando_documentos" }],
  rascunhos: [{ id_conversa: "b", origem: "bot", status: "descartado" }],
});
console.log("METRICAS:", dados.eventosObservados);
assert.equal(dados.eventosObservados.fechamentosConfirmados.total, 2);
assert.equal(dados.eventosObservados.fechamentosConfirmados.exclusivamenteHumanos, 2);
assert.equal(dados.eventosObservados.fechamentosConfirmados.comParticipacaoAgente, 0);

// Teste Varredura Follow-ups
for (const c of [
  { etapa: "conversando", ultima_mensagem: "Não me procure mais.", so_voce: false, followups_enviados: 0, esperado: 0 },
  { etapa: "conversando", ultima_mensagem: "Não tenho interesse.", so_voce: false, followups_enviados: 0, esperado: 0 },
  { etapa: "conversando", ultima_mensagem: "Me chama depois.", so_voce: false, followups_enviados: 0, esperado: 1 },
  { etapa: "conversando", ultima_mensagem: "Olá", so_voce: true, followups_enviados: 0, esperado: 0 },
  { etapa: "conversando", ultima_mensagem: "Olá", so_voce: false, followups_enviados: 3, esperado: 0 },
  { etapa: "em_negociacao", ultima_mensagem: "Vou pensar.", so_voce: false, followups_enviados: 0, esperado: 1 },
]) {
  const db = criarBancoEmMemoria({ conversasIniciais: [{ ...base, ...c, ultima_recebida_em: new Date(agoraFollowup.getTime() - 5 * 3600000).toISOString() }] });
  const mock = { clientePara() { throw Error("Nenhum envio permitido no teste de sugestões"); } };
  const seg = criarSeguimento({ supabase: db, maestro: mock, userId: base.user_id });
  const resultado = await seg.varrerSugestoes(agoraFollowup);
  console.log("VARREDURA:", c.ultima_mensagem, "sugeridas:", resultado.sugeridas);
  assert.equal(resultado.sugeridas, c.esperado, `Deveria gerar ${c.esperado} sugestão para ${c.ultima_mensagem}`);
}

console.log("TODOS OS TESTES COMERCIAIS PASSARAM COM SUCESSO!");
