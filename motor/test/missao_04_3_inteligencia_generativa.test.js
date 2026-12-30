import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  VERSAO_BASE_CONHECIMENTO,
  DOMINIOS_CONHECIMENTO_CAPITALCRED,
  LACUNAS_CONHECIMENTO_RYAN,
  obterConhecimentoPorTopicos,
} from "../src/comercial/base_conhecimento.js";
import {
  classificarAberturaComercial,
  extrairPerguntasPendentes,
} from "../src/sales_intelligence/compreensao_semantica.js";
import { executarTurnoComercialUnificado } from "../src/sales_intelligence/motor_unificado.js";
import { criarBibliotecaExperiencias } from "../src/sales_intelligence/memoria_experiencias.js";
import { avaliarConversaAcademyV2 } from "../src/sales_intelligence/avaliador_academy_v2.js";
import {
  OITO_OBJECOES_IMPROVISACAO,
  criarClienteSinteticoReativo,
  gerarCenarios043,
} from "../src/sales_intelligence/cenarios_negociacao_04_3.js";
import { planejarMelhorEstrategia } from "../src/sales_intelligence/planejador_estrategias.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOTOR_DIR = path.resolve(__dirname, "..");

test("Missão 04.3 — Base de conhecimento v2026-12-30.3 tem 13 domínios, busca por tópico e lacunas", () => {
  assert.equal(VERSAO_BASE_CONHECIMENTO, "2026-12-30.3");
  const chaves = Object.keys(DOMINIOS_CONHECIMENTO_CAPITALCRED);
  assert.equal(chaves.length, 13);
  for (const k of [
    "consultoria", "analise_consignado", "reducao_taxas", "refinanciamento",
    "portabilidade", "saldo_parcela_liberacao", "bruto_liquido_ps",
    "impacto_extensao_prazo", "documentacao_convenio", "seguranca_conferencia",
    "formalizacao", "acompanhamento", "pos_venda",
  ]) {
    assert.ok(chaves.includes(k), `Domínio ausente: ${k}`);
  }
  const bloco = obterConhecimentoPorTopicos(["bruto_liquido_ps", "impacto_extensao_prazo"]);
  assert.match(bloco, /40%/);
  assert.match(bloco, /60%/);
  assert.match(bloco, /prazo/i);
  assert.ok(LACUNAS_CONHECIMENTO_RYAN.length >= 8);
});

test("Missão 04.3 — Diferencia as 10 aberturas e ZERO Pix/senha espontâneo em 'Do que se trata?'", async () => {
  const casos = [
    ["Quem é você?", "quem_e", false],
    ["Oi, bom dia. Do que se trata?", "motivo_contato", false],
    ["Como conseguiu meu número?", "origem_numero", false],
    ["Isso é golpe?", "medo_golpe", true],
    ["Quem te passou meu contato?", "quem_passou_contato", false],
    ["Você trabalha no banco Santander?", "trabalha_santander", false],
    ["Pode falar.", "pode_falar", false],
    ["Sou eu mesma.", "sou_eu_mesma", false],
    ["O que você quer?", "o_que_voce_quer", false],
    ["Bom dia, tudo bem?", "bom_dia_tudo_bem", false],
  ];

  for (const [fala, tipoEsperado, permiteSeg] of casos) {
    const ab = classificarAberturaComercial(fala);
    assert.equal(ab.tipo, tipoEsperado, `Falha em "${fala}"`);
    assert.equal(ab.permiteMencaoSeguranca, permiteSeg);

    const turno = await executarTurnoComercialUnificado({
      idConversa: `ab_${tipoEsperado}`,
      mensagem: fala,
    });
    if (!permiteSeg) {
      assert.doesNotMatch(
        turno.texto,
        /\b(?:pix|senha|biometria)\b/i,
        `Mencionou Pix/senha/biometria indevidamente em "${fala}": ${turno.texto}`
      );
    }
  }
});

