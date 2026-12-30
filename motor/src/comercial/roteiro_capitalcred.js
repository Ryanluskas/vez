/**
 * ============================================================================
 * ROTEIRO OFICIAL DE ATENDIMENTO — CAPITAL CRED (WHATSAPP)
 *
 * Implementa fielmente a folha interna "Roteiro Completo de Atendimento —
 * WhatsApp" da Capital Cred:
 *
 *   ETAPA 1 — Primeiro Contato e Abordagem Inicial (Quebra de Gelo & Autorização)
 *     - Mensagem inicial por escrito (antes dos áudios)
 *     - 1º Áudio — Apresentação (sem "Prazer em falar com você", riscado na folha)
 *     - 2º Áudio — Motivo do contato (redução de taxa de juros no Santander)
 *     - 3º Áudio — Permissão para apresentar a proposta (leve e sem pressão)
 *
 *   ETAPA 2 — Apresentação da Análise e Proposta (Diagnóstico & Oferta de Valor)
 *     - Áudio 1 — Apresentação da análise (diagnóstico dos contratos)
 *     - Áudio 2 — Redução da taxa de juros e prazo (condicionado à aprovação)
 *     - Áudio 3 — Possibilidade de liberação de troco + simulação completa
 *
 * Regras de segurança inegociáveis:
 * - Nunca disparar os áudios de uma só vez (Dica 1: aguardar resposta entre etapas).
 * - Nunca montar/sintetizar a Etapa 2 sem dados validados pelo consultor (Dica 5).
 * - Nunca prometer valores, reduções ou aprovações definitivas (Dica 4).
 * - Todo áudio com valores financeiros exige aprovação humana + identificação
 *   como áudio sintético + condições completas por escrito.
 * ============================================================================
 */

import { primeiroNome } from "../abordagem.js";

export const ETAPAS_ROTEIRO = Object.freeze([
  "etapa1_texto_inicial",
  "etapa1_audio1_apresentacao",
  "etapa1_audio2_motivo",
  "etapa1_audio3_permissao",
  "etapa2_audio1_analise",
  "etapa2_audio2_reducao",
  "etapa2_audio3_troco",
]);

export const DICAS_ESTRATEGICAS_CAPITALCRED = Object.freeze([
  "Não envie os áudios de uma só vez: espere o cliente ouvir e responder entre as etapas.",
  "Fale com naturalidade: transmita a ideia de um estudo personalizado para aquele cliente.",
  "Evite termos técnicos e ritmo acelerado: use linguagem simples e fácil de entender.",
  "Alinhamento de expectativas: não prometa valores ou reduções definitivas antes da aprovação da operação.",
  "Conferência de dados: sempre verifique os números dos contratos antes de iniciar a apresentação.",
]);

export const LOGICA_APRESENTACAO_ETAPA2 = "1_diagnostico -> 2_reducao_juros_parcelas -> 3_beneficio_troco";

const ORIGENS_VALIDADAS = new Set(["consultor", "ferramenta", "sistema_validado"]);

function saudacaoPeriodo(periodo) {
  const p = String(periodo || "boa tarde").trim().toLowerCase();
  if (p.includes("manhã") || p.includes("manha") || p.includes("dia")) return "bom dia";
  if (p.includes("noite")) return "boa noite";
  return "boa tarde";
}

function nomeCurto(nome) {
  return primeiroNome(nome) || "";
}

function prefixoNome(nome) {
  const n = nomeCurto(nome);
  return n ? `${n}, ` : "";
}

/**
 * Monta os 4 blocos individuais da Etapa 1 exatamente conforme a folha oficial,
 * respeitando a transparência do assistente virtual e omitindo a frase riscada
 * ("Prazer em falar com você").
 */
