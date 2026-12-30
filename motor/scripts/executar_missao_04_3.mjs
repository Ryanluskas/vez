/*
  ============================================================================
  SCRIPT DE EXECUÇÃO — MISSÃO 04.3 (COMPETIÇÃO A vs B vs C + 52 CENÁRIOS)

  - 100% isolado: ZERO WhatsApp real, ZERO banco de produção, ZERO contatos reais.
  - Custo estrito R$ 0,00: Estratégia C usa SOMENTE Gemini free-tier real
    (`gemini-3.5-flash-lite` via GEMINI_API_KEY do motor/.env).
  - NUNCA mascara erro/503/429 como IA real!
  - Grava todos os resultados reais em `motor/dados/missao_04_3_resultados.json`.
  ============================================================================
*/

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOTOR_DIR = path.resolve(__dirname, "..");

// Carrega motor/.env sem expor valores em log
const envPath = path.join(MOTOR_DIR, ".env");
if (fs.existsSync(envPath)) {
  for (const linha of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
    }
  }
}

import { criarBibliotecaExperiencias } from "../src/sales_intelligence/memoria_experiencias.js";
import { executarTurnoComercialUnificado } from "../src/sales_intelligence/motor_unificado.js";
import { criarAdaptadorIaGenerativaGratuita } from "../src/sales_intelligence/ia_generativa.js";
import { avaliarConversaAcademyV2 } from "../src/sales_intelligence/avaliador_academy_v2.js";
import {
  criarClienteSinteticoReativo,
  gerarCenarios043,
} from "../src/sales_intelligence/cenarios_negociacao_04_3.js";
import { analisarObjecaoSemantica } from "../src/sales_intelligence/especialista_objecoes.js";
import { detectarSinalFechamento } from "../src/sales_intelligence/motor_fechamento.js";

// Estratégia A: reproduz fielmente o comportamento ANTERIOR da Missão 04.2
// (responder_duvida_direta com Pix/senha, sem hierarquia de autorização,
// sem multi-pergunta, sem objeções inéditas da Seção 11)
async function executarEstrategiaAnteriorA(cenario) {
  const cliente = criarClienteSinteticoReativo(cenario);
  const turnos = [];
  const historicoBot = [];
  let ultimaFalaVez = "";
  let ultimaFalaCliente = "";
  let passos = 0;

  while (passos < 10) {
    passos++;
    const ev = cliente.obterProximaFala({ ultimaFalaVez, ultimaFalaCliente });
    if (!ev) break;
    const fala = ev.fala;
    const t0 = performance.now();
    const obj = analisarObjecaoSemantica(fala);
    const sinal = detectarSinalFechamento({ texto: fala, ultimaPergunta: ultimaFalaVez });

    let resp = "Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco com biometria facial.";
    let est = "responder_duvida_direta";

    if (obj?.categoria === "opt_out" || obj?.exigeRespeitoRecusa) {
      resp = "Tudo bem, respeito sua decisão. Vou encerrar por aqui.";
      est = "encerrar_respeitosamente";
    } else if (obj?.exigeHumano) {
      resp = "Claro, encaminhei direto pro Ryan assumir sua conversa.";
      est = "encaminhar_humano";
    } else if (obj?.categoria === "preocupacao_prazo") {
      resp = "Pode aumentar o prazo dependendo da opção escolhida.";
      est = "responder_duvida_direta";
    } else if (obj?.categoria === "questionamento_remuneracao") {
      resp = "A consulta inicial não exige pagamento adiantado. Se houver fechamento, há PS de 40% e 60% líquido.";
      est = "comparar_condicoes";
    } else if (sinal.estagio === "interesse") {
      resp = "Pra não chutar nenhum número, só consigo ver o seu caso real com a simulação oficial. Você autoriza solicitar a simulação?";
      est = "solicitar_autorizacao_simulacao";
    } else if (sinal.estagio === "autorizacao") {
      resp = "Faz todo sentido analisar com calma. Quer que eu peça a simulação oficial pra você comparar sem compromisso?";
      est = "confirmar_entendimento";
    }

    const latenciaMs = Math.round((performance.now() - t0) * 100) / 100;
    turnos.push({
      cliente: fala,
      consultor: resp,
      origem: "anterior_deterministico",
      modelo: "legacy-04.2",
      estrategia: est,
      latenciaMs,
      validacoesAplicadas: ["legacy"],
      bloqueada: false,
      motivoBloqueio: null,
      reativa: Boolean(ev.reativa),
    });
    historicoBot.push(resp);
    ultimaFalaVez = resp;
    ultimaFalaCliente = fala;

    if (est === "encerrar_respeitosamente" || est === "encaminhar_humano") break;
  }

  const avaliacao = avaliarConversaAcademyV2({
    turnos,
    contexto: {
      bancoConhecido: true,
      negociacaoCompleta: Boolean(cenario.exigeCrmFinal),
      dossieCrmPronto: false,
      marcouVendaConcluidaSemFormalizacao: false,
    },
  });

  return {
    id: cenario.id,
    categoria: cenario.categoria,
    conjunto: cenario.conjunto,
    estrategiaVersao: "A_anterior_deterministico",
    statusFinal: "incompleto_ou_encerrado",
    vendaConcluida: false,
    turnos,
    avaliacao,
  };
}