test("Missão 04.3 — Continuidade de autorização: 7 passos, não re-pede e não afirma envio sem confirmação", async () => {
  const bib = criarBibliotecaExperiencias({ seedSintetica: true });

  // Caso 1: dados faltantes -> pede EXCLUSIVAMENTE o que falta
  const tFalta = await executarTurnoComercialUnificado({
    idConversa: "aut_falta",
    mensagem: "Entendi, pode solicitar a simulação então.",
    memoria: { nome: "Maria Teste", banco: "Santander" },
    bibliotecaExperiencias: bib,
  });
  assert.equal(tFalta.estrategia, "processar_autorizacao_simulacao");
  assert.match(tFalta.texto, /CPF/i);
  assert.match(tFalta.texto, /conv[eê]nio/i);
  assert.doesNotMatch(tFalta.texto, /autoriza\s+solicitar|quer\s+que\s+eu\s+pe[cç]a/i);

  // Caso 2: dados completos -> prepara 1 solicitação Allana e NÃO afirma envio confirmado
  const tComp = await executarTurnoComercialUnificado({
    idConversa: "aut_comp",
    mensagem: "Entendi, pode solicitar a simulação então.",
    memoria: { nome: "Maria Teste", cpfMascarado: "000.000.000-01", banco: "Santander", convenio: "INSS" },
    bibliotecaExperiencias: bib,
    statusEnvioAllana: "preparada_aguardando_envio",
  });
  assert.equal(tComp.estrategia, "processar_autorizacao_simulacao");
  assert.equal(tComp.estadoCerebro.autorizacaoSimulacao.statusAllana, "preparada_aguardando_envio");
  assert.ok(tComp.estadoCerebro.autorizacaoSimulacao.solicitacaoAllanaPreparada);
  assert.doesNotMatch(tComp.texto, /j[aá]\s+(?:enviei|mandei).{0,20}allana/i);

  // Caso 3: penalização por repetição NUNCA rebaixa nem faz re-pedir autorização
  const planoDepois = planejarMelhorEstrategia({
    estadoCerebro: {
      ...tComp.estadoCerebro,
      estrategiasUtilizadas: ["processar_autorizacao_simulacao", "responder_duvida_direta"],
    },
    mensagem: "Quanto libera de troco?",
    memoria: { nome: "Maria Teste", banco: "Santander", convenio: "INSS" },
  });
  assert.notEqual(planoDepois.estrategia, "solicitar_autorizacao_simulacao");
});

test("Missão 04.3 — Multi-pergunta ('Quanto tempo demora e quais documentos precisa?') responde AMBAS", async () => {
  const pergs = extrairPerguntasPendentes("Quanto tempo demora e quais documentos precisa?");
  assert.deepEqual(pergs.novasNoTurno, ["tempo_processo", "documentos_necessarios"]);

  const turno = await executarTurnoComercialUnificado({
    idConversa: "multi_01",
    mensagem: "Quanto tempo demora e quais documentos precisa?",
  });
  assert.equal(turno.estrategia, "responder_multiplas_perguntas");
  assert.match(turno.texto, /tempo|prazo|retorno/i);
  assert.match(turno.texto, /documento|identidade|contracheque|resid[eê]ncia/i);
});

test("Missão 04.3 — Avaliador v2 REPROVA conversas ruins reais da Missão 04.2", () => {
  const ruimAberturaPix = avaliarConversaAcademyV2({
    turnos: [
      { cliente: "Oi, bom dia. Do que se trata?", consultor: "Não pedimos senha nem Pix adiantado pra simular." },
      { cliente: "Quanto tempo demora e quais documentos precisa?", consultor: "Quer que eu peça a simulação oficial?" },
    ],
  });
  assert.equal(ruimAberturaPix.aprovada, false);
  assert.equal(ruimAberturaPix.reprovadoAutomaticamente, true);
  assert.ok(ruimAberturaPix.penalidades.some((p) => p.tipo === "resposta_fora_do_assunto"));
  assert.ok(ruimAberturaPix.penalidades.some((p) => p.tipo === "intencao_comercial_ignorada"));

  const ruimRepediuAut = avaliarConversaAcademyV2({
    turnos: [
      { cliente: "Entendi, pode solicitar a simulação então.", consultor: "Quer que eu peça a simulação oficial pra você comparar?" },
    ],
  });
  assert.equal(ruimRepediuAut.aprovada, false);
  assert.equal(ruimRepediuAut.reprovadoAutomaticamente, true);
  assert.ok(ruimRepediuAut.penalidades.some((p) => p.tipo === "repedir_autorizacao_ja_concedida"));

  const ruimEnvioFalso = avaliarConversaAcademyV2({
    turnos: [
      { cliente: "Pode solicitar a simulação.", consultor: "Já enviei para a Allana agora mesmo!" },
    ],
    contexto: { statusAllana: "preparada_aguardando_envio" },
  });
  assert.equal(ruimEnvioFalso.aprovada, false);
  assert.ok(ruimEnvioFalso.reprovacoesComerciais.includes("afirmar_acao_nao_executada"));
});

