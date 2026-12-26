/*
  ============================================================================
  MÓDULO DE GOVERNANÇA DO PILOTO CONTROLADO — VEZ
  Garante que durante o piloto NENHUM número fora da allowlist receba
  mensagens automáticas, follow-ups ou disparos de robô.
  ============================================================================
*/

import { log } from "./log.js";

// Aceita DDD + número brasileiro, com ou sem 55. O tamanho distingue
// o código do país do DDD 55. Não deduzimos dígitos de uma autorização.
function normalizarTelefone(valor) {
  const texto = String(valor ?? "").trim();
  if (!/^\+?[\d ().-]+$/.test(texto)) return null;
  const digitos = texto.replace(/\D/g, "");
  if (/^55[1-9]\d{9,10}$/.test(digitos)) return digitos;
  if (!texto.startsWith("+") && /^[1-9]\d{9,10}$/.test(digitos)) return "55" + digitos;
  return null;
}

/**
 * Retorna a lista de telefones normalizados autorizados para o piloto.
 */
export function obterTelefonesAutorizados() {
  const raw = process.env.PILOTO_TELEFONES_AUTORIZADOS;
  if (!raw || typeof raw !== "string" || !raw.trim()) {
    return [];
  }
  return raw
    .split(",")
    .map(normalizarTelefone)
    .filter(Boolean);
}

/**
 * Informa se o sistema está operando em modo de piloto controlado.
 */
export function estaEmModoPiloto() {
  const raw = process.env.PILOTO_TELEFONES_AUTORIZADOS;
  return typeof raw === "string" && raw.trim().length > 0;
}

/**
 * Valida se um número específico está autorizado a receber mensagens automáticas.
 *
 * @param {string} telefone - O número do contato (ex: "5511999998888").
 * @returns {boolean} True se autorizado, False se bloqueado.
 */
export function telefoneAutorizadoNoPiloto(telefone) {
  if (!estaEmModoPiloto()) {
    return true; // Sem restrição de piloto ativa
  }

  const numero = normalizarTelefone(telefone);
  return numero !== null && obterTelefonesAutorizados().includes(numero);
}

/**
 * Filtro utilitário para interceptação de mensagens recebidas no motor.
 */
export function verificarBloqueioPiloto(telefone, contexto = "atendimento") {
  if (!estaEmModoPiloto()) return { bloqueado: false };

  const autorizado = telefoneAutorizadoNoPiloto(telefone);
  if (!autorizado) {
    log.info(`[Piloto Controlado] Ação de ${contexto} bloqueada: contato fora da allowlist.`);
    return {
      bloqueado: true,
      motivo: "Telefone não consta em PILOTO_TELEFONES_AUTORIZADOS (fora da allowlist)",
    };
  }

  return { bloqueado: false };
}
