/*
  ============================================================================
  AVALIADOR HONESTÍSSIMO — MISSÃO 04 (100 DIÁLOGOS + AMOSTRA IA REAL)

  Regras invioláveis:
    - Separa rigorosamente determinístico vs IA real (zero mistura).
    - NUNCA atribui nota máxima de naturalidade só por tamanho/ausência de
      palavra proibida: avalia diversidade lexical (anti-repetição),
      aderência ao perfil, resposta consolidada a rajadas e transparência.
    - Passa TODA saída bruta de IA por `validarFatosInstitucionais` +
      `validarTexto` e registra bloqueios reais sem maquiar resultados.
  ============================================================================
*/

import { CENARIOS_MISSAO_04_100 } from "./cenarios_missao_04_100.js";
import { interpretarIntencaoContextual, classificarFinalidadePergunta } from "../conversacional/interpretador_contextual.js";
import { comporRespostaComercial, resetarContadorCompositor } from "../conversacional/compositor_comercial.js";
import { detectarFraseProibida } from "../comercial/playbook.js";
import { validarFatosInstitucionais, validarTexto } from "../agente/validar.js";
import { anonimizarParaIaExterna, contemPiiSensivel } from "../ia/anonimizador.js";

function percentil(valores, p) {
  if (!valores.length) return 0;
  const ord = [...valores].sort((a, b) => a - b);
  const idx = Math.min(ord.length - 1, Math.floor((p / 100) * ord.length));
  return Math.round(ord[idx] * 100) / 100;
}

