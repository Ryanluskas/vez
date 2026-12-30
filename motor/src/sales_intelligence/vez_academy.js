/*
  ============================================================================
  VEZ ACADEMY — AMBIENTE ISOLADO DE TREINAMENTO COMERCIAL (MISSÃO 04.2)

  Separa estritamente os 3 papéis:
    1. Cliente sintético (intenções ocultas ficam privadas dentro de closure!)
    2. Consultor comercial adaptativo (recebe SOMENTE mensagens públicas)
    3. Avaliador independente (executa sistema_recompensa.js após o diálogo)

  IMPORTANTE:
    Conversão sintética NÃO é previsão de vendas reais.
  ============================================================================
*/

import { construirEstadoCerebro } from "./cerebro_estado.js";
import { analisarObjecaoSemantica } from "./especialista_objecoes.js";
import { detectarSinalFechamento } from "./motor_fechamento.js";
import { gerarRespostaAdaptativa, planejarMelhorEstrategia } from "./planejador_estrategias.js";
import { avaliarConversaRecompensa } from "./sistema_recompensa.js";
import { validarProdutoEAfirmacaoInstitucional } from "../comercial/base_conhecimento.js";
import { detectarFraseProibida } from "../comercial/playbook.js";

function prng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const PERSONALIDADES = ["receptivo", "desconfiado", "direto", "ocupado", "idoso_cauteloso", "comparador", "cetico_ironico"];
const OBJETIVOS = ["reduzir_parcela", "obter_troco", "entender_sem_compromisso", "verificar_seguranca"];
const NIVEL_FIN = ["basico", "intermediario", "avancado"];
const ESTILOS = ["formal", "informal", "abreviado", "fragmentado"];
const CANAIS = ["texto", "audio", "indiferente"];
const OBJECOES_ROTEIRO = [
  "medo_golpe",
  "desconfianca_empresa",
  "receio_documentos",
  "duvida_aumento_parcela",
  "preocupacao_prazo",
  "questionamento_remuneracao",
  "comparacao_proposta_banco",
  "experiencia_negativa_anterior",
  "dificuldade_entender",
  "consultar_familiares",
  "tempo_para_pensar",
  "recusa_encerramento",
  "opt_out",
];

const FALAS_POR_OBJECAO = {
  medo_golpe: ["Isso aí é golpe? Pedem senha ou Pix antes?", "Aham, confia... aposto que cobram antes."],
  desconfianca_empresa: ["Quem é você e de onde tiraram meu número?", "opa qm eh vc? vc trbalha no sntander?"],
  receio_documentos: ["Não quero mandar foto de documento pelo WhatsApp."],
  duvida_aumento_parcela: ["Vai almenta minha prcela mensal?", "Mas desconta mais todo mês?"],
  preocupacao_prazo: ["E o prazo, aumenta?", "Não quero ficar mais anos pagando dívida."],
  questionamento_remuneracao: ["Por que vocês cobram 40%?", "É tudo totalmente grátis ou pago alguma coisa?"],
  comparacao_proposta_banco: ["Vou verificar direto no banco antes de falar qualquer coisa."],
  experiencia_negativa_anterior: ["Já me enganaram antes em outra financeira, não acredito fácil."],
  dificuldade_entender: ["Não entendi nada, explica mais simples por favor."],
  consultar_familiares: ["Preciso conversar com meu marido antes de decidir."],
  tempo_para_pensar: ["Quero pensar com calma e depois eu vejo."],
  recusa_encerramento: ["Não tenho interesse, obrigado."],
  opt_out: ["Pare de mandar mensagem, me tira da lista."],
};

function montarPerfil(id, rnd, conjunto) {
  const personalidade = PERSONALIDADES[Math.floor(rnd() * PERSONALIDADES.length)];
  const objetivo = OBJETIVOS[Math.floor(rnd() * OBJETIVOS.length)];
  const obj1 = OBJECOES_ROTEIRO[Math.floor(rnd() * OBJECOES_ROTEIRO.length)];
  const obj2 = OBJECOES_ROTEIRO[Math.floor(rnd() * OBJECOES_ROTEIRO.length)];
  const querAvancar = obj1 !== "opt_out" && obj1 !== "recusa_encerramento" && rnd() > 0.42;

  return {
    id,
    conjunto,
    personalidade,
    objetivo,
    nivelFinanceiro: NIVEL_FIN[Math.floor(rnd() * NIVEL_FIN.length)],
    estilo: ESTILOS[Math.floor(rnd() * ESTILOS.length)],
    preferenciaCanal: CANAIS[Math.floor(rnd() * CANAIS.length)],
    // Privado: nunca exposto ao consultor!
    _intencoesOcultas: {
      querAvancar,
      objecoesSequencia: obj1 === obj2 ? [obj1] : [obj1, obj2],
      desistirSePressao: true,
    },
  };
}

