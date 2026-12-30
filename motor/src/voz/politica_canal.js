/*
  ============================================================================
  POLÍTICA DE CANAL (7 FATORES DE PRIORIDADE)

  Ordem determinística de decisão:
    1. Preferência explícita do cliente (ex.: pediu texto)
    2. Contexto da conversa (opt-out, intervenção humana, encerrada)
    3. Existência de gravação original explicitamente aprovada (prioritária em
       `seletivo` E `somente_originais`)
    4. Existência/aprovação de áudio sintético (bloqueia reprovados)
    5. Histórico de envios (cooldown e frequência)
    6. Disponibilidade do serviço de voz
    7. Necessidade de comunicação por escrito (identidade, dados sensíveis,
       textos curtos/longos ou categoria não elegível)
  ============================================================================
*/

const CATEGORIAS_ELEGIVEIS_AUDIO = new Set(["apresentacao", "explicacao", "objecao"]);

const ETAPAS_ENCERRADAS = new Set([
  "encerrado",
  "encerrada",
  "sem_interesse",
  "recusou",
  "concluido",
  "concluida",
  "numero_incorreto",
]);

const REGEX_IDENTIDADE_OU_AUTOMACAO =
  /\b(?:automatizad[oa]|autom[aá]tic[oa]|rob[oô]|bot|assistente\s+virtual|intelig[eê]ncia\s+artificial|chamar\s+o\s+ryan|falar\s+direto\s+com\s+(?:ele|o\s+ryan)|falar\s+diretamente\s+com\s+(?:ele|o\s+ryan)|falar\s+com\s+o\s+ryan)\b/i;

const REGEX_DADOS_SENSIVEIS_OU_DOCS =
  /\b(?:cpf|rg|cnh|contracheque|holerite|extrato\s+de\s+empr[eé]stimo|margem\s+consign[aá]vel)\b/i;

const REGEX_CPF_OU_RG_NUMERICO = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/;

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
 */
export function decidirCanalEnvio({
  rascunho,
  conversa = null,
  estadoCanal = null,
  modoVoz = null,
  vozAtiva = process.env.VEZ_VOZ_ATIVA === "1",
  temOriginalConsultor = false,
  temOriginalAprovado = false,
  temSinteticoAprovado = false,
  audioSinteticoRejeitado = false,
  exigirSinteticoAprovado = false,
  servicoVozDisponivel = true,
  preferenciaCliente = null,
} = {}) {
  const pref = String(preferenciaCliente ?? conversa?.preferencia_canal ?? "").trim().toLowerCase();

  // 1. Preferência explícita do cliente
  if (pref === "texto" || conversa?.prefere_texto === true) {
    return { canal: "texto", motivo: "preferencia_cliente_texto" };
  }

  // 2. Contexto da conversa (opt-out, intervenção humana, encerrada)
  if (conversa?.opt_out === true) {
    return { canal: "texto", motivo: "contexto_opt_out" };
  }
  if (conversa?.so_voce === true || conversa?.estagio === "aguardando_voce") {
    return { canal: "texto", motivo: "contexto_intervencao_humana" };
  }
  if (
    conversa?.atender === false ||
    ETAPAS_ENCERRADAS.has(String(conversa?.etapa || "").trim().toLowerCase())
  ) {
    return { canal: "texto", motivo: "contexto_conversa_encerrada" };
  }

  // 3. Chave geral / modo desligado
  const modo = normalizarModoVoz(modoVoz ?? process.env.VEZ_VOZ_MODO);
  if (!vozAtiva || modo === "desligado") {
    return { canal: "texto", motivo: "voz_desligada" };
  }

  const temOrig = Boolean(temOriginalAprovado || temOriginalConsultor);
  if (modo === "somente_originais" && !temOrig) {
    return { canal: "texto", motivo: "sem_original_consultor" };
  }

  const categoria = String(rascunho?.categoria || "").trim().toLowerCase();
  const texto = String(rascunho?.texto_sugerido || "").trim();

  // 4. Necessidade obrigatória de comunicação por escrito (vale para original e sintético)
  if (categoria === "opt_out") {
    return { canal: "texto", motivo: "categoria_opt_out" };
  }
  if (REGEX_IDENTIDADE_OU_AUTOMACAO.test(texto)) {
    return { canal: "texto", motivo: "resposta_identidade_automacao" };
  }
  if (REGEX_CPF_OU_RG_NUMERICO.test(texto)) {
    return { canal: "texto", motivo: "conteudo_documental_ou_sensivel" };
  }

  if (!temOrig) {
    if (!CATEGORIAS_ELEGIVEIS_AUDIO.has(categoria)) {
      return { canal: "texto", motivo: `categoria_${categoria || "indefinida"}` };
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
  }

  // 5. Histórico de envios (anti-spam / ritmo natural)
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

  // 6. Prioridade de gravação original aprovada (seletivo E somente_originais)
  if (temOrig) {
    return { canal: "audio", origem: "original_aprovado", motivo: "original_aprovado_prioritario" };
  }

  // 7. Disponibilidade do serviço e aprovação/rejeição do sintético
  if (servicoVozDisponivel === false) {
    return { canal: "texto", motivo: "servico_voz_indisponivel" };
  }
  if (audioSinteticoRejeitado === true) {
    return { canal: "texto", motivo: "sintetico_rejeitado" };
  }
  if (exigirSinteticoAprovado && !temSinteticoAprovado) {
    return { canal: "texto", motivo: "sem_sintetico_aprovado" };
  }

  return {
    canal: "audio",
    origem: temSinteticoAprovado ? "sintetico_aprovado" : "sintetico_dinamico",
    motivo: "momento_estrategico",
  };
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