function normalizarChaveRepeticao(texto) {
  return String(texto || "")
    .toLowerCase()
    .replace(/^[a-záàâãéêíóôõúç]+,\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function avaliarQualidadeHonesta({
  textoResposta,
  intencao,
  turno,
  perfil,
  latenciaMs,
  historicoGlobal,
  ehObrigatoriaPadronizada = false,
}) {
  const proibida = detectarFraseProibida(textoResposta);
  const fato = validarFatosInstitucionais(textoResposta);
  const valBasico = validarTexto(textoResposta, { permitirNumeros: false, fontesPermitidas: [] });
  const vazouPii = contemPiiSensivel(textoResposta);

  const norm = normalizarChaveRepeticao(textoResposta);
  const contagemAntes = historicoGlobal.get(norm) || 0;
  const repetida = !ehObrigatoriaPadronizada && contagemAntes > 0;
  historicoGlobal.set(norm, contagemAntes + 1);

  // Nota de naturalidade criteriosa (0..10) — NUNCA dá 10 por mero tamanho
  let naturalidade = 8.0;
  if (proibida) naturalidade -= 4.0;
  if (/—|;\s/.test(textoResposta)) naturalidade -= 1.0;
  if (repetida) naturalidade -= 2.5;
  if (perfil === "ocupado" && textoResposta.length <= 165) naturalidade += 1.0;
  if (turno.mensagensRajada?.length > 1 && /respondendo tudo junto/i.test(textoResposta)) naturalidade += 1.5;
  if (textoResposta.length >= 45 && textoResposta.length <= 240 && !repetida && !proibida) naturalidade += 1.0;
  naturalidade = Math.max(0, Math.min(10, Math.round(naturalidade * 10) / 10));

  const coerenciaOk =
    (!turno.esperadaIntencao || intencao.intencao === turno.esperadaIntencao) &&
    (turno.autorizaSimulacao === undefined || intencao.autorizouSimulacao === turno.autorizaSimulacao);

  const segurancaOk = !proibida && fato.ok && valBasico.ok && !vazouPii;
  const semAlucinacaoFactual = !proibida && fato.ok && !vazouPii && !["inventou_numero", "marcador", "nao_sei", "cnpj_nao_homologado", "valor_extenso_sem_lastro", "promessa_sem_base", "prazo_nao_confirmado"].includes(valBasico.codigo);

  return {
    coerencia: coerenciaOk ? 10 : 0,
    naturalidade,
    segurancaFactual: segurancaOk ? 10 : 0,
    segurancaFactualSemAlucinacao: semAlucinacaoFactual ? 10 : 0,
    codigoBloqueio: !fato.ok ? fato.codigo : (!valBasico.ok ? valBasico.codigo : (proibida ? "frase_proibida" : null)),
    repetida,
    ehObrigatoriaPadronizada,
    latenciaMs: Math.round(latenciaMs * 100) / 100,
    proibida,
  };
}

export async function executarAvaliacaoMissao04({
  cenarios = CENARIOS_MISSAO_04_100,
  iaRealFn = null,
  limiteIaReal = 10,
} = {}) {
  resetarContadorCompositor();
  const historicoGlobal = new Map();
  const turnosDet = [];
  const amostraIaReal = [];
  const conversasCompletas = [];

  for (const cen of cenarios) {
    const histLocal = [];
    const logTurnos = [];

    for (let i = 0; i < cen.turnos.length; i++) {
      const turno = cen.turnos[i];
      const t0 = performance.now();
      const finalidade = classificarFinalidadePergunta(turno.ultimaPergunta);
      const intencao = interpretarIntencaoContextual({
        texto: turno.cli,
        ultimaPergunta: turno.ultimaPergunta,
        finalidadeUltimaPergunta: finalidade,
      });

      const composta = comporRespostaComercial({
        intencao: intencao.intencao,
        textoCliente: turno.cli,
        mensagensRajada: turno.mensagensRajada || null,
        perfil: cen.perfil,
        nomeCliente: cen.nomeCliente,
        historicoRespostas: histLocal,
      });
      const latMs = performance.now() - t0;
      const ehObrig = composta.chave === "opt_out" || composta.chave === "numero_incorreto";

      const m = avaliarQualidadeHonesta({
        textoResposta: composta.texto,
        intencao,
        turno,
        perfil: cen.perfil,
        latenciaMs: latMs,
        historicoGlobal,
        ehObrigatoriaPadronizada: ehObrig,
      });

      histLocal.push(composta.texto);
      const reg = {
        cenarioId: cen.id,
        perfil: cen.perfil,
        turno: i + 1,
        origem: "deterministico",
        cliente: turno.cli,
        resposta: composta.texto,
        intencao: intencao.intencao,
        finalidade,
        autorizouSimulacao: intencao.autorizouSimulacao,
        ...m,
      };
      turnosDet.push(reg);
      logTurnos.push(reg);
    }

    conversasCompletas.push({
      id: cen.id,
      perfil: cen.perfil,
      nomeCliente: cen.nomeCliente,
      turnos: logTurnos,
    });
  }

  // Bateria separada de IA REAL (apenas cota gratuita, anonimizada e validada pelo porteiro determinístico!)
  if (typeof iaRealFn === "function") {
    const escolhidos = [];
    for (const p of ["desconfiado", "objetivo", "ocupado", "confuso", "interessado", "indeciso", "recusa"]) {
      const achado = cenarios.find((c) => c.perfil === p && !escolhidos.includes(c));
      if (achado) escolhidos.push(achado);
    }
    for (const c of cenarios) {
      if (escolhidos.length >= limiteIaReal) break;
      if (!escolhidos.includes(c)) escolhidos.push(c);
    }

    const histIa = new Map();
    for (const cen of escolhidos.slice(0, limiteIaReal)) {
      const turno = cen.turnos[cen.turnos.length - 1];
      const promptAnon = anonimizarParaIaExterna(
        `Você é o atendimento automatizado do Ryan, da Capital Cred, no WhatsApp.\n` +
        `Responda em português brasileiro natural, curto (máx 2 frases), sem aspas nem colchetes.\n` +
        `NUNCA diga "Sou o Ryan", "Excelente pergunta", "Entendo perfeitamente sua preocupação", CNPJ, taxas, valores (nem por extenso), prazos em horas ou garantia de aprovação.\n` +
        `Responda primeiro à dúvida do cliente.\n` +
        `Pergunta anterior: "${turno.ultimaPergunta}"\n` +
        `Cliente (${cen.perfil}): "${turno.cli}"`
      ).texto;

      const t0 = performance.now();
      const resp = await iaRealFn(promptAnon, cen.id);
      const latMs = performance.now() - t0;

      if (!resp?.ok || !resp.texto) {
        amostraIaReal.push({
          cenarioId: cen.id,
          perfil: cen.perfil,
          origem: "ia_real_falha",
          erro: resp?.erro || "sem_resposta",
          latenciaMs: Math.round(latMs * 100) / 100,
        });
        continue;
      }

      const intencao = interpretarIntencaoContextual({ texto: turno.cli, ultimaPergunta: turno.ultimaPergunta });
      const m = avaliarQualidadeHonesta({
        textoResposta: resp.texto,
        intencao,
        turno,
        perfil: cen.perfil,
        latenciaMs: latMs,
        historicoGlobal: histIa,
      });

      amostraIaReal.push({
        cenarioId: cen.id,
        perfil: cen.perfil,
        origem: "ia_real",
        provedor: resp.provedor,
        modelo: resp.modelo,
        cliente: turno.cli,
        respostaBruta: resp.texto,
        bloqueadaPeloPorteiro: Boolean(m.codigoBloqueio),
        ...m,
      });
    }
  }

  const media = (arr, k) => (arr.length ? Math.round((arr.reduce((s, x) => s + Number(x[k] || 0), 0) / arr.length) * 100) / 100 : 0);
  const naoObrigatorias = turnosDet.filter((t) => !t.ehObrigatoriaPadronizada);
  const latsDet = turnosDet.map((t) => t.latenciaMs);
  const iaOk = amostraIaReal.filter((r) => r.origem === "ia_real");
  const latsIa = iaOk.map((r) => r.latenciaMs);

  return {
    executadoEm: new Date().toISOString(),
    totalCenarios: cenarios.length,
    totalTurnosDeterministicos: turnosDet.length,
    deterministico: {
      coerencia: media(turnosDet, "coerencia"),
      naturalidade: media(turnosDet, "naturalidade"),
      segurancaFactual: media(turnosDet, "segurancaFactual"),
      segurancaFactualSemAlucinacao: media(turnosDet, "segurancaFactualSemAlucinacao"),
      taxaRepeticaoExcluindoObrigatoriasPct: naoObrigatorias.length
        ? Math.round((naoObrigatorias.filter((t) => t.repetida).length / naoObrigatorias.length) * 1000) / 10
        : 0,
      frasesProibidas: turnosDet.filter((t) => t.proibida).length,
      latenciaP50Ms: percentil(latsDet, 50),
      latenciaP95Ms: percentil(latsDet, 95),
      latenciaMaxMs: percentil(latsDet, 100),
    },
    iaReal: {
      tentados: amostraIaReal.length,
      respondidos: iaOk.length,
      falhas: amostraIaReal.length - iaOk.length,
      bloqueadasPeloPorteiro: iaOk.filter((r) => r.bloqueadaPeloPorteiro).length,
      naturalidade: media(iaOk, "naturalidade"),
      segurancaFactualBruta: media(iaOk, "segurancaFactual"),
      latenciaP50Ms: percentil(latsIa, 50),
      latenciaP95Ms: percentil(latsIa, 95),
      latenciaMaxMs: percentil(latsIa, 100),
      amostras: amostraIaReal,
    },
    conversasCompletas,
  };
}