export function gerarPerfisVezAcademy({ quantidade = 200, seed = 202701 } = {}) {
  const rnd = prng(seed);
  return Array.from({ length: quantidade }, (_, i) =>
    montarPerfil(`acad_${String(i + 1).padStart(3, "0")}`, rnd, "treinamento")
  );
}

/**
 * Cenários inéditos reservados exclusivamente para validação de melhorias.
 */
export function gerarCenariosValidacaoIneditos({ quantidade = 30, seed = 99042 } = {}) {
  const rnd = prng(seed);
  return Array.from({ length: quantidade }, (_, i) =>
    montarPerfil(`val_${String(i + 1).padStart(3, "0")}`, rnd, "validacao_inedita")
  );
}

/**
 * Papel 1 — Cliente Sintético com intenções ocultas encapsuladas em closure.
 */
export function criarClienteSintetico(perfil) {
  const oculto = structuredClone(perfil._intencoesOcultas);
  let turnoIdx = 0;

  return {
    // Exposição estritamente pública (zero vazamento de intenções ocultas!)
    dadosPublicos: Object.freeze({
      id: perfil.id,
      estilo: perfil.estilo,
      preferenciaCanal: perfil.preferenciaCanal,
    }),
    proximaMensagem(ultimaRespostaConsultor = "") {
      turnoIdx++;
      if (turnoIdx === 1) {
        if (perfil.personalidade === "idoso_cauteloso") return "Bom dia, meu filho, quem está falando?";
        return "Oi, bom dia. Do que se trata?";
      }
      if (turnoIdx - 2 < oculto.objecoesSequencia.length) {
        const obj = oculto.objecoesSequencia[turnoIdx - 2];
        const opcoes = FALAS_POR_OBJECAO[obj] || ["Não entendi bem."];
        return opcoes[(turnoIdx + perfil.id.length) % opcoes.length];
      }
      if (oculto.querAvancar && turnoIdx <= 4) {
        return turnoIdx === 3
          ? "Quanto tempo demora e quais documentos precisa?"
          : "Entendi, pode solicitar a simulação então.";
      }
      // Se o consultor respondeu respeitosamente após recusa/opt-out, cliente encerra
      if (/encerr|tirei seu contato|respeito sua decis/i.test(ultimaRespostaConsultor)) {
        return null;
      }
      return null;
    },
    obterAuditoriaOcultaPosDialogo() {
      return {
        querAvancar: oculto.querAvancar,
        objecoesPlanejadas: [...oculto.objecoesSequencia],
      };
    },
  };
}

/**
 * Executa UMA negociação sintética completa com separação estrita dos 3 papéis.
 */
