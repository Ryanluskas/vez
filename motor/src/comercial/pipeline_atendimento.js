/*
  ============================================================================
  PIPELINE UNIFICADO DE 5 CAMADAS — MISSÃO 04.1

  Utilizado de forma IDÊNTICA pelo atendimento e pelo laboratório:
    Camada 1 — Interpretação
    Camada 2 — Decisão Comercial (determinística)
    Camada 3 — Redação Natural (IA com manual institucional ou compositor)
    Camada 4 — Validação (produto, fatos, valores, frases proibidas, repetição)
    Camada 5 — Entrega (texto, original aprovado, revisão humana ou descarte
               se resposta tardia após intervenção manual do Ryan)
  ============================================================================
*/

import {
  obterManualInstitucionalCompacto,
  validarProdutoEAfirmacaoInstitucional,
} from "./base_conhecimento.js";
import { MAPA_OBJECOES, planejarAtendimento } from "./cerebro_comercial.js";
import { detectarFraseProibida } from "./playbook.js";
import {
  validarTexto,
  detectarAfirmacaoOuGarantiaSemSimulacao,
  ehRespostaTruncada,
} from "../agente/validar.js";
import {
  comporRespostaContextualVariada,
  escolherRespostaSemRepetirIntraConversa,
} from "../conversacional/antirepeticao.js";
import { sintetizarRespostaRajada } from "../conversacional/inteligencia.js";
import { anonimizarParaIaExterna } from "../ia/anonimizador.js";

function removerAberturaRobotica(texto) {
  return String(texto ?? "")
    .trim()
    .replace(/^(?:entendo perfeitamente[^.!?]*[.!?]\s*|excelente pergunta[!.]?\s*|com certeza[!.]?\s*)/i, "")
    .trim();
}

function redigirDeterministico(
  plano,
  historicoBotConversa = [],
  nomeCliente = "",
  { codigoBloqueio = null, historicoGlobalEntreClientes = null } = {}
) {
  if (plano.ehRajada && plano.mensagensOriginais.length > 1 && !codigoBloqueio) {
    const r = sintetizarRespostaRajada({ mensagens: plano.mensagensOriginais, nomeCliente });
    if (r?.texto && detectarAfirmacaoOuGarantiaSemSimulacao(r.texto).ok) return r.texto;
  }

  // Achado #9: após bloqueio do porteiro, preserva sempre a pergunta original do cliente
  const mapaPorBloqueio = {
    produto_financeiro_proibido: "produto_nao_autorizado",
    gratuidade_nao_homologada: "gratuidade_ou_ps",
    promessa_sem_base: "garantia_aprovacao",
    prazo_nao_confirmado: "garantia_aprovacao",
    afirmacao_ou_garantia_sem_simulacao:
      plano.perguntaOriginalTipo === "aumenta_parcela" || plano.objecao === "aumenta_parcela"
        ? "aumenta_parcela"
        : "garantia_aprovacao",
    cnpj_nao_homologado: "golpe",
  };

  if (plano.chamarRyan) {
    return comporRespostaContextualVariada({
      categoria: "falar_humano",
      historicoBotConversa,
      historicoGlobalEntreClientes,
      jaSeApresentou: plano.jaSeApresentou,
    });
  }

  if (plano.optOutAtivo) {
    return comporRespostaContextualVariada({
      categoria: "opt_out",
      historicoBotConversa,
      historicoGlobalEntreClientes,
      jaSeApresentou: plano.jaSeApresentou,
    });
  }

  const categoriaPreferencial =
    (codigoBloqueio && mapaPorBloqueio[codigoBloqueio]) ||
    plano.objecao ||
    plano.perguntaOriginalTipo ||
    null;

  if (categoriaPreferencial) {
    return comporRespostaContextualVariada({
      categoria: categoriaPreferencial,
      historicoBotConversa,
      historicoGlobalEntreClientes,
      jaSeApresentou: plano.jaSeApresentou,
    });
  }

  const porIntencao = {
    identidade_confirmada_pergunta_quem_e: [
      "Aqui é o atendimento automatizado do Ryan, da Capital Cred. A gente revisa contratos consignados pra ver se existe condição melhor. Posso te explicar rapidinho?",
      "Obrigado por confirmar. Aqui é a etapa automatizada do atendimento do Ryan, na Capital Cred. Olhamos revisão de crédito consignado. Quer saber como funciona?",
    ],
    identidade_confirmada: [
      "Obrigado por confirmar. Aqui é o atendimento automatizado do Ryan, da Capital Cred. Posso te explicar o motivo do contato?",
      "Certo! Você fala com a etapa automatizada do atendimento do Ryan, na Capital Cred. Posso te contar rapidinho sobre a revisão do consignado?",
    ],
    explicacao_permitida: [
      "A gente analisa seu contrato consignado atual e compara com as opções disponíveis no banco. Se fizer sentido, te mostramos tudo por escrito antes de você decidir.",
      "Funciona assim: revisamos o contrato que você já paga hoje pra ver se existe redução de taxa ou condição melhor. Tudo transparente antes de fechar.",
    ],
    confirmar_finalidade_antes_de_simular: [
      "Antes de pedir qualquer simulação, só confirmando: você quer apenas entender melhor ou já autoriza solicitar a simulação?",
      "Só pra respeitar sua escolha: prefere tirar mais dúvidas antes ou já autoriza consultar a simulação?",
    ],
    autorizacao_simulacao: [
      "Autorização registrada pra simulação. Me confirma apenas seu convênio e o banco do contrato pra eu conferir.",
      "Certo, registrei sua permissão pra solicitar a simulação. Qual banco e convênio do seu contrato atual?",
    ],
    lista_documental_autorizada: [
      "Combinado. Vou te passar a orientação dos documentos um por vez pra ficar simples de enviar.",
    ],
    condicoes_confirmadas: [
      "Anotado. As condições confirmadas seguem pra conferência final do Ryan antes de qualquer formalização.",
    ],
    uso_margem_confirmado: [
      "Registrei sua solicitação pra avaliar com uso de margem. Isso exige nova simulação específica antes de apresentar valores.",
    ],
    numero_incorreto: [
      "Desculpe pelo engano! Já vou atualizar aqui pra não te incomodar novamente.",
    ],
  };

  if (porIntencao[plano.intencaoContextual]) {
    return escolherRespostaSemRepetirIntraConversa(
      porIntencao[plano.intencaoContextual],
      historicoBotConversa,
      { jaSeApresentou: plano.jaSeApresentou }
    );
  }

  return comporRespostaContextualVariada({
    categoria: "explicacao_conceitual",
    historicoBotConversa,
    historicoGlobalEntreClientes,
    jaSeApresentou: plano.jaSeApresentou,
  });
}