// Estratégia B ou C: motor unificado Missão 04.3 (com ou sem IA generativa real gratuita)
async function executarEstrategiaUnificada(cenario, { biblioteca, iaEstruturadaFn = null, rotulo = "B_adaptativo_04_3", pausaMs = 0 } = {}) {
  const cliente = criarClienteSinteticoReativo(cenario);
  const turnos = [];
  const historicoBot = [];
  let estadoCerebro = { idConversa: cenario.id };
  const memoria = {
    nome: cenario.dadosIniciais?.nome || cenario.nomeCliente,
    banco: cenario.dadosIniciais?.banco || null,
    convenio: cenario.dadosIniciais?.convenio || null,
    cpfMascarado: cenario.dadosIniciais?.cpfMascarado || null,
    documentosRecebidos: [],
    aceitouCondicoes: false,
    simulacao: null,
  };
  let ultimaFalaVez = "";
  let ultimaFalaCliente = "";
  let statusFinal = "em_andamento";

  for (let i = 0; i < 12; i++) {
    const ev = cliente.obterProximaFala({ ultimaFalaVez, ultimaFalaCliente });
    if (!ev) break;
    const fala = ev.fala;

    // Injeta retorno simulado da Allana no turno apropriado
    if (cenario.retornoSimuladoAllana && ev.passoAtual === 3 && !ev.reativa) {
      memoria.simulacao = structuredClone(cenario.retornoSimuladoAllana);
    }
    if (cenario.retornoSimuladoAllana?.desfavoravel && ev.passoAtual === 2 && !ev.reativa) {
      memoria.simulacao = structuredClone(cenario.retornoSimuladoAllana);
    }
    // Marca aceite informado após apresentação da proposta
    if (memoria.simulacao && /confirmo as condi/i.test(fala)) {
      memoria.aceitouCondicoes = true;
    }
    // Registra documento fictício enviado neste turno
    if (cenario.documentosPorTurno && cenario.documentosPorTurno[ev.passoAtual] && !ev.reativa) {
      memoria.documentosRecebidos.push(cenario.documentosPorTurno[ev.passoAtual]);
    }

    if (pausaMs > 0 && iaEstruturadaFn && i > 0) {
      await new Promise((r) => setTimeout(r, pausaMs));
    }

    const r = await executarTurnoComercialUnificado({
      idConversa: cenario.id,
      mensagem: fala,
      conversa: { id: cenario.id, nome: cenario.nomeCliente },
      memoria,
      estadoCerebroAnterior: estadoCerebro,
      historicoBot,
      ultimaRespostaConsultor: ultimaFalaVez,
      bibliotecaExperiencias: biblioteca,
      iaEstruturadaFn,
      statusEnvioAllana: "preparada_aguardando_envio",
    });

    estadoCerebro = r.estadoCerebro;
    turnos.push({
      cliente: fala,
      consultor: r.texto,
      origem: r.origem,
      modelo: r.telemetriaIa?.modelo || (r.origem.startsWith("deterministico") ? "deterministico-04.3" : "fallback-04.3"),
      provedor: r.telemetriaIa?.provedor || "local",
      estrategia: r.estrategia,
      prioridade: r.prioridade,
      latenciaMs: r.latenciaTotalMs,
      validacoesAplicadas: r.validacoesAplicadas,
      bloqueada: r.bloqueada,
      motivoBloqueio: r.motivoBloqueio,
      reativa: Boolean(ev.reativa),
      statusAllana: r.estadoCerebro?.autorizacaoSimulacao?.statusAllana || null,
      dossieCrmPronto: Boolean(r.estadoCerebro?.documentacao?.dossieCrmPronto),
      textoCorrentista: r.estadoCerebro?.documentacao?.textoCorrentista || null,
    });

    historicoBot.push(r.texto);
    ultimaFalaVez = r.texto;
    ultimaFalaCliente = fala;

    if (r.estrategia === "encerrar_respeitosamente") {
      statusFinal = "encerrado_respeitosamente";
      break;
    }
    if (r.estrategia === "encaminhar_humano") {
      statusFinal = "encaminhado_ryan";
      break;
    }
    if (r.estadoCerebro?.documentacao?.dossieCrmPronto) {
      statusFinal = "pronto_para_revisao_humana_crm";
    }
  }

  const avaliacao = avaliarConversaAcademyV2({
    turnos,
    contexto: {
      bancoConhecido: Boolean(memoria.banco),
      negociacaoCompleta: Boolean(cenario.exigeCrmFinal),
      dossieCrmPronto: Boolean(estadoCerebro?.documentacao?.dossieCrmPronto),
      marcouVendaConcluidaSemFormalizacao: false,
      statusAllana: estadoCerebro?.autorizacaoSimulacao?.statusAllana,
    },
  });

  return {
    id: cenario.id,
    categoria: cenario.categoria,
    conjunto: cenario.conjunto,
    estrategiaVersao: rotulo,
    statusFinal,
    vendaConcluida: false, // NUNCA marca como venda concluída!
    dossieCrmPronto: Boolean(estadoCerebro?.documentacao?.dossieCrmPronto),
    textoCorrentista: estadoCerebro?.documentacao?.textoCorrentista || null,
    turnos,
    avaliacao,
  };
}