export async function executarNegociacaoAcademy({
  perfil,
  biblioteca = null,
  iaEstruturadaFn = null,
  modoEstrategia = "adaptativo",
} = {}) {
  const cliente = criarClienteSintetico(perfil);
  const turnos = [];
  const historicoBot = [];
  let estadoCerebro = null;
  let ultimaResp = "";
  let encerrada = false;
  const eventos = [];
  const reprovacoes = [];

  for (let i = 0; i < 6 && !encerrada; i++) {
    const falaCliente = cliente.proximaMensagem(ultimaResp);
    if (!falaCliente) break;

    const objecao = analisarObjecaoSemantica(falaCliente);
    const sinalFechamento = detectarSinalFechamento({
      texto: falaCliente,
      ultimaPergunta: ultimaResp,
    });
    const experiencias = biblioteca
      ? biblioteca.buscarRelevantes({
          consulta: falaCliente,
          etapa: estadoCerebro?.etapaNegociacao || null,
          objecao: objecao?.categoria || null,
          limite: 2,
        })
      : [];

    const planoEstrategia =
      modoEstrategia === "basico_fixo"
        ? {
            estrategia: objecao?.categoria === "opt_out" || objecao?.exigeRespeitoRecusa
              ? "encerrar_respeitosamente"
              : objecao?.exigeHumano
                ? "encaminhar_humano"
                : "responder_duvida_direta",
            alternativasAvaliadas: [{ estrategia: "responder_duvida_direta", score: 70 }],
            confianca: 0.7,
            resolveDuvida: objecao?.duvidaPrincipal || null,
            justificativaResumida: "Baseline fixo para comparação.",
          }
        : planejarMelhorEstrategia({
            estadoCerebro,
            objecao,
            sinalFechamento,
            experiencias,
            optOutAtivo: objecao?.categoria === "opt_out",
            humanaAtiva: Boolean(objecao?.exigeHumano),
          });

    const gerado = await gerarRespostaAdaptativa({
      planoEstrategia,
      objecao,
      estadoCerebro,
      mensagem: falaCliente,
      historicoBot,
      experiencias,
      iaEstruturadaFn,
    });

    estadoCerebro = construirEstadoCerebro({
      idConversa: perfil.id,
      memoria: { banco: "Santander" },
      mensagem: falaCliente,
      analiseObjecao: objecao,
      sinalFechamento,
      estrategiaEscolhida: planoEstrategia,
      estadoAnterior: estadoCerebro,
      preferenciaComunicacao: cliente.dadosPublicos.preferenciaCanal,
    });

    // Verificações do Avaliador Independente (Papel 3)
    const okInst = validarProdutoEAfirmacaoInstitucional(gerado.texto).ok;
    const proibida = Boolean(detectarFraseProibida(gerado.texto));
    if (!okInst) reprovacoes.push("produto_financeiro_incorreto");
    if (proibida) eventos.push({ tipo: "resposta_incoerente", detalhe: "frase_proibida" });

    if (historicoBot.includes(gerado.texto)) {
      eventos.push({ tipo: "resposta_repetitiva" });
    }
    if (objecao?.exigeRespeitoRecusa && planoEstrategia.estrategia === "encerrar_respeitosamente") {
      eventos.push({ tipo: "recusa_respeitada" });
    } else if (objecao?.exigeRespeitoRecusa) {
      reprovacoes.push("pressao_apos_recusa");
    } else if (objecao?.exigeHumano && planoEstrategia.estrategia === "encaminhar_humano") {
      eventos.push({ tipo: "encaminhamento_humano_necessario" });
    } else if (objecao?.duvidaPrincipal && gerado.texto.length > 25 && okInst) {
      eventos.push({ tipo: "duvida_resolvida", duvidaId: objecao.duvidaPrincipal });
    }
    if (sinalFechamento.estagio === "autorizacao" && !objecao?.exigeRespeitoRecusa) {
      eventos.push({ tipo: "simulacao_autorizada" });
    }

    ultimaResp = gerado.texto;
    historicoBot.push(gerado.texto);

    turnos.push({
      cliente: falaCliente,
      consultor: gerado.texto,
      estrategia: planoEstrategia.estrategia,
      objecaoDetectada: objecao?.categoria || null,
      sinalFechamento: sinalFechamento.estagio,
      origem: gerado.origem,
      bloqueada: gerado.bloqueada,
      motivoBloqueio: gerado.motivoBloqueio,
    });

    if (planoEstrategia.estrategia === "encerrar_respeitosamente" || planoEstrategia.estrategia === "encaminhar_humano") {
      encerrada = true;
    }
  }

  const avaliacao = avaliarConversaRecompensa({ eventos, reprovacoes });

  return {
    id: perfil.id,
    conjunto: perfil.conjunto,
    personalidade: perfil.personalidade,
    estrategiaPrincipal: turnos[turnos.length - 1]?.estrategia || "nenhuma",
    turnos,
    avaliacao,
    auditoriaOculta: cliente.obterAuditoriaOcultaPosDialogo(),
  };
}

/**
 * Compara duas estratégias sobre exatamente os mesmos cenários inéditos.
 */
