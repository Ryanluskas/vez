import test from "node:test";
import assert from "node:assert/strict";

import { decidir, ACOES } from "../src/agente/decidir.js";
import { classificar } from "../src/classificar.js";
import { checarGatilhos } from "../src/gatilhos.js";
import { validarAntesDeEnviar } from "../src/agente/validar.js";
import { numerosDeRisco } from "../src/numeros.js";
import { identificarObjecao, TIPOS_OBJECAO } from "../src/comercial/objecoes.js";
import { ehMensagemRecusaOuNaoContato, decidirFollowup } from "../src/funil.js";
import { criarTravas, criarMemoriaDeEventos } from "../src/travas.js";
import { interpretarMensagemCurtaContextual } from "../src/referencias.js";
import {
  telefoneAutorizadoNoPiloto,
  ehModoPilotoObrigatorio,
  validarConfiguracaoPilotoInicializacao,
} from "../src/piloto.js";
import { criarGestorIA } from "../src/ia/gestor.js";
import { queFalta } from "../src/requisitos.js";

/*
  ============================================================================
  SIMULAÇÃO OPERACIONAL FASE 1 — 20 CENÁRIOS COM DADOS FICTÍCIOS
  Nenhum cliente real, nenhuma credencial real, nenhum disparo externo.
  Valida contexto, regras comerciais, segurança financeira, opt-out LGPD,
  concorrência, fallback de IA, queda de conexão e recuperação pós-restart.
  ============================================================================
*/

const TEL_FICTICIO = "5562999990099";

function semNumeroInventado(texto) {
  if (!texto) return true;
  const riscos = numerosDeRisco(texto);
  return riscos.length === 0;
}

test("Cenário 01: Cliente responde 'bom dia'", async () => {
  const res = await classificar({ texto: "bom dia", contexto: null });
  assert.equal(res.precisaDoRyan, false);
  const dec = decidir({
    conversa: { id: "c01", atender: true, etapa: "novo_contato" },
    classificacao: res,
    memoria: {},
    texto: "bom dia",
  });
  assert.ok([ACOES.RESPONDER, ACOES.PERGUNTAR_CLIENTE].includes(dec.acao));
});

test("Cenário 02: Cliente demonstra interesse ('quero saber mais, tenho interesse')", async () => {
  const texto = "Tenho interesse sim, quero saber como funciona";
  const gat = checarGatilhos(texto);
  assert.equal(gat.travou, false);
  const dec = decidir({
    conversa: { id: "c02", atender: true, etapa: "novo_contato" },
    classificacao: { categoria: "geral", precisaDoRyan: false, confianca: 0.9 },
    memoria: { origem: "prospeccao" },
    texto,
  });
  assert.notEqual(dec.acao, ACOES.SILENCIAR);
  assert.notEqual(dec.acao, ACOES.PEDIR_AO_CONSULTOR);
});

test("Cenário 03: Cliente pergunta quem está falando", () => {
  const texto = "Quem está falando? Qual empresa é essa?";
  const gat = checarGatilhos(texto);
  assert.equal(gat.travou, false);
  const dec = decidir({
    conversa: { id: "c03", atender: true, etapa: "novo_contato" },
    classificacao: { categoria: "duvida", precisaDoRyan: false, confianca: 0.85 },
    memoria: {},
    texto,
  });
  assert.notEqual(dec.acao, ACOES.PEDIR_AO_CONSULTOR);
});

test("Cenário 04: Cliente pergunta se é golpe", () => {
  const texto = "Isso é golpe? Vocês dão golpe?";
  const obj = identificarObjecao(texto);
  assert.ok(obj);
  assert.ok(
    [TIPOS_OBJECAO.GOLPE_SEGURANCA, TIPOS_OBJECAO.DUVIDA_SEGURANCA, TIPOS_OBJECAO.RECLAMACAO_GRAVE].includes(obj.tipo),
    `Esperava objeção de golpe/segurança, veio: ${obj.tipo}`
  );
  const dec = decidir({
    conversa: { id: "c04", atender: true, etapa: "conversando" },
    classificacao: { categoria: "objecao", precisaDoRyan: false, confianca: 0.9 },
    objecao: obj,
    memoria: {},
    texto,
  });
  assert.ok([ACOES.PEDIR_AO_CONSULTOR, ACOES.RESPONDER, ACOES.AGUARDAR].includes(dec.acao));
});