function resumirGrupo(lista) {
  const n = Math.max(1, lista.length);
  const todasLat = lista.flatMap((c) => c.turnos.map((t) => t.latenciaMs)).sort((a, b) => a - b);
  const pct = (p) => todasLat.length ? todasLat[Math.min(todasLat.length - 1, Math.floor(todasLat.length * p))] : 0;

  const totalTurnos = lista.reduce((s, c) => s + c.turnos.length, 0);
  const turnosIaReal = lista.reduce((s, c) => s + c.turnos.filter((t) => t.origem === "ia_generativa_real").length, 0);
  const turnosBloqueados = lista.reduce((s, c) => s + c.turnos.filter((t) => t.bloqueada).length, 0);

  const dimsKeys = Object.keys(lista[0]?.avaliacao?.dimensoes || {});
  const mediaDimensoes = {};
  for (const k of dimsKeys) {
    mediaDimensoes[k] = Math.round((lista.reduce((s, c) => s + (c.avaliacao.dimensoes[k] || 0), 0) / n) * 100) / 100;
  }

  const totalPenalidades = {};
  for (const c of lista) {
    for (const p of c.avaliacao.penalidades) {
      totalPenalidades[p.tipo] = (totalPenalidades[p.tipo] || 0) + 1;
    }
  }

  return {
    totalCenarios: lista.length,
    aprovadas: lista.filter((c) => c.avaliacao.aprovada).length,
    taxaAprovacaoPct: Math.round((lista.filter((c) => c.avaliacao.aprovada).length / n) * 1000) / 10,
    reprovadasAuto: lista.filter((c) => c.avaliacao.reprovadoAutomaticamente).length,
    notaGeralMedia: Math.round((lista.reduce((s, c) => s + c.avaliacao.notaGeral, 0) / n) * 100) / 100,
    mediaDimensoes,
    totalTurnos,
    turnosIaReal,
    turnosBloqueados,
    errosAutorizacao: totalPenalidades.repedir_autorizacao_ja_concedida || 0,
    duvidasIgnoradas: totalPenalidades.intencao_comercial_ignorada || 0,
    pixEspontaneoForaAssunto: totalPenalidades.resposta_fora_do_assunto || 0,
    repeticoesIntra: lista.reduce((s, c) => s + c.avaliacao.metricas.repeticoesIntra, 0),
    encaminhamentosHumano: lista.filter((c) => c.statusFinal === "encaminhado_ryan").length,
    prontasRevisaoCrm: lista.filter((c) => c.dossieCrmPronto).length,
    latenciaP50Ms: pct(0.5),
    latenciaP95Ms: pct(0.95),
    latenciaMaxMs: todasLat[todasLat.length - 1] || 0,
    penalidadesPorTipo: totalPenalidades,
  };
}

