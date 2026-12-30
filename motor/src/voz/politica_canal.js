/*
  ============================================================================
  POLÍTICA DE CANAL (TEXTO-PRIMEIRO) — EVITA "SO ÁUDIO" E ÁUDIOS ROBÓTICOS

  Modos suportados em VEZ_VOZ_MODO:
    - "desligado":          100% texto.
    - "somente_originais":  áudio apenas quando houver gravação real do Ryan
                            na biblioteca (voz/biblioteca/originais).
    - "seletivo" (padrão):  texto por padrão; áudio no máximo em momentos
                            estratégicos (apresentação, explicação ou objeção),
                            nunca em dois turnos seguidos e nunca em respostas
                            curtas, técnicas, documentais ou de identidade.
  ============================================================================
*/

const CATEGORIAS_ELEGIVEIS_AUDIO = new Set(["apresentacao", "explicacao", "objecao"]);

const REGEX_IDENTIDADE_OU_AUTOMACAO =
  /\b(?:automatizad[oa]|autom[aá]tic[oa]|rob[oô]|bot|assistente\s+virtual|intelig[eê]ncia\s+artificial|chamar\s+o\s+ryan|falar\s+direto\s+com\s+(?:ele|o\s+ryan)|falar\s+diretamente\s+com\s+ele|falar\s+com\s+o\s+ryan)\b/i;

const REGEX_DADOS_SENSIVEIS_OU_DOCS =
  /\b(?:cpf|rg|cnh|contracheque|holerite|extrato\s+de\s+empr[eé]stimo|margem\s+consign[aá]vel)\b/i;

export const MIN_CHARS_AUDIO = 85;
export const MAX_CHARS_AUDIO = 280;
export const COOLDOWN_TURNOS_TEXTO = 2;
export const LIMITE_AUDIOS_ABERTURA = 2;
export const COOLDOWN_APOS_LIMITE_ABERTURA = 4;

export function normalizarModoVoz(valor = process.env.VEZ_VOZ_MODO) {
  const m = String(valor || "seletivo").trim().toLowerCase();
  if (m === "desligado" || m === "off" || m === "texto") return "desligado";
  if (m === "somente_originais" || m === "originais") return "somente_originais";
  return "seletivo";
}

/**
 * Decide deterministicamente se o rascunho deve sair como texto ou áudio (PTT).
 *
 * @param {object} params
 * @param {object} params.rascunho - { categoria, texto_sugerido }
 * @param {object} [params.conversa] - contexto opcional da conversa
 * @param {object} [params.estadoCanal] - { ultimoCanal, turnosTextoDesdeAudio, audiosEnviados }
 * @param {string} [params.modoVoz] - override opcional do modo
 * @param {boolean} [params.vozAtiva] - override opcional de VEZ_VOZ_ATIVA === "1"
 * @param {boolean} [params.temOriginalConsultor] - há gravação humana do Ryan para este texto/chave?
 */
export function decidirCanalEnvio({
  rascunho,
  estadoCanal = null,
  modoVoz = null,
  vozAtiva = process.env.VEZ_VOZ_ATIVA === "1",
  temOriginalConsultor = false,
} = {}) {
  const modo = normalizarModoVoz(modoVoz ?? process.env.VEZ_VOZ_MODO);

  if (!vozAtiva || modo === "desligado") {
    return { canal: "texto", motivo: "voz_desligada" };
  }

  if (modo === "somente_originais" && !temOriginalConsultor) {
    return { canal: "texto", motivo: "sem_original_consultor" };
  }

  const categoria = String(rascunho?.categoria || "").trim().toLowerCase();
  const texto = String(rascunho?.texto_sugerido || "").trim();

  if (!CATEGORIAS_ELEGIVEIS_AUDIO.has(categoria)) {
    return { canal: "texto", motivo: `categoria_${categoria || "indefinida"}` };
  }

  // Jamais responder transparência/identidade ("você é robô?") com áudio sintético
  if (REGEX_IDENTIDADE_OU_AUTOMACAO.test(texto)) {
    return { canal: "texto", motivo: "resposta_identidade_automacao" };
  }

  if (REGEX_DADOS_SENSIVEIS_OU_DOCS.test(texto)) {
    return { canal: "texto", motivo: "conteudo_documental_ou_sensivel" };
  }

  if (texto.length < MIN_CHARS_AUDIO) {
    return { canal: "texto", motivo: "texto_curto" };
  }

  if (texto.length > MAX_CHARS_AUDIO) {
    return { canal: "texto", motivo: "texto_longo" };
  }

  // Ritmo natural anti-spam: nunca 2 áudios seguidos e respeita cooldown mínimo de turnos em texto
  const ultimoCanal = estadoCanal?.ultimoCanal ?? null;
  const turnosTextoDesdeAudio = estadoCanal?.turnosTextoDesdeAudio ?? 99;
  const audiosEnviados = estadoCanal?.audiosEnviados ?? 0;

  if (ultimoCanal === "audio" || turnosTextoDesdeAudio < COOLDOWN_TURNOS_TEXTO) {
    return { canal: "texto", motivo: "cooldown_audio" };
  }

  if (
    audiosEnviados >= LIMITE_AUDIOS_ABERTURA &&
    turnosTextoDesdeAudio < COOLDOWN_APOS_LIMITE_ABERTURA
  ) {
    return { canal: "texto", motivo: "limite_frequencia_audio" };
  }

  return { canal: "audio", motivo: "momento_estrategico" };
}

/**
 * Calcula o próximo estado do canal após um envio confirmado.
 */
export function atualizarEstadoCanal(estadoAtual = null, canalEnviado = "texto", hashAudio = null) {
  const atual = {
    ultimoCanal: estadoAtual?.ultimoCanal ?? null,
    turnosTextoDesdeAudio: estadoAtual?.turnosTextoDesdeAudio ?? 0,
    audiosEnviados: estadoAtual?.audiosEnviados ?? 0,
    ultimoHashAudio: estadoAtual?.ultimoHashAudio ?? null,
  };

  if (canalEnviado === "audio") {
    return {
      ultimoCanal: "audio",
      turnosTextoDesdeAudio: 0,
      audiosEnviados: atual.audiosEnviados + 1,
      ultimoHashAudio: hashAudio ?? atual.ultimoHashAudio,
    };
  }

  return {
    ultimoCanal: "texto",
    turnosTextoDesdeAudio: atual.turnosTextoDesdeAudio + 1,
    audiosEnviados: atual.audiosEnviados,
    ultimoHashAudio: atual.ultimoHashAudio,
  };
}