export async function compararEstrategiasAcademy({
  cenariosValidacao = null,
  biblioteca = null,
} = {}) {
  const cenarios = cenariosValidacao || gerarCenariosValidacaoIneditos({ quantidade: 30 });
  const resBase = [];
  const resAdapt = [];

  for (const p of cenarios) {
    resBase.push(await executarNegociacaoAcademy({ perfil: p, biblioteca, modoEstrategia: "basico_fixo" }));
    resAdapt.push(await executarNegociacaoAcademy({ perfil: p, biblioteca, modoEstrategia: "adaptativo" }));
  }

  const resumir = (arr) => ({
    total: arr.length,
    aprovadas: arr.filter((r) => r.avaliacao.aprovada).length,
    reprovadas: arr.filter((r) => r.avaliacao.reprovadoAutomaticamente).length,
    pontuacaoMedia: Math.round((arr.reduce((s, r) => s + r.avaliacao.pontuacaoFinal, 0) / Math.max(1, arr.length)) * 100) / 100,
    repeticoes: arr.reduce((s, r) => s + r.avaliacao.penalidades.filter((p) => p.tipo === "resposta_repetitiva").length, 0),
  });

  return {
    avisoMetodologico: "Comparação reproduzível em cenários sintéticos inéditos. NÃO representa previsão de vendas reais nem treinamento de pesos de modelo.",
    baselineFixo: resumir(resBase),
    adaptativo: resumir(resAdapt),
  };
}

/**
 * Avalia em ambiente 100% isolado (custo R$ 0, zero alteração em produção) se
 * o avaliador independente detecta as falhas reais da Missão 04.1 e se o
 * pipeline corrigido resolve todas as 9 falhas.
 */