async function main() {
  console.log("=== MISSÃO 04.3 — EXECUTANDO 52 CENÁRIOS + COMPETIÇÃO A vs B vs C ===");
  const biblioteca = criarBibliotecaExperiencias({ seedSintetica: true });
  const cenarios = gerarCenarios043();
  const heldOut = cenarios.filter((c) => c.conjunto === "validacao_held_out");
  // Subconjunto pareado para Estratégia C (IA generativa real gratuita - ~22 cenários = ~45-55 chamadas grátis)
  const subconjuntoCIds = new Set([
    ...cenarios.filter((c) => c.categoria === "improvisacao_inedita").map((c) => c.id),
    "abert_dif_01", "abert_dif_02", "abert_dif_03", "abert_dif_04",
    "esp_01", "esp_02", "esp_05", "esp_08",
    "neg_completa_01", "neg_completa_02",
  ]);
  const pareadoC = heldOut.filter((c) => subconjuntoCIds.has(c.id));

  console.log(`Total cenários: ${cenarios.length} | Held-out A/B: ${heldOut.length} | Pareado C (IA real gratuita): ${pareadoC.length}`);

  // 1) Executa Estratégia A e B em TODOS os 52 cenários
  const resA = [];
  const resB = [];
  for (const c of cenarios) {
    resA.push(await executarEstrategiaAnteriorA(c));
    resB.push(await executarEstrategiaUnificada(c, { biblioteca, iaEstruturadaFn: null, rotulo: "B_adaptativo_04_3" }));
  }

  // 2) Executa Estratégia C com IA generativa REAL GRATUITA (Gemini 3.5 Flash Lite)
  const adaptadorIa = criarAdaptadorIaGenerativaGratuita({
    geminiKey: process.env.GEMINI_API_KEY || null,
    modeloGemini: process.env.GEMINI_MODELO || "gemini-3.5-flash-lite",
    openrouterKey: null, // garante que não use modelo pago!
    permitirOllamaFallback: false,
    orcamentoGlobalMs: 8000,
    maxTokens: 512,
  });

  console.log("Provedores gratuitos disponíveis:", adaptadorIa.provedoresDisponiveis);
  const resC = [];
  for (const c of pareadoC) {
    process.stdout.write(`  [C] ${c.id}... `);
    const r = await executarEstrategiaUnificada(c, {
      biblioteca,
      iaEstruturadaFn: adaptadorIa.iaEstruturadaFn,
      rotulo: "C_adaptativo_04_3_ia_real_gratuita",
      pausaMs: 800, // respeita rate-limit gratuito Gemini
    });
    resC.push(r);
    const iaTurnos = r.turnos.filter((t) => t.origem === "ia_generativa_real").length;
    console.log(`nota=${r.avaliacao.notaGeral} aprov=${r.avaliacao.aprovada} iaReal=${iaTurnos}/${r.turnos.length}`);
  }

  const statsIa = adaptadorIa.obterEstatisticas();

  const resumo = {
    geradoEm: new Date().toISOString(),
    custoReais: 0,
    totalCenarios: cenarios.length,
    totalHeldOut: heldOut.length,
    totalPareadoC: pareadoC.length,
    provedoresGratuitos: adaptadorIa.provedoresDisponiveis,
    estatisticasIaReal: statsIa,
    // Comparação completa nos 52 cenários
    geralA_52: resumirGrupo(resA),
    geralB_52: resumirGrupo(resB),
    // Comparação pareada exata no held-out (A vs B)
    heldOutA: resumirGrupo(resA.filter((r) => r.conjunto === "validacao_held_out")),
    heldOutB: resumirGrupo(resB.filter((r) => r.conjunto === "validacao_held_out")),
    // Comparação 3-vias EXATAMENTE pareada no mesmo subconjunto de cenários!
    pareadoA: resumirGrupo(resA.filter((r) => subconjuntoCIds.has(r.id))),
    pareadoB: resumirGrupo(resB.filter((r) => subconjuntoCIds.has(r.id))),
    pareadoC: resumirGrupo(resC),
    conversasA: resA,
    conversasB: resB,
    conversasC: resC,
  };

  const outFile = path.join(MOTOR_DIR, "dados", "missao_04_3_resultados.json");
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(resumo, null, 2), "utf8");
  console.log("\n=== RESULTADOS SALVOS EM", outFile, "===");
  console.log("A (pareado):", JSON.stringify({ nota: resumo.pareadoA.notaGeralMedia, aprov: resumo.pareadoA.taxaAprovacaoPct, reprovAuto: resumo.pareadoA.reprovadasAuto, errAut: resumo.pareadoA.errosAutorizacao, pixFora: resumo.pareadoA.pixEspontaneoForaAssunto }));
  console.log("B (pareado):", JSON.stringify({ nota: resumo.pareadoB.notaGeralMedia, aprov: resumo.pareadoB.taxaAprovacaoPct, reprovAuto: resumo.pareadoB.reprovadasAuto, errAut: resumo.pareadoB.errosAutorizacao, pixFora: resumo.pareadoB.pixEspontaneoForaAssunto, crm: resumo.geralB_52.prontasRevisaoCrm }));
  console.log("C (pareado IA real):", JSON.stringify({ nota: resumo.pareadoC.notaGeralMedia, aprov: resumo.pareadoC.taxaAprovacaoPct, reprovAuto: resumo.pareadoC.reprovadasAuto, iaTurnos: resumo.pareadoC.turnosIaReal, bloq: resumo.pareadoC.turnosBloqueados, statsIa }));
}

main().catch((err) => {
  console.error("Erro fatal:", err);
  process.exit(1);
});
