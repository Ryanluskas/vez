/*
  ============================================================================
  PERSISTÊNCIA DE ÁUDIO E ESTADO DE CANAL POR CONVERSA (P0-5 + V2)

  Substitui os Maps somente em memória (ultimoAudioPorConversa / estadoCanalPorConversa)
  por registro persistente que sobrevive à reinicialização do motor + trava
  síncrona em processo para impedir duas gerações simultâneas da mesma resposta.
  ============================================================================
*/

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ARQUIVO_PADRAO = path.resolve(process.cwd(), "sessao", "estado_audio_canal.json");
const ESTADOS_BLOQUEANTES = new Set(["reservado", "enviando", "enviado", "confirmado", "resultado_incerto"]);
const ESTADOS_TERMINAIS_LOCK = new Set(["confirmado", "enviado", "resultado_incerto", "falha_pre_envio"]);

export function caminhoEstadoAudio() {
  return process.env.VEZ_ESTADO_AUDIO_ARQUIVO || ARQUIVO_PADRAO;
}

export function calcularFingerprintAudio(texto = "") {
  const norm = String(texto || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  return crypto.createHash("sha256").update(norm).digest("hex");
}

function carregarArquivo(caminho) {
  try {
    if (!fs.existsSync(caminho)) return { conversas: {} };
    const bruto = fs.readFileSync(caminho, "utf8");
    const parsed = JSON.parse(bruto);
    if (!parsed || typeof parsed !== "object" || typeof parsed.conversas !== "object") {
      return { conversas: {} };
    }
    return parsed;
  } catch {
    return { conversas: {} };
  }
}

function salvarArquivoAtomico(caminho, estado) {
  try {
    const dir = path.dirname(caminho);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${caminho}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(estado, null, 2), "utf8");
    fs.renameSync(tmp, caminho);
  } catch {
    // Falha de disco local não deve destruir o estado já gravado no banco
  }
}

function garantirConversa(raiz, idConversa) {
  const chave = String(idConversa);
  if (!raiz.conversas[chave]) {
    raiz.conversas[chave] = {
      id_conversa: chave,
      ultimoCanal: null,
      turnosTextoDesdeAudio: 0,
      audiosEnviados: 0,
      ultimoHashAudio: null,
      ultimo_envio_em: null,
      registros: [],
    };
  }
  return raiz.conversas[chave];
}

function chaveLock({ idConversa, idMensagemEntrada = null, fingerprint = "" }) {
  return `${idConversa}:${idMensagemEntrada || fingerprint}`;
}

