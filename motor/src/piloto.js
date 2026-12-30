/*
  ============================================================================
  MÓDULO DE GOVERNANÇA DO PILOTO CONTROLADO — VEZ
  Garante que durante o piloto NENHUM número fora da allowlist receba
  mensagens automáticas, follow-ups, campanhas ou encaminhamentos reais.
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
 * Retorna true quando a trava obrigatória de modo piloto está ligada no ambiente.
 * Com ela ativa, lista vazia ou inválida BLOQUEIA inicialização e todos os envios.
 */
export function ehModoPilotoObrigatorio() {
  const raw = String(process.env.VEZ_MODO_PILOTO_OBRIGATORIO ?? "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "sim";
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
  return (typeof raw === "string" && raw.trim().length > 0) || ehModoPilotoObrigatorio();
}

/**
 * Valida se o motor pode iniciar conectado ao WhatsApp em modo piloto obrigatório.
 * Lança erro claro em português se a allowlist estiver ausente ou inválida.
 */
export function validarConfiguracaoPilotoInicializacao() {
  const obrigatorio = ehModoPilotoObrigatorio();
  const autorizados = obterTelefonesAutorizados();

  if (obrigatorio && autorizados.length === 0) {
    throw new Error(
      "Inicialização bloqueada pelo modo piloto obrigatório (VEZ_MODO_PILOTO_OBRIGATORIO=1): " +
        "configure pelo menos um telefone válido com DDD e número completo em PILOTO_TELEFONES_AUTORIZADOS " +
        "no arquivo motor/.env (ex.: 5562999999999) antes de conectar ao WhatsApp."
    );
  }

  return {
    ativo: estaEmModoPiloto(),
    obrigatorio,
    autorizados,
    campanhasPermitidas: permitirCampanhaOuDisparoEmMassa(),
    grupoRealPermitido: !estaEmModoPiloto(),
  };
}

/**
 * Em modo piloto (ativo ou obrigatório), campanhas e disparos em massa são proibidos.
 */
export function permitirCampanhaOuDisparoEmMassa() {
  return !estaEmModoPiloto();
}

/**
 * Impede encaminhamento de dossiês ou documentos para grupo de pagamento real em modo piloto,
 * exceto quando explicitamente liberado em ambiente de teste controlado.
 */
export function bloquearEnvioGrupoEmPiloto({ permitirGrupoEmPiloto = false } = {}) {
  if (estaEmModoPiloto() && !permitirGrupoEmPiloto) {
    return {
      bloqueado: true,
      motivo:
        "[Piloto Controlado] Encaminhamento de dossiê/documentos para grupo real bloqueado em modo piloto.",
    };
  }
  return { bloqueado: false };
}

/**
 * Valida se um número específico está autorizado a receber mensagens automáticas.
 *
 * @param {string} telefone - O número do contato (ex: "5562999990001").
 * @returns {boolean} True se autorizado, False se bloqueado.
 */
export function telefoneAutorizadoNoPiloto(telefone) {
  const raw = process.env.PILOTO_TELEFONES_AUTORIZADOS;
  const listaInformada = typeof raw === "string" && raw.trim().length > 0;

  if (!listaInformada && !ehModoPilotoObrigatorio()) {
    return true; // Sem restrição de piloto ativa
  }

  const autorizados = obterTelefonesAutorizados();
  if (autorizados.length === 0) {
    // Modo piloto obrigatório ou lista só com entradas inválidas: fail-closed!
    return false;
  }

  const numero = normalizarTelefone(telefone);
  return numero !== null && autorizados.includes(numero);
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