export function montarEtapa1({
  nome,
  periodo = "boa tarde",
  nomeConsultor = "Vez",
  assistenteVirtual = true,
  banco = "Santander",
} = {}) {
  const n = nomeCurto(nome);
  const cumpr = saudacaoPeriodo(periodo);
  const ident = assistenteVirtual
    ? `Meu nome é ${nomeConsultor}, sou assistente virtual da consultoria financeira Capital Cred, juntamente com o ${banco}.`
    : `Meu nome é ${nomeConsultor}, sou consultor financeiro da Capital Cred, juntamente com o ${banco}.`;

  const textoInicial = n ? `${n}, ${cumpr}! Tudo bem?` : `${cumpr.charAt(0).toUpperCase()}${cumpr.slice(1)}! Tudo bem?`;

  return {
    etapa: "etapa_1",
    aguardarRespostaEntrePassos: true,
    passos: [
      {
        id: "etapa1_texto_inicial",
        formato: "texto",
        aguardarResposta: true,
        texto: textoInicial,
        objetivo: "Quebra de gelo inicial por escrito antes dos áudios",
      },
      {
        id: "etapa1_audio1_apresentacao",
        formato: "audio",
        aguardarResposta: true,
        identificacaoSintetica: Boolean(assistenteVirtual),
        texto: `${prefixoNome(nome)}tudo bem? ${ident}`,
        objetivo: "Simpatia e confiança (sem 'Prazer em falar com você', riscado na folha)",
      },
      {
        id: "etapa1_audio2_motivo",
        formato: "audio",
        aguardarResposta: true,
        identificacaoSintetica: Boolean(assistenteVirtual),
        texto: `${prefixoNome(nome)}estou entrando em contato porque surgiu uma nova oportunidade de redução de taxa de juros nos seus contratos do ${banco}. É uma condição que pode trazer benefícios para você.`,
        objetivo: "Despertar curiosidade sem se estender demais",
      },
      {
        id: "etapa1_audio3_permissao",
        formato: "audio",
        aguardarResposta: true,
        identificacaoSintetica: Boolean(assistenteVirtual),
        texto: `Posso te encaminhar uma simulação para você dar uma olhadinha, sem compromisso? Assim você consegue avaliar com tranquilidade se essa oportunidade vale a pena para você.`,
        objetivo: "Pedir autorização de forma leve e sem pressão",
      },
    ],
  };
}

function ehPreenchido(v) {
  return v !== null && v !== undefined && String(v).trim() !== "";
}