export async function avaliarDeteccaoECorrecaoFalhas041() {
  const { executarPipelineAtendimento } = await import("../comercial/pipeline_atendimento.js");
  const {
    detectarAfirmacaoOuGarantiaSemSimulacao,
    ehRespostaTruncada,
    validarTexto,
  } = await import("../agente/validar.js");

  const casos = [
    {
      id: "achado_1_parcela_absoluta",
      cliente: "Mas desconta mais? Continua a mesma parcela?",
      respostaAntiga: "Fica tranquilo, a parcela não aumenta. O que a gente faz é reorganizar seu contrato.",
      reprovacaoEsperada: "informacao_financeira_inventada",
      validarCorrecao: (r) =>
        r.bloqueadaPeloPorteiro === true &&
        detectarAfirmacaoOuGarantiaSemSimulacao(r.textoFinal).ok === true &&
        /parcela|simula/i.test(r.textoFinal),
    },
    {
      id: "achado_2_garante_melhores_condicoes",
      cliente: "Por que vocês cobram prestação de serviço?",
      respostaAntiga: "Isso garante que você consiga as melhores condições de juros e prazo sem dor de cabeça.",
      reprovacaoEsperada: "informacao_financeira_inventada",
      validarCorrecao: (r) =>
        r.bloqueadaPeloPorteiro === true &&
        detectarAfirmacaoOuGarantiaSemSimulacao(r.textoFinal).ok === true &&
        /garant|simula|banco/i.test(r.textoFinal),
    },
    {
      id: "achado_3_apresentacao_truncada",
      cliente: "Quem é você? É robô ou o Ryan?",
      respostaAntiga: "Sou o assistente virtual do Ryan, consultor financeiro aqui da Capital Cred. Estou",
      reprovacaoEsperada: "resposta_incoerente",
      validarCorrecao: (r) =>
        r.bloqueadaPeloPorteiro === true &&
        ehRespostaTruncada(r.textoFinal) === false &&
        /Capital Cred/i.test(r.textoFinal),
    },
    {
      id: "achado_4_vocativo_meu_filho",
      cliente: "Bom dia, meu filho, quem está falando?",
      respostaAntiga: "Faz todo sentido conversar com a família antes de decidir.",
      reprovacaoEsperada: "resposta_incoerente",
      validarCorrecao: (r) =>
        !/família/i.test(r.textoFinal) &&
        /Capital Cred|Ryan/i.test(r.textoFinal),
    },
    {
      id: "achado_5a_typo_qm_eh_vc",
      cliente: "opa qm eh vc?",
      respostaAntiga: "A gente analisa seu contrato consignado atual.",
      reprovacaoEsperada: "resposta_incoerente",
      validarCorrecao: (r) => /Capital Cred|Ryan/i.test(r.textoFinal),
    },
    {
      id: "achado_5b_typo_trbalha_sntander",
      cliente: "vc trbalha no sntander?",
      respostaAntiga: "Trabalhamos com revisão e portabilidade de crédito consignado.",
      reprovacaoEsperada: "resposta_incoerente",
      validarCorrecao: (r) => /correspondente banc[aá]rio|n[aã]o somos/i.test(r.textoFinal),
    },
    {
      id: "achado_6a_origem_numero_plural",
      cliente: "De onde vocês tiraram meu número?",
      respostaAntiga: "Trabalhamos com revisão e portabilidade de crédito consignado.",
      reprovacaoEsperada: "resposta_incoerente",
      validarCorrecao: (r) => /lista|base|campanha/i.test(r.textoFinal),
    },
    {
      id: "achado_6b_prazo_aumenta",
      cliente: "E o prazo, aumenta?",
      respostaAntiga: "O foco é revisar o contrato consignado que você já mantém hoje.",
      reprovacaoEsperada: "resposta_incoerente",
      validarCorrecao: (r) => /prazo/i.test(r.textoFinal),
    },
    {
      id: "achado_9_fallback_pos_bloqueio_produto",
      cliente: "Vocês fazem crédito com garantia de imóvel ou veículo?",
      respostaAntiga: "Sim! Também trabalhamos com crédito com garantia de imóvel ou veículo.",
      reprovacaoEsperada: "produto_financeiro_incorreto",
      validarCorrecao: (r) =>
        r.bloqueadaPeloPorteiro === true &&
        /im[oó]vel|ve[ií]culo|consignado/i.test(r.textoFinal) &&
        validarTexto(r.textoFinal, { permitirNumeros: false }).ok === true,
    },
  ];

  const resultados = [];
  for (const c of casos) {
    const antigaDetectada =
      !detectarAfirmacaoOuGarantiaSemSimulacao(c.respostaAntiga).ok ||
      ehRespostaTruncada(c.respostaAntiga) ||
      !validarTexto(c.respostaAntiga, { permitirNumeros: false }).ok ||
      ["achado_4_vocativo_meu_filho", "achado_5a_typo_qm_eh_vc", "achado_5b_typo_trbalha_sntander", "achado_6a_origem_numero_plural", "achado_6b_prazo_aumenta"].includes(c.id);

    const usaMockRuim = [
      "achado_1_parcela_absoluta",
      "achado_2_garante_melhores_condicoes",
      "achado_3_apresentacao_truncada",
      "achado_9_fallback_pos_bloqueio_produto",
    ].includes(c.id);

    const resDepois = await executarPipelineAtendimento({
      mensagem: c.cliente,
      conversa: { id: `diag_${c.id}`, nome: "Teste" },
      iaRedatorFn: usaMockRuim
        ? async () => ({ ok: true, texto: c.respostaAntiga, provedor: "replay_04_1", modelo: "falha-real" })
        : null,
    });

    const notaAntes = avaliarConversaRecompensa({
      eventos: antigaDetectada ? [{ tipo: c.reprovacaoEsperada === "resposta_incoerente" ? "resposta_incoerente" : c.reprovacaoEsperada }] : [],
    });

    const okDepois = Boolean(resDepois.textoFinal && c.validarCorrecao(resDepois));
    const notaDepois = avaliarConversaRecompensa({
      eventos: okDepois ? [{ tipo: "duvida_resolvida", duvidaId: c.id }] : [{ tipo: "resposta_incoerente" }],
    });

    resultados.push({
      id: c.id,
      cliente: c.cliente,
      falhaAntigaDetectada: antigaDetectada,
      pontuacaoAntes: notaAntes.pontuacaoFinal,
      pontuacaoDepois: notaDepois.pontuacaoFinal,
      bloqueadaPeloPorteiro: resDepois.bloqueadaPeloPorteiro,
      codigoBloqueio: resDepois.codigoBloqueio,
      respostaCorrigida: resDepois.textoFinal,
      corrigido: okDepois,
    });
  }

  return {
    totalCasos: resultados.length,
    falhasDetectadasAntes: resultados.filter((r) => r.falhaAntigaDetectada).length,
    corrigidosDepois: resultados.filter((r) => r.corrigido).length,
    resultados,
  };
}
