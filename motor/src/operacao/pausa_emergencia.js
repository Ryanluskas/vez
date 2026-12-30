/*
  ============================================================================
  BOTÃO DE EMERGÊNCIA E PAUSAS GRANULARES PERSISTENTES

  Escopos suportados:
    - global: PAUSAR TODAS AS AUTOMAÇÕES
    - instancia / conversa / campanha / cliente / modulo

  Regras invioláveis:
  - Persistido em disco de forma atômica (sobrevive a reinicialização).
  - NUNCA retoma automaticamente uma pausa manual.
  - Mensagens recebidas continuam sendo gravadas mesmo em pausa.
  ============================================================================
*/

import path from "node:path";
import { obterDiretorioEstado, lerJsonSeguro, gravarJsonAtomico } from "./recuperacao_sistema.js";

const ESCOPOS_VALIDOS = new Set(["global", "instancia", "conversa", "campanha", "cliente", "modulo"]);

function arquivoPausas(dir) {
  return path.join(obterDiretorioEstado(dir), "pausas_operacionais.json");
}

function estadoPadrao() {
  return {
    versao: 1,
    global: {
      ativa: false,
      motivo: null,
      ativadaPor: null,
      ativadaEm: null,
      atualizadaEm: null,
    },
    escopos: {
      instancia: {},
      conversa: {},
      campanha: {},
      cliente: {},
      modulo: {},
    },
    historico: [],
  };
}

export function lerPausas(dir = null) {
  const bruto = lerJsonSeguro(arquivoPausas(dir), null);
  if (!bruto || typeof bruto !== "object") return estadoPadrao();
  return {
    ...estadoPadrao(),
    ...bruto,
    global: { ...estadoPadrao().global, ...(bruto.global || {}) },
    escopos: {
      ...estadoPadrao().escopos,
      ...(bruto.escopos || {}),
    },
    historico: Array.isArray(bruto.historico) ? bruto.historico : [],
  };
}

export function ativarPausa(
  { escopo = "global", alvo = null, motivo = "Pausa manual pelo consultor", ativadaPor = "Ryan" } = {},
  dir = null
) {
  if (!ESCOPOS_VALIDOS.has(escopo)) {
    throw new Error(`Escopo de pausa inválido: ${escopo}`);
  }
  const atual = lerPausas(dir);
  const agora = new Date().toISOString();
  const entrada = {
    ativa: true,
    motivo: String(motivo || "Pausa manual").slice(0, 300),
    ativadaPor: String(ativadaPor || "Ryan").slice(0, 80),
    ativadaEm: agora,
    atualizadaEm: agora,
  };

  if (escopo === "global") {
    atual.global = entrada;
  } else {
    if (!alvo) throw new Error(`Informe o identificador de alvo para pausa de escopo "${escopo}".`);
    atual.escopos[escopo] = {
      ...(atual.escopos[escopo] || {}),
      [String(alvo)]: entrada,
    };
  }

  atual.historico.unshift({ acao: "ativar", escopo, alvo, motivo: entrada.motivo, por: entrada.ativadaPor, em: agora });
  atual.historico = atual.historico.slice(0, 200);
  gravarJsonAtomico(arquivoPausas(dir), atual);
  return atual;
}

export function desativarPausa(
  { escopo = "global", alvo = null, motivo = "Retomada manual pelo consultor", por = "Ryan" } = {},
  dir = null
) {
  if (!ESCOPOS_VALIDOS.has(escopo)) {
    throw new Error(`Escopo de pausa inválido: ${escopo}`);
  }
  const atual = lerPausas(dir);
  const agora = new Date().toISOString();

  if (escopo === "global") {
    atual.global = {
      ativa: false,
      motivo: null,
      ativadaPor: null,
      ativadaEm: null,
      atualizadaEm: agora,
    };
  } else if (alvo && atual.escopos[escopo]) {
    delete atual.escopos[escopo][String(alvo)];
  }

  atual.historico.unshift({ acao: "retomar", escopo, alvo, motivo: String(motivo || "").slice(0, 300), por, em: agora });
  atual.historico = atual.historico.slice(0, 200);
  gravarJsonAtomico(arquivoPausas(dir), atual);
  return atual;
}

/**
 * Verifica se qualquer nível aplicável (global → instância → campanha →
 * cliente → conversa → módulo) está pausado manualmente.
 */
export function estaPausado(
  { instancia = null, conversa = null, campanha = null, cliente = null, modulo = null } = {},
  dir = null
) {
  const estado = lerPausas(dir);
  if (estado.global?.ativa) {
    return { pausado: true, escopo: "global", alvo: null, motivo: estado.global.motivo };
  }
  const pares = [
    ["instancia", instancia],
    ["campanha", campanha],
    ["cliente", cliente],
    ["conversa", conversa],
    ["modulo", modulo],
  ];
  for (const [escopo, alvo] of pares) {
    if (!alvo) continue;
    const item = estado.escopos?.[escopo]?.[String(alvo)];
    if (item?.ativa) {
      return { pausado: true, escopo, alvo: String(alvo), motivo: item.motivo };
    }
  }
  return { pausado: false, escopo: null, alvo: null, motivo: null };
}