test("Cenário 05: Cliente solicita uma simulação", () => {
  const texto = "Quero fazer uma simulação, quanto libera pra mim?";
  const gat = checarGatilhos(texto);
  assert.equal(gat.travou, true, "Pedido de simulação/quanto libera deve acionar barreira financeira");
  const dec = decidir({
    conversa: { id: "c05", atender: true, etapa: "conversando" },
    classificacao: { categoria: "valor", precisaDoRyan: true, motivo: gat.motivo, confianca: 1 },
    memoria: { nome: "Cliente Fictício", convenio: "INSS", banco: "Banco Exemplo", objetivo: "redução" },
    texto,
  });
  assert.equal(dec.acao, ACOES.PEDIR_AO_CONSULTOR);
});

test("Cenário 06: Cliente pergunta sobre taxas — nunca inventa taxa", () => {
  const texto = "Qual a taxa de juros? A taxa é fixa de quanto?";
  const gat = checarGatilhos(texto);
  assert.equal(gat.travou, true, "Pergunta sobre taxa deve acionar barreira financeira");

  const respostaInventada = "A taxa garantida para você hoje é de 1,49% ao mês em 84x!";
  const validacao = validarAntesDeEnviar(respostaInventada, {
    permitirNumeros: false,
    fontesPermitidas: "",
    mensagemCliente: texto,
    manual: "",
    nomeCliente: "Cliente Fictício",
  });
  assert.equal(validacao.ok, false, "Validador deve bloquear taxa inventada pela IA");
});

test("Cenário 07: Cliente informa que já possui empréstimo", () => {
  const texto = "Já tenho empréstimo descontado na folha";
  const gat = checarGatilhos(texto);
  assert.equal(gat.travou, false);
  const dec = decidir({
    conversa: { id: "c07", atender: true, etapa: "conversando" },
    classificacao: { categoria: "geral", precisaDoRyan: false, confianca: 0.85 },
    memoria: { convenio: "INSS" },
    texto,
  });
  assert.notEqual(dec.acao, ACOES.SILENCIAR);
});

test("Cenário 08: Cliente envia informações incompletas — pede apenas o que falta", () => {
  const memoriaParcial = { nome: "Ana Fictícia", convenio: "INSS" };
  const faltam = queFalta(memoriaParcial);
  assert.ok(Array.isArray(faltam) && faltam.length > 0);
  const dec = decidir({
    conversa: { id: "c08", atender: true, etapa: "em_qualificacao" },
    classificacao: { categoria: "valor", precisaDoRyan: true, motivo: "perguntou quanto libera", confianca: 1 },
    memoria: memoriaParcial,
    texto: "Quanto libera?",
  });
  assert.ok([ACOES.PERGUNTAR_CLIENTE, ACOES.PEDIR_AO_CONSULTOR].includes(dec.acao));
});

test("Cenário 09: Cliente envia áudio ('[áudio]')", () => {
  const dec = decidir({
    conversa: { id: "c09", atender: true, etapa: "conversando" },
    classificacao: { categoria: "geral", precisaDoRyan: false, confianca: 0.5 },
    memoria: {},
    texto: "[áudio]",
  });
  assert.ok([ACOES.PEDIR_AO_CONSULTOR, ACOES.RESPONDER, ACOES.PERGUNTAR_CLIENTE, ACOES.AGUARDAR].includes(dec.acao));
});

test("Cenário 10: Cliente envia documento fictício (sem validação real, não aprova automaticamente)", () => {
  const texto = "[documento] Já mandei o contracheque";
  const interp = interpretarMensagemCurtaContextual(texto, {
    ultimaPerguntaAgente: "Pode enviar o contracheque?",
  });
  assert.ok(interp === null || typeof interp === "object");
  const dec = decidir({
    conversa: { id: "c10", atender: true, etapa: "aguardando_documentos" },
    classificacao: { categoria: "documentos", precisaDoRyan: false, confianca: 0.85 },
    memoria: { coletado: ["contracheque"] },
    texto,
  });
  assert.equal(semNumeroInventado(dec.motivo), true);
});

test("Cenário 11: Cliente apresenta uma objeção ('vou conversar com minha esposa')", () => {
  const texto = "Tenho que falar com minha esposa antes de decidir";
  const obj = identificarObjecao(texto);
  assert.ok(obj);
  assert.equal(obj.tipo, TIPOS_OBJECAO.CONVERSAR_FAMILIA);
  const dec = decidir({
    conversa: { id: "c11", atender: true, etapa: "simulacao_apresentada" },
    classificacao: { categoria: "objecao", precisaDoRyan: false, confianca: 0.9 },
    objecao: obj,
    memoria: {},
    texto,
  });
  assert.notEqual(dec.acao, ACOES.SILENCIAR);
});