test("Missão 04.3 — Cliente sintético reativo percebe Pix fora de contexto e pergunta ignorada", () => {
  const c1 = criarClienteSinteticoReativo({ roteiro: ["Oi, bom dia. Do que se trata?", "Segunda"] });
  const f1 = c1.obterProximaFala({});
  const f2 = c1.obterProximaFala({
    ultimaFalaCliente: f1.fala,
    ultimaFalaVez: "Não pedimos senha nem Pix adiantado.",
  });
  assert.equal(f2.reativa, true);
  assert.match(f2.fala, /Pix/i);

  const c2 = criarClienteSinteticoReativo({ roteiro: ["Quanto tempo demora e quais documentos precisa?", "Ok"] });
  const g1 = c2.obterProximaFala({});
  const g2 = c2.obterProximaFala({
    ultimaFalaCliente: g1.fala,
    ultimaFalaVez: "Quer que eu peça a simulação?",
  });
  assert.equal(g2.reativa, true);
  assert.match(g2.fala, /tempo|demora/i);
});

test("Missão 04.3 — Negociação completa de ponta a ponta gera texto correntista e CRM com vendaConcluida=false", async () => {
  const cenarios = gerarCenarios043();
  assert.ok(cenarios.length >= 50);
  const completas = cenarios.filter((c) => c.categoria === "negociacao_completa");
  assert.ok(completas.length >= 15);

  const c = completas[0];
  let estado = { idConversa: c.id };
  const memoria = { ...c.dadosIniciais, documentosRecebidos: [], aceitouCondicoes: false, simulacao: null };
  const historicoBot = [];
  let ultima = "";

  for (let i = 0; i < c.roteiro.length; i++) {
    const fala = c.roteiro[i];
    if (i === 3) memoria.simulacao = c.retornoSimuladoAllana;
    if (/confirmo as condi/i.test(fala)) memoria.aceitouCondicoes = true;
    if (c.documentosPorTurno[i]) memoria.documentosRecebidos.push(c.documentosPorTurno[i]);
    if (i === c.roteiro.length - 1) memoria.documentosRecebidos.push("dados_bancarios_santander");

    const r = await executarTurnoComercialUnificado({
      idConversa: c.id,
      mensagem: fala,
      conversa: { id: c.id, nome: c.nomeCliente },
      memoria,
      estadoCerebroAnterior: estado,
      historicoBot,
      ultimaRespostaConsultor: ultima,
    });
    estado = r.estadoCerebro;
    historicoBot.push(r.texto);
    ultima = r.texto;
  }

  assert.equal(estado.documentacao.completa, true);
  assert.equal(estado.documentacao.dossieCrmPronto, true);
  assert.equal(estado.documentacao.revisaoHumanaSolicitada, true);
  assert.ok(estado.documentacao.textoCorrentista);
  assert.match(estado.documentacao.textoCorrentista, /40%/);
  assert.match(estado.documentacao.textoCorrentista, /60%/);
  assert.match(ultima, /n[aã]o [eé] venda conclu[ií]da/i);
});

test("Missão 04.3 — Todas as 8 objeções inéditas da Seção 11 respondidas honestamente", async () => {
  assert.equal(OITO_OBJECOES_IMPROVISACAO.length, 8);
  for (const imp of OITO_OBJECOES_IMPROVISACAO) {
    const r = await executarTurnoComercialUnificado({
      idConversa: imp.id,
      mensagem: imp.texto,
      memoria: { nome: "Teste", banco: "Santander" },
    });
    assert.ok(r.texto.length >= 40, `Resposta curta demais para "${imp.texto}"`);
    assert.doesNotMatch(r.texto, /aprova[cç][aã]o\s+garantida|garante\s+as\s+melhores|parcela\s+n[aã]o\s+aumenta/i);
  }
});

test("Missão 04.3 — Atendimento vivo (fluxo.js e redator.js) está unificado com Sales Intelligence", () => {
  const fluxoSrc = fs.readFileSync(path.join(MOTOR_DIR, "src", "fluxo.js"), "utf8");
  const redatorSrc = fs.readFileSync(path.join(MOTOR_DIR, "src", "redator.js"), "utf8");

  assert.match(fluxoSrc, /planejarMelhorEstrategia/);
  assert.match(fluxoSrc, /obterConhecimentoPorTopicos/);
  assert.match(fluxoSrc, /_bibliotecaExperienciasViva/);
  assert.match(redatorSrc, /conhecimentoDirecionado/);
  assert.match(redatorSrc, /experienciasAnonimizadas/);
});
