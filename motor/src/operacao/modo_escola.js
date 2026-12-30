/*
  ============================================================================
  MODO ESCOLA (Padrão: Seg–Sex, 07:00–12:15, America/Sao_Paulo)

  Durante o horário escolar:
  - Nunca afirma que o Ryan está disponível.
  - Nunca promete horário de retorno não confirmado.
  - Orienta o motor a registrar pendências e informar que haverá conferência.
  - Às 12:15 (ou primeira abertura posterior) gera o resumo completo da manhã.
  ============================================================================
*/

import path from "node:path";
import { obterDiretorioEstado, lerJsonSeguro, gravarJsonAtomico } from "./recuperacao_sistema.js";

export const CONFIG_MODO_ESCOLA_PADRAO = Object.freeze({
  ativo: true,
  fuso: "America/Sao_Paulo",
  diasSemana: {
    // 0 = domingo, 1 = segunda ... 6 = sábado
    0: { ativo: false, inicio: "07:00", fim: "12:15" },
    1: { ativo: true, inicio: "07:00", fim: "12:15" },
    2: { ativo: true, inicio: "07:00", fim: "12:15" },
    3: { ativo: true, inicio: "07:00", fim: "12:15" },
    4: { ativo: true, inicio: "07:00", fim: "12:15" },
    5: { ativo: true, inicio: "07:00", fim: "12:15" },
    6: { ativo: false, inicio: "07:00", fim: "12:15" },
  },
  permissoes: {
    atenderAutorizados: true,
    esclarecerDuvidasConhecidas: true,
    solicitarSimulacoesAutorizadas: true,
    acompanharFilaAllana: true,
    prepararApresentacoes: true,
    organizarDocumentos: true,
  },
});

function arquivoConfig(dir) {
  return path.join(obterDiretorioEstado(dir), "modo_escola.json");
}

export function lerConfigModoEscola(dir = null) {
  const salvo = lerJsonSeguro(arquivoConfig(dir), null);
  if (!salvo) return structuredClone(CONFIG_MODO_ESCOLA_PADRAO);
  return {
    ...CONFIG_MODO_ESCOLA_PADRAO,
    ...salvo,
    diasSemana: {
      ...CONFIG_MODO_ESCOLA_PADRAO.diasSemana,
      ...(salvo.diasSemana || {}),
    },
    permissoes: {
      ...CONFIG_MODO_ESCOLA_PADRAO.permissoes,
      ...(salvo.permissoes || {}),
    },
  };
}

export function salvarConfigModoEscola(config, dir = null) {
  const final = {
    ...lerConfigModoEscola(dir),
    ...config,
    atualizadoEm: new Date().toISOString(),
  };
  gravarJsonAtomico(arquivoConfig(dir), final);
  return final;
}

function paraMinutos(hhmm) {
  const [h, m] = String(hhmm || "00:00").split(":").map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function partesNoFuso(data, fuso = "America/Sao_Paulo") {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: fuso,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const map = Object.fromEntries(fmt.formatToParts(data).map((p) => [p.type, p.value]));
  const dias = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hora = map.hour === "24" ? 0 : Number(map.hour);
  const minuto = Number(map.minute);
  return {
    diaSemana: dias[map.weekday] ?? 0,
    minutos: hora * 60 + minuto,
    hhmm: `${String(hora).padStart(2, "0")}:${String(minuto).padStart(2, "0")}`,
  };
}

export function avaliarModoEscola(agora = new Date(), config = CONFIG_MODO_ESCOLA_PADRAO) {
  const data = agora instanceof Date ? agora : new Date(agora);
  const fuso = config?.fuso || "America/Sao_Paulo";
  const { diaSemana, minutos, hhmm } = partesNoFuso(data, fuso);
  const janela = config?.diasSemana?.[diaSemana] || config?.diasSemana?.[String(diaSemana)];
  const ativo = Boolean(
    config?.ativo &&
      janela?.ativo &&
      minutos >= paraMinutos(janela.inicio) &&
      minutos < paraMinutos(janela.fim)
  );

  return {
    ativo,
    fuso,
    horaLocal: hhmm,
    diaSemana,
    janelaAtual: janela || null,
    proximaSaida: ativo ? janela.fim : null,
    diretrizComunicacao: ativo
      ? "Modo Escola ativo: nunca afirme que o Ryan está disponível agora e nunca prometa horário de retorno não confirmado. Para decisões que dependem do consultor, registre a pendência e avise que será necessária uma conferência."
      : "Fora do horário escolar.",
  };
}

/**
 * Gera o resumo consolidado da manhã (13 indicadores reais) às 12:15 ou
 * na primeira inicialização posterior.
 */
export function gerarResumoManha({
  data = new Date().toISOString().slice(0, 10),
  conversasAtendidas = [],
  novasRespostas = 0,
  interessados = 0,
  simulacoesSolicitadas = 0,
  simulacoesPositivas = 0,
  simulacoesNegativas = 0,
  propostasAguardandoAprovacao = 0,
  documentacoesRecebidas = 0,
  propostasProntasCrm = 0,
  aguardandoRetornoHumano = 0,
  psPotencial = 0,
  problemasTecnicos = [],
  prioridadesTarde = [],
} = {}) {
  const prioridades =
    prioridadesTarde.length > 0
      ? prioridadesTarde
      : [
          ...(aguardandoRetornoHumano > 0
            ? [`Responder ${aguardandoRetornoHumano} cliente(s) aguardando retorno humano`]
            : []),
          ...(propostasProntasCrm > 0
            ? [`Conferir ${propostasProntasCrm} proposta(s) pronta(s) para CRM`]
            : []),
          ...(propostasAguardandoAprovacao > 0
            ? [`Aprovar ${propostasAguardandoAprovacao} proposta(s) pendente(s)`]
            : []),
          ...(problemasTecnicos.length > 0
            ? [`Verificar ${problemasTecnicos.length} incidente(s) técnico(s)`]
            : []),
        ];

  return {
    tipo: "resumo_manha",
    data,
    geradoEm: new Date().toISOString(),
    clientesAtendidos: Array.isArray(conversasAtendidas)
      ? conversasAtendidas.length
      : Number(conversasAtendidas) || 0,
    novasRespostas: Number(novasRespostas) || 0,
    clientesInteressados: Number(interessados) || 0,
    simulacoesSolicitadas: Number(simulacoesSolicitadas) || 0,
    simulacoesPositivas: Number(simulacoesPositivas) || 0,
    simulacoesNegativas: Number(simulacoesNegativas) || 0,
    propostasAguardandoAprovacao: Number(propostasAguardandoAprovacao) || 0,
    documentacoesRecebidas: Number(documentacoesRecebidas) || 0,
    propostasProntasCrm: Number(propostasProntasCrm) || 0,
    clientesAguardandoRetornoHumano: Number(aguardandoRetornoHumano) || 0,
    psPotencial: Number(psPotencial) || 0,
    problemasTecnicos,
    prioridadesTarde: prioridades,
  };
}