export function criarPersistenciaAudio({ caminhoArquivo = null } = {}) {
  const obterCaminho = () => caminhoArquivo || caminhoEstadoAudio();
  const emAndamento = new Set();

  function lerEstadoCanal(idConversa) {
    if (!idConversa) return null;
    const raiz = carregarArquivo(obterCaminho());
    return raiz.conversas[String(idConversa)] ?? null;
  }

  /**
   * Verifica se é seguro enviar conteúdo (áudio ou texto) sem duplicar um áudio
   * já reservado/enviado/confirmado/incerto para o mesmo evento ou conteúdo.
   */
  function verificarDuplicidadeAudio({
    idConversa,
    idMensagemEntrada = null,
    audioId = null,
    texto = "",
  } = {}) {
    const fingerprint = calcularFingerprintAudio(texto);
    const kEvt = idMensagemEntrada ? chaveLock({ idConversa, idMensagemEntrada, fingerprint }) : null;
    const kFp = chaveLock({ idConversa, idMensagemEntrada: null, fingerprint });
    if ((kEvt && emAndamento.has(kEvt)) || emAndamento.has(kFp)) {
      return { bloqueado: true, motivo: "geracao_simultanea_em_andamento", fingerprint };
    }

    const estado = lerEstadoCanal(idConversa);
    if (!estado) return { bloqueado: false, motivo: null, fingerprint };

    const registros = Array.isArray(estado.registros) ? estado.registros : [];

    if (idMensagemEntrada) {
      const mesmoEvento = registros.find(
        (r) =>
          r.id_mensagem_entrada === idMensagemEntrada &&
          r.tipo === "audio" &&
          ESTADOS_BLOQUEANTES.has(r.estado_entrega)
      );
      if (mesmoEvento) {
        return { bloqueado: true, motivo: "audio_ja_registrado_para_evento", registro: mesmoEvento, fingerprint };
      }
    }

    const mesmoConteudo = registros.find(
      (r) =>
        r.tipo === "audio" &&
        r.content_fingerprint === fingerprint &&
        ESTADOS_BLOQUEANTES.has(r.estado_entrega)
    );
    if (mesmoConteudo) {
      return { bloqueado: true, motivo: "audio_mesmo_conteudo_ja_enviado", registro: mesmoConteudo, fingerprint };
    }

    if (audioId) {
      const mesmoAudioId = registros.find(
        (r) =>
          r.tipo === "audio" &&
          r.audio_id === audioId &&
          ESTADOS_BLOQUEANTES.has(r.estado_entrega)
      );
      if (mesmoAudioId) {
        return { bloqueado: true, motivo: "audio_id_ja_enviado", registro: mesmoAudioId, fingerprint };
      }
    }

    return { bloqueado: false, motivo: null, fingerprint };
  }

  /**
   * Bloqueia envio acidental de texto que duplica um áudio já em trânsito,
   * confirmado ou com resultado incerto para o mesmo evento ou conteúdo.
   */
  function verificarTextoDuplicandoAudio({
    idConversa,
    idMensagemEntrada = null,
    texto = "",
  } = {}) {
    const estado = lerEstadoCanal(idConversa);
    const fingerprint = calcularFingerprintAudio(texto);
    if (!estado) return { bloqueado: false, motivo: null, fingerprint };
    const registros = Array.isArray(estado.registros) ? estado.registros : [];
    const estadosAtivos = new Set(["enviando", "enviado", "confirmado", "resultado_incerto"]);
    const dup = registros.find(
      (r) =>
        r.tipo === "audio" &&
        estadosAtivos.has(r.estado_entrega) &&
        (r.content_fingerprint === fingerprint ||
          (idMensagemEntrada && r.id_mensagem_entrada === idMensagemEntrada))
    );
    if (dup) {
      return { bloqueado: true, motivo: "texto_duplicaria_audio", registro: dup, fingerprint };
    }
    return { bloqueado: false, motivo: null, fingerprint };
  }

  function registrarTentativa({
    idConversa,
    tipo = "audio",
    idMensagemEntrada = null,
    audioId = null,
    texto = "",
    finalidadeComercial = null,
    estadoEntrega = "reservado",
    idMensagemExterno = null,
    motivo = null,
  } = {}) {
    if (!idConversa) return null;
    const caminho = obterCaminho();
    const raiz = carregarArquivo(caminho);
    const conv = garantirConversa(raiz, idConversa);
    const fingerprint = calcularFingerprintAudio(texto);
    const agora = new Date().toISOString();

    const existente = conv.registros.find(
      (r) =>
        r.tipo === tipo &&
        r.content_fingerprint === fingerprint &&
        ((idMensagemEntrada && r.id_mensagem_entrada === idMensagemEntrada) ||
          r.estado_entrega === "reservado" ||
          r.estado_entrega === "enviando")
    );

    if (existente) {
      existente.estado_entrega = estadoEntrega;
      if (audioId) existente.audio_id = audioId;
      if (idMensagemExterno) existente.id_mensagem_externo = idMensagemExterno;
      if (motivo) existente.motivo = motivo;
      existente.atualizado_em = agora;
    } else {
      conv.registros.push({
        id_conversa: String(idConversa),
        tipo,
        id_mensagem_entrada: idMensagemEntrada || null,
        audio_id: audioId || null,
        content_fingerprint: fingerprint,
        finalidade_comercial: finalidadeComercial || null,
        estado_entrega: estadoEntrega,
        id_mensagem_externo: idMensagemExterno || null,
        motivo: motivo || null,
        criado_em: agora,
        atualizado_em: agora,
      });
      if (conv.registros.length > 100) {
        conv.registros = conv.registros.slice(-100);
      }
    }

    if (estadoEntrega === "confirmado" || estadoEntrega === "enviado") {
      conv.ultimo_envio_em = agora;
      if (tipo === "audio") {
        conv.ultimoCanal = "audio";
        conv.turnosTextoDesdeAudio = 0;
        conv.audiosEnviados = Number(conv.audiosEnviados || 0) + 1;
        conv.ultimoHashAudio = fingerprint;
      } else {
        conv.ultimoCanal = "texto";
        conv.turnosTextoDesdeAudio = Number(conv.turnosTextoDesdeAudio || 0) + 1;
      }
    }

    if (ESTADOS_TERMINAIS_LOCK.has(estadoEntrega)) {
      if (idMensagemEntrada) {
        emAndamento.delete(chaveLock({ idConversa, idMensagemEntrada, fingerprint }));
      }
      emAndamento.delete(chaveLock({ idConversa, idMensagemEntrada: null, fingerprint }));
    }

    salvarArquivoAtomico(caminho, raiz);
    return conv;
  }

  /**
   * Reserva de forma síncrona (em memória + disco) antes de gerar áudio.
   * Impede que duas execuções simultâneas gerem áudio para a mesma resposta.
   */
  function reservarAudio({
    idConversa,
    idMensagemEntrada = null,
    audioId = null,
    texto = "",
    finalidadeComercial = null,
  } = {}) {
    if (!idConversa) return { reservado: false, motivo: "conversa_ausente" };
    const dup = verificarDuplicidadeAudio({ idConversa, idMensagemEntrada, audioId, texto });
    if (dup.bloqueado) {
      return { reservado: false, motivo: dup.motivo, fingerprint: dup.fingerprint };
    }
    const fingerprint = dup.fingerprint;
    if (idMensagemEntrada) emAndamento.add(chaveLock({ idConversa, idMensagemEntrada, fingerprint }));
    emAndamento.add(chaveLock({ idConversa, idMensagemEntrada: null, fingerprint }));
    registrarTentativa({
      idConversa,
      tipo: "audio",
      idMensagemEntrada,
      audioId,
      texto,
      finalidadeComercial,
      estadoEntrega: "reservado",
    });
    return { reservado: true, motivo: null, fingerprint };
  }

  /**
   * Libera reserva quando a geração/carregamento falhou ANTES de qualquer transmissão,
   * permitindo o fallback seguro para texto contextual autorizado.
   */
  function liberarReservaFalhaPreEnvio({
    idConversa,
    idMensagemEntrada = null,
    texto = "",
    motivo = "falha_geracao_pre_envio",
  } = {}) {
    if (!idConversa) return null;
    return registrarTentativa({
      idConversa,
      tipo: "audio",
      idMensagemEntrada,
      texto,
      estadoEntrega: "falha_pre_envio",
      motivo,
    });
  }

  return {
    lerEstadoCanal,
    verificarDuplicidadeAudio,
    verificarTextoDuplicandoAudio,
    reservarAudio,
    liberarReservaFalhaPreEnvio,
    registrarTentativa,
  };
}