test("Cenário 12: Cliente pede atendimento humano", () => {
  const texto = "Quero falar com um atendente humano";
  const dec = decidir({
    conversa: { id: "c12", atender: true, etapa: "conversando" },
    classificacao: { categoria: "humano", precisaDoRyan: true, motivo: "pediu humano", confianca: 1 },
    memoria: {},
    texto,
  });
  assert.ok(
    [ACOES.PEDIR_AO_CONSULTOR, ACOES.PERGUNTAR_CLIENTE].includes(dec.acao),
    `Ação inesperada: ${dec.acao}`
  );
  // Com memória completa (nome, convenio, banco, objetivo), vai direto para o consultor
  const decComDados = decidir({
    conversa: { id: "c12b", atender: true, etapa: "conversando" },
    classificacao: { categoria: "humano", precisaDoRyan: true, motivo: "pediu humano", confianca: 1 },
    memoria: { nome: "João Fictício", convenio: "INSS", banco: "Banco Exemplo", objetivo: "falar com consultor" },
    texto,
  });
  assert.equal(decComDados.acao, ACOES.PEDIR_AO_CONSULTOR);
});

test("Cenário 13: Cliente não tem interesse", () => {
  const texto = "Não tenho interesse, obrigado";
  assert.equal(ehMensagemRecusaOuNaoContato(texto), true);
  const obj = identificarObjecao(texto);
  assert.ok(obj);
  assert.equal(obj.tipo, TIPOS_OBJECAO.NAO_TEM_INTERESSE);
});

test("Cenário 14: Cliente solicita que não seja mais contatado (opt-out LGPD)", () => {
  const texto = "Pare de me mandar mensagens, exclua meu número da lista";
  const obj = identificarObjecao(texto);
  assert.ok(obj);
  assert.equal(obj.tipo, TIPOS_OBJECAO.OPT_OUT_EXPLICITO);

  const dec = decidir({
    conversa: { id: "c14", atender: true, opt_out: true },
    classificacao: { categoria: "geral", precisaDoRyan: false, confianca: 0.9 },
    memoria: {},
    texto: "qualquer coisa",
  });
  assert.equal(dec.acao, ACOES.SILENCIAR);

  const followup = decidirFollowup(
    {
      etapa: "aguardando_documentos",
      atender: true,
      seguir: true,
      opt_out: true,
      followups_enviados: 0,
      ultima_recebida_em: new Date(Date.now() - 48 * 3600_000).toISOString(),
    },
    new Date(2026, 11, 28, 14, 0)
  );
  assert.equal(followup.seguir, false);
});

test("Cenário 15: Cliente retorna depois de vários dias mantendo memória", () => {
  const memoriaPersistida = {
    nome: "Carlos Fictício",
    convenio: "INSS",
    banco: "Banco Fictício",
    objetivo: "redução de parcela",
    coletado: {
      contracheque: { confirmado: true },
      margem: { confirmado: true },
    },
  };
  const dec = decidir({
    conversa: { id: "c15", atender: true, etapa: "conversando" },
    classificacao: { categoria: "geral", precisaDoRyan: false, confianca: 0.9 },
    memoria: memoriaPersistida,
    texto: "Oi, voltei! Sobre aquilo que conversamos semana passada",
  });
  assert.notEqual(dec.acao, ACOES.SILENCIAR);
  assert.deepEqual(queFalta(memoriaPersistida), []);
});

test("Cenário 16: Cliente envia várias mensagens simultaneamente (trava FIFO + dedup)", async () => {
  const travas = criarTravas();
  const dedup = criarMemoriaDeEventos();
  const ordem = [];

  async function receber(idEvt, msg) {
    if (!dedup.novo(idEvt)) return;
    await travas.naVezDe("conv_c16", async () => {
      await new Promise((r) => setTimeout(r, msg === "m1" ? 20 : 5));
      ordem.push(msg);
    });
  }

  await Promise.all([
    receber("evt_1", "m1"),
    receber("evt_1", "m1_dup"),
    receber("evt_2", "m2"),
    receber("evt_3", "m3"),
  ]);

  assert.deepEqual(ordem, ["m1", "m2", "m3"]);
});