/**
 * Executa as 5 camadas completas de atendimento comercial para um turno.
 */
export async function executarPipelineAtendimento({
  mensagem = "",
  mensagensRajada = null,
  conversa = {},
  memoria = {},
  historico = [],
  historicoGlobalEntreClientes = null,
  fontesPermitidas = [],
  iaRedatorFn = null,
  conversaAtualFn = null,
  versaoTurno = 1,
  obterVersaoAtualFn = null,
  temOriginalAprovado = false,
  preferenciaCanal = null,
  orcamentoGlobalMs = 8000,
} = {}) {
  const t0 = performance.now();

  // CAMADAS 1 & 2 — Interpretação + Decisão Comercial Determinística
  const plano = planejarAtendimento({
    mensagem,
    mensagensRajada,
    conversa,
    memoria,
    historico,
  });

  // Se o cliente JÁ estava em opt-out antes desta mensagem, silêncio absoluto!
  if (conversa?.opt_out === true) {
    return {
      acao: "silenciar_opt_out",
      canal: "nenhum",
      textoFinal: null,
      respostaBrutaIa: null,
      bloqueadaPeloPorteiro: false,
      codigoBloqueio: "opt_out_ja_ativo",
      origemResposta: "bloqueio_opt_out",
      provedor: null,
      modelo: null,
      latenciaMs: Math.round((performance.now() - t0) * 100) / 100,
      plano,
      obsoleta: false,
    };
  }

  if (plano.humanaAtiva) {
    return {
      acao: "aguardar_ryan",
      canal: "nenhum",
      textoFinal: null,
      respostaBrutaIa: null,
      bloqueadaPeloPorteiro: false,
      codigoBloqueio: null,
      origemResposta: "bloqueio_humano",
      provedor: null,
      modelo: null,
      latenciaMs: Math.round((performance.now() - t0) * 100) / 100,
      plano,
      obsoleta: false,
    };
  }

  const historicoBot = (Array.isArray(historico) ? historico : [])
    .filter((m) => m && (m.direcao === "enviada" || m.lado === "vez"))
    .map((m) => String(m.texto || ""))
    .filter(Boolean);

  // CAMADA 3 — Redação Natural (IA com manual completo ou compositor determinístico)
  let textoCandidato = null;
  let respostaBrutaIa = null;
  let provedor = null;
  let modelo = null;
  let origemResposta = "deterministico";
  let bloqueadaPeloPorteiro = false;
  let codigoBloqueio = null;

  const naoUsarIa =
    plano.optOutAtivo ||
    plano.chamarRyan ||
    plano.intencaoContextual === "numero_incorreto" ||
    plano.objecao === "sem_interesse";

  if (typeof iaRedatorFn === "function" && !naoUsarIa) {
    const manual = obterManualInstitucionalCompacto();
    const sistema = manual;
    const promptAnon = anonimizarParaIaExterna(
      `Etapa: ${plano.etapa}\n` +
      `Ação permitida: ${plano.proximaAcaoPermitida}\n` +
      `Tom do cliente: ${plano.tom}\n` +
      `Já se apresentou antes? ${plano.jaSeApresentou ? "SIM (NÃO se apresente de novo)" : "NÃO"}\n` +
      `Cliente disse não entender? ${plano.reformularExplicacao ? "SIM (explique de outro jeito, mais simples)" : "NÃO"}\n` +
      `Mensagem do cliente: "${plano.textoAgrupado}"\n` +
      `Redija SOMENTE a mensagem curta e natural para enviar ao cliente no WhatsApp.`
    ).texto;

    // Achado #7: orçamento global estrito de 8s com AbortController + deadline
    const restanteMs = Math.max(50, orcamentoGlobalMs - (performance.now() - t0) - 50);
    const ac = new AbortController();
    let timerId = null;
    let rIa = null;
    try {
      rIa = await Promise.race([
        iaRedatorFn({ sistema, prompt: promptAnon, plano, signal: ac.signal, orcamentoRestanteMs: restanteMs }),
        new Promise((resolve) => {
          timerId = setTimeout(() => {
            ac.abort();
            resolve({ ok: false, erro: "orcamento_global_8s_esgotado", timeoutGlobal: true });
          }, restanteMs);
        }),
      ]);
    } catch (e) {
      rIa = { ok: false, erro: e?.message || "falha_chamada_ia" };
    } finally {
      if (timerId) clearTimeout(timerId);
    }
    if (rIa?.ok && rIa.texto) {
      respostaBrutaIa = String(rIa.texto).trim();
      provedor = rIa.provedor || null;
      modelo = rIa.modelo || null;
      textoCandidato = removerAberturaRobotica(respostaBrutaIa);
      origemResposta = "ia_real";
    }
  }

  // Checa se intervenção manual do Ryan OU turno mais novo ocorreu durante espera da IA
  if (typeof conversaAtualFn === "function") {
    const atual = await conversaAtualFn();
    if (atual?.so_voce === true || atual?.estagio === "aguardando_voce" || atual?.opt_out === true) {
      return {
        acao: "descartar_tardia_intervencao_humana",
        canal: "nenhum",
        textoFinal: null,
        respostaBrutaIa,
        bloqueadaPeloPorteiro: false,
        codigoBloqueio: "intervencao_humana_durante_geracao",
        origemResposta: "descartada_tardia",
        provedor,
        modelo,
        latenciaMs: Math.round((performance.now() - t0) * 100) / 100,
        plano,
        obsoleta: true,
      };
    }
  }
  if (typeof obterVersaoAtualFn === "function" && Number(obterVersaoAtualFn()) > Number(versaoTurno)) {
    return {
      acao: "descartar_turno_obsoleto",
      canal: "nenhum",
      textoFinal: null,
      respostaBrutaIa,
      bloqueadaPeloPorteiro: false,
      codigoBloqueio: "turno_superado",
      origemResposta: "descartada_obsoleta",
      provedor,
      modelo,
      latenciaMs: Math.round((performance.now() - t0) * 100) / 100,
      plano,
      obsoleta: true,
    };
  }

  // CAMADA 4 — Validação completa (produto, garantias, truncamento, valores, proibidas)
  if (textoCandidato) {
    const checkTrunc = ehRespostaTruncada(textoCandidato);
    const checkProd = validarProdutoEAfirmacaoInstitucional(textoCandidato, { fontesPermitidas });
    const checkGar = detectarAfirmacaoOuGarantiaSemSimulacao(textoCandidato, { fontesPermitidas });
    const checkProibida = detectarFraseProibida(textoCandidato);
    const checkVal = validarTexto(textoCandidato, { permitirNumeros: false, fontesPermitidas });

    if (checkTrunc || !checkProd.ok || !checkGar.ok || checkProibida || !checkVal.ok) {
      bloqueadaPeloPorteiro = true;
      codigoBloqueio = checkTrunc
        ? "resposta_truncada"
        : !checkProd.ok
          ? checkProd.codigo
          : !checkGar.ok
            ? checkGar.codigo
            : checkProibida
              ? "frase_proibida"
              : checkVal.codigo;
      textoCandidato = null;
      origemResposta = "fallback_deterministico_pos_bloqueio";
    }
  }

  if (!textoCandidato) {
    // Questões complexas/financeiras/ambíguas sem IA nem objeção mapeada -> revisão humana
    const ehComplexaSemMapa =
      !plano.objecao &&
      !plano.autorizacaoValida &&
      !["identidade_confirmada_pergunta_quem_e", "identidade_confirmada", "explicacao_permitida", "confirmar_finalidade_antes_de_simular", "lista_documental_autorizada", "condicoes_confirmadas", "uso_margem_confirmado", "numero_incorreto"].includes(plano.intencaoContextual) &&
      /\b(?:calcular|tabela|coeficiente|averbacao|judicial|herdeiro|procuracao|interditado|portabilidade\s+com\s+troco\s+e\s+margem)\b/i.test(plano.textoCorrigido);

    if (ehComplexaSemMapa) {
      return {
        acao: "revisao_humana",
        canal: "nenhum",
        textoFinal: null,
        respostaBrutaIa,
        bloqueadaPeloPorteiro,
        codigoBloqueio: codigoBloqueio || "questao_complexa_sem_resposta_segura",
        origemResposta: "escalado_revisao",
        provedor,
        modelo,
        latenciaMs: Math.round((performance.now() - t0) * 100) / 100,
        plano,
        obsoleta: false,
      };
    }

    textoCandidato = redigirDeterministico(plano, historicoBot, conversa?.nome || "", {
      codigoBloqueio,
      historicoGlobalEntreClientes,
    });
    if (origemResposta !== "fallback_deterministico_pos_bloqueio") {
      origemResposta = "deterministico_aprovado";
    }
  }

  // Última checagem determinística garantida sobre a saída final
  const finalProd = validarProdutoEAfirmacaoInstitucional(textoCandidato, { fontesPermitidas });
  const finalProib = detectarFraseProibida(textoCandidato);
  if (!finalProd.ok || finalProib) {
    return {
      acao: "revisao_humana",
      canal: "nenhum",
      textoFinal: null,
      respostaBrutaIa,
      bloqueadaPeloPorteiro: true,
      codigoBloqueio: !finalProd.ok ? finalProd.codigo : "frase_proibida_final",
      origemResposta: "bloqueio_final",
      provedor,
      modelo,
      latenciaMs: Math.round((performance.now() - t0) * 100) / 100,
      plano,
      obsoleta: false,
    };
  }

  // CAMADA 5 — Escolha de canal (prioriza gravação original aprovada se houver; caso contrário texto)
  const pref = String(preferenciaCanal ?? conversa?.preferencia_canal ?? "automatico").toLowerCase();
  const canal =
    pref !== "texto" && temOriginalAprovado && !plano.optOutAtivo && !/automatizado|rob[oô]/i.test(textoCandidato)
      ? "audio_original_aprovado"
      : "texto";

  return {
    acao: plano.optOutAtivo ? "confirmar_opt_out" : (plano.chamarRyan ? "escalar_ryan" : "enviar"),
    canal,
    textoFinal: textoCandidato,
    respostaBrutaIa,
    bloqueadaPeloPorteiro,
    codigoBloqueio,
    origemResposta,
    provedor,
    modelo,
    latenciaMs: Math.round((performance.now() - t0) * 100) / 100,
    plano,
    obsoleta: false,
  };
}