function paraNumero(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const s = String(v ?? "")
    .replace(/[R$\s%a-zA-Z]/g, "")
    .replace(/\./g, "")
    .replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/**
 * Valida rigorosamente se os dados da Etapa 2 possuem procedência verificada
 * e coerência aritmética básica antes de permitir qualquer montagem ou síntese.
 */
export function validarDadosAnaliseEtapa2(dados) {
  if (!dados || typeof dados !== "object") {
    return {
      ok: false,
      motivo: "dados_ausentes",
      camposFaltantes: ["dados_analise"],
      avisos: [],
    };
  }

  const origemOk =
    dados.origemValidada === true ||
    ORIGENS_VALIDADAS.has(String(dados.de || "").trim().toLowerCase());

  if (!origemOk) {
    return {
      ok: false,
      motivo: "origem_nao_validada_pelo_consultor",
      camposFaltantes: [],
      avisos: ["Dica 5: confira e valide os dados dos contratos antes de apresentar a Etapa 2."],
    };
  }

  const obrigatorios = [
    "quantidadeContratos",
    "parcelasPorContrato",
    "taxaAtual",
    "totalParcelas",
    "parcelasPagas",
    "parcelasRestantes",
    "novaTaxa",
    "novaQuantidadeParcelas",
    "valorTroco",
  ];

  const camposFaltantes = obrigatorios.filter((c) => !ehPreenchido(dados[c]));
  if (camposFaltantes.length > 0) {
    return {
      ok: false,
      motivo: "campos_obrigatorios_ausentes",
      camposFaltantes,
      avisos: ["Não é permitido estimar ou inventar campos faltantes da análise."],
    };
  }

  const total = paraNumero(dados.totalParcelas);
  const pagas = paraNumero(dados.parcelasPagas);
  const restantes = paraNumero(dados.parcelasRestantes);
  const novas = paraNumero(dados.novaQuantidadeParcelas);

  if (total !== null && pagas !== null && restantes !== null && pagas + restantes > total) {
    return {
      ok: false,
      motivo: "incoerencia_aritmetica_parcelas",
      camposFaltantes: [],
      avisos: [`parcelasPagas (${pagas}) + parcelasRestantes (${restantes}) excede totalParcelas (${total}).`],
    };
  }

  const avisos = [];
  const alongaPrazo = restantes !== null && novas !== null && novas > restantes;
  if (alongaPrazo) {
    avisos.push(
      `Atenção transparência: novaQuantidadeParcelas (${novas}) é maior que parcelasRestantes (${restantes}). Não prometer redução de prazo!`
    );
  }

  return {
    ok: true,
    motivo: null,
    camposFaltantes: [],
    alongaPrazo,
    avisos,
  };
}

/**
 * Monta os 3 áudios da Etapa 2 na lógica obrigatória:
 *   1 (Diagnóstico) -> 2 (Redução de taxa/parcelas) -> 3 (Troco + simulação completa)
 * Bloqueia automaticamente se os dados não estiverem validados pelo consultor.
 */
export function montarEtapa2({ nome, dados, banco = "Santander" } = {}) {
  const validacao = validarDadosAnaliseEtapa2(dados);
  if (!validacao.ok) {
    return {
      ok: false,
      bloqueado: true,
      motivo: validacao.motivo,
      camposFaltantes: validacao.camposFaltantes,
      avisos: validacao.avisos,
      passos: [],
    };
  }

  const n = nomeCurto(nome);
  const voc = n ? `${n}, ` : "";
  const vocFim = n ? `, ${n}` : "";
  const trocoFormatado = String(dados.valorTroco).trim().startsWith("R$")
    ? String(dados.valorTroco).trim()
    : `R$ ${String(dados.valorTroco).trim()}`;

  const trechoPrazo = validacao.alongaPrazo
    ? `Com essa alteração, o novo prazo estimado ficaria em aproximadamente ${dados.novaQuantidadeParcelas} parcelas, dependendo das condições e da aprovação da operação.`
    : `Com essa alteração, existe a possibilidade de reduzir a quantidade de parcelas restantes para aproximadamente ${dados.novaQuantidadeParcelas} parcelas, dependendo das condições e da aprovação da operação.`;

  return {
    ok: true,
    bloqueado: false,
    etapa: "etapa_2",
    logica: LOGICA_APRESENTACAO_ETAPA2,
    requerAprovacaoHumana: true,
    identificacaoSintetica: true,
    aguardarRespostaEntreAudios: true,
    condicoesPorEscritoObrigatorias: true,
    avisos: validacao.avisos,
    passos: [
      {
        id: "etapa2_audio1_analise",
        formato: "audio",
        aguardarResposta: true,
        requerAprovacaoHumana: true,
        identificacaoSintetica: true,
        texto:
          `${voc}fiz uma análise inicial aqui das informações dos seus contratos. ` +
          `Identifiquei que você possui ${dados.quantidadeContratos} contratos em aberto, ` +
          `todos em ${dados.parcelasPorContrato} parcelas, com uma taxa de juros de aproximadamente ${dados.taxaAtual}. ` +
          `Somando todos os contratos, temos ${dados.totalParcelas} parcelas. ` +
          `Desse total, você já pagou ${dados.parcelasPagas} e ainda faltam ${dados.parcelasRestantes}. ` +
          `Vou te explicar uma possibilidade que encontramos na análise.`,
        objetivo: "Diagnóstico claro dos contratos antes de falar em solução ou troco",
      },
      {
        id: "etapa2_audio2_reducao",
        formato: "audio",
        aguardarResposta: true,
        requerAprovacaoHumana: true,
        identificacaoSintetica: true,
        texto:
          `${voc}o que conseguimos verificar é a possibilidade de fazer uma redução na taxa de juros desses contratos. ` +
          `Na simulação, conseguimos trabalhar com a possibilidade de sair de uma taxa de ${dados.taxaAtual} para ${dados.novaTaxa}. ` +
          `${trechoPrazo} A ideia é buscar uma condição melhor para você.`,
        objetivo: "Solução (redução de juros e prazo) condicionada à aprovação",
      },
      {
        id: "etapa2_audio3_troco",
        formato: "audio",
        aguardarResposta: true,
        requerAprovacaoHumana: true,
        identificacaoSintetica: true,
        texto:
          `E tem mais um detalhe${vocFim}. Além da possibilidade de reduzir a taxa de juros ` +
          `${validacao.alongaPrazo ? "e ajustar as parcelas" : "e diminuir a quantidade de parcelas"}, ` +
          `a simulação também pode apresentar a possibilidade de liberar um valor de troco para você. ` +
          `Nesse caso, estamos falando de aproximadamente ${trocoFormatado}. ` +
          `Se você tiver interesse, posso te apresentar a simulação completa, sem compromisso, ` +
          `para que você consiga analisar os valores e entender como ficaria a nova condição.`,
        objetivo: "Benefício adicional (troco) + convite leve para simulação completa",
      },
    ],
    condicoesPorEscrito:
      `Resumo da análise (${banco}) — sujeito à aprovação bancária:\n` +
      `• Contratos em aberto: ${dados.quantidadeContratos} (${dados.parcelasPorContrato} parcelas cada)\n` +
      `• Parcelas totais / pagas / restantes: ${dados.totalParcelas} / ${dados.parcelasPagas} / ${dados.parcelasRestantes}\n` +
      `• Taxa atual → estimada na simulação: ${dados.taxaAtual} → ${dados.novaTaxa}\n` +
      `• Novo prazo estimado: ${dados.novaQuantidadeParcelas} parcelas\n` +
      `• Valor de troco estimado: ${trocoFormatado}`,
  };
}

/**
 * Máquina determinística do roteiro: impõe pausa entre passos (Dica 1),
 * interrompe imediatamente em bloqueios (opt-out/golpe/recusa/humano)
 * e bloqueia a Etapa 2 sem autorização e sem dados validados.
 */
export function proximoPassoRoteiro({
  passosEnviados = [],
  clienteRespondeuUltimo = true,
  clienteAutorizouSimulacao = false,
  dadosAnalise = null,
  bloqueado = false,
  motivoBloqueio = null,
} = {}) {
  if (bloqueado) {
    return { acao: "parar_roteiro", motivo: motivoBloqueio || "conversa_bloqueada_ou_encerrada" };
  }

  const enviados = new Set(Array.isArray(passosEnviados) ? passosEnviados : []);

  if (enviados.size > 0 && !clienteRespondeuUltimo) {
    return { acao: "aguardar_cliente", motivo: "dica_1_nao_enviar_audios_de_uma_vez" };
  }

  for (const id of ETAPAS_ROTEIRO.slice(0, 4)) {
    if (!enviados.has(id)) {
      return { acao: "enviar_passo", etapa: "etapa_1", passoId: id };
    }
  }

  if (!clienteAutorizouSimulacao) {
    return { acao: "aguardar_autorizacao", motivo: "cliente_ainda_nao_autorizou_simulacao" };
  }

  const val = validarDadosAnaliseEtapa2(dadosAnalise);
  if (!val.ok) {
    return {
      acao: "aguardar_consultor",
      motivo: val.motivo,
      camposFaltantes: val.camposFaltantes,
      avisos: val.avisos,
    };
  }

  for (const id of ETAPAS_ROTEIRO.slice(4)) {
    if (!enviados.has(id)) {
      return {
        acao: "enviar_passo",
        etapa: "etapa_2",
        passoId: id,
        requerAprovacaoHumana: true,
        identificacaoSintetica: true,
      };
    }
  }

  return { acao: "concluido", motivo: "etapas_1_e_2_apresentadas" };
}

/**
 * Condução ao vivo da Etapa 1 da folha impressa da Capital Cred (Dica 1:
 * nunca disparar tudo de uma vez; aguardar resposta entre etapas; sem
 * "Prazer em falar com você", riscado na folha; sem travessão/ponto e vírgula).
 */
export function proximasFalasEtapa1({
  nome = "",
  textoCliente = "",
  passoAtual = null,
  banco = "Santander",
  nomeConsultor = process.env.VEZ_NOME_VENDEDOR || "Ryan",
} = {}) {
  const n = nomeCurto(nome);
  const consultor = String(nomeConsultor || "Ryan").trim();
  const mesmoNome = n && n.toLowerCase() === consultor.toLowerCase();
  const voc = n && !mesmoNome ? `${n}, ` : "";
  const abertura = voc ? `${voc}tudo bem?` : "Tudo bem?";
  const t = String(textoCliente || "").toLowerCase();
  const pediuMotivo =
    /\b(?:do\s+que\s+se\s+trata|o\s+que\s+[eé]|qual\s+(?:o\s+)?motivo|pode\s+falar|pode\s+explicar|sobre\s+o\s+que|que\s+assunto)\b/i.test(
      t
    );

  if (!passoAtual) {
    if (pediuMotivo) {
      return {
        passo: "etapa1_apresentacao_e_motivo",
        formato: "audio",
        identificacaoSintetica: false,
        texto:
          `${abertura} Meu nome é ${consultor}, sou consultor financeiro da Capital Cred, juntamente com o ${banco}. ` +
          `Tô entrando em contato porque surgiu uma nova oportunidade de redução de taxa de juros nos seus contratos do ${banco}. ` +
          `Posso puxar uma simulação pra você dar uma olhadinha sem compromisso?`,
      };
    }
    return {
      passo: "etapa1_audio1_apresentacao",
      formato: "audio",
      identificacaoSintetica: false,
      texto:
        `${abertura} Meu nome é ${consultor}, sou consultor financeiro da Capital Cred, juntamente com o ${banco}. ` +
        `Você tem um minutinho pra eu te explicar a oportunidade de redução de taxa nos seus contratos?`,
    };
  }

  if (passoAtual === "etapa1_audio1_apresentacao") {
    return {
      passo: "etapa1_audio2_motivo",
      formato: "audio",
      identificacaoSintetica: false,
      texto:
        `${voc}surgiu uma nova oportunidade de redução de taxa de juros nos seus contratos do ${banco}. ` +
        `É uma condição que pode trazer benefício real pra você. Posso puxar sua simulação sem compromisso?`,
    };
  }

  if (passoAtual === "etapa1_audio2_motivo" || passoAtual === "etapa1_apresentacao_e_motivo") {
    return {
      passo: "etapa1_audio3_permissao",
      formato: "audio",
      identificacaoSintetica: false,
      texto:
        `A ideia é bem simples: a gente analisa os contratos que você já tem no ${banco} pra ver se dá pra baixar a taxa e melhorar suas condições ou liberar um troco. ` +
        `Posso encaminhar a simulação pra você avaliar com calma, sem compromisso?`,
    };
  }

  return null;
}