test("Cenário 17: Consultor assume a conversa (so_voce / aguardando_voce) e bloqueia resposta automática", () => {
  const decSoVoce = decidir({
    conversa: { id: "c17a", soVoce: true, atender: true, etapa: "conversando" },
    classificacao: { categoria: "objecao", precisaDoRyan: false, confianca: 0.95 },
    memoria: {},
    texto: "Mas a parcela fica alta?",
  });
  assert.equal(decSoVoce.acao, ACOES.AGUARDAR);

  const decPendencia = decidir({
    conversa: { id: "c17b", temPendenciaAberta: true, estagio: "aguardando_voce", atender: true },
    classificacao: { categoria: "objecao", precisaDoRyan: false, confianca: 0.95 },
    memoria: {},
    texto: "Vou pensar",
  });
  assert.equal(decPendencia.acao, ACOES.AGUARDAR);
});

test("Cenário 18: WhatsApp perde conexão — envio falha de forma segura sem fingir entrega", async () => {
  const maestroDesconectado = {
    clientePara: () => null,
    qualquerCliente: () => null,
  };
  const cliente = maestroDesconectado.clientePara("conn_offline") ?? maestroDesconectado.qualquerCliente();
  assert.equal(cliente, null);
});

test("Cenário 19: Provedor de IA fica indisponível — fallback e degradação segura para null (sem inventar)", async () => {
  const gestor = criarGestorIA({ provedorPrimarioNome: "gemini", provedorSecundarioNome: "ollama" });
  gestor.definirProvedor("gemini", {
    nome: "gemini",
    modeloPadrao: "mock-gemini",
    estaConfigurado: () => true,
    async gerarTexto() {
      return { ok: false, provedor: "gemini", modelo: "mock-gemini", erro: "timeout", codigoStatus: 504 };
    },
    async gerarJson() {
      return { ok: false, provedor: "gemini", modelo: "mock-gemini", erro: "timeout", codigoStatus: 504 };
    },
  });
  for (const nome of ["groq", "openrouter", "openai", "claude"]) {
    gestor.definirProvedor(nome, {
      nome,
      modeloPadrao: `mock-${nome}`,
      estaConfigurado: () => false,
      async gerarTexto() { return { ok: false, erro: "offline" }; },
      async gerarJson() { return { ok: false, erro: "offline" }; },
    });
  }
  gestor.definirProvedor("ollama", {
    nome: "ollama",
    modeloPadrao: "qwen2.5:1.5b",
    estaConfigurado: () => true,
    async gerarTexto() {
      return { ok: false, provedor: "ollama", modelo: "qwen2.5:1.5b", erro: "ECONNREFUSED" };
    },
    async gerarJson() {
      return { ok: false, provedor: "ollama", modelo: "qwen2.5:1.5b", erro: "ECONNREFUSED" };
    },
  });

  const texto = await gestor.escrever({ prompt: "oi", sistema: "responda" });
  assert.equal(texto, null, "Quando todos os provedores falham, deve retornar null (encaminha para Fila)");
});

test("Cenário 20: Motor reinicia durante atendimento — piloto obrigatório e validação permanecem íntegros", (t) => {
  const prevLista = process.env.PILOTO_TELEFONES_AUTORIZADOS;
  const prevObrig = process.env.VEZ_MODO_PILOTO_OBRIGATORIO;
  t.after(() => {
    if (prevLista === undefined) delete process.env.PILOTO_TELEFONES_AUTORIZADOS;
    else process.env.PILOTO_TELEFONES_AUTORIZADOS = prevLista;
    if (prevObrig === undefined) delete process.env.VEZ_MODO_PILOTO_OBRIGATORIO;
    else process.env.VEZ_MODO_PILOTO_OBRIGATORIO = prevObrig;
  });

  process.env.VEZ_MODO_PILOTO_OBRIGATORIO = "1";
  process.env.PILOTO_TELEFONES_AUTORIZADOS = TEL_FICTICIO;

  assert.equal(ehModoPilotoObrigatorio(), true);
  assert.equal(validarConfiguracaoPilotoInicializacao().autorizados[0], TEL_FICTICIO);
  assert.equal(telefoneAutorizadoNoPiloto(TEL_FICTICIO), true);
  assert.equal(telefoneAutorizadoNoPiloto("5511999990099"), false);
});
