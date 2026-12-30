/*
  ============================================================================
  ORQUESTRADOR HÍBRIDO DE VOZ — ECONOMIA DE CPU + SEGURANÇA FINANCEIRA

  Ordem de prioridade:
  1. Áudio original gravado pelo consultor EXPLICITAMENTE APROVADO (compatível
     por finalidade comercial, semântica e dados factuais do cliente);
  2. Cache / biblioteca de áudio sintético EXPLICITAMENTE APROVADO para texto
     igual (nunca reutiliza áudio apenas "não rejeitado" ou "gerado");
  3. Bloqueio imediato se o áudio/voz sintética foi rejeitado pelo Ryan;
  4. Geração dinâmica (bloqueada se houver valor financeiro sem lastro!);
  5. Degradação automática para texto se o serviço estiver offline ou falhar.
  ============================================================================
*/

import { criarClienteVoz } from "./cliente_voz.js";
import {
  ehItemExplicitamenteAprovado,
  ehItemRejeitado,
  inferirFinalidadeComercial,
  selecionarAudioOriginalAprovado,
} from "./biblioteca_originais.js";

const REGEX_VALOR_FINANCEIRO =
  /R\$\s*\d[\d.,]*|\b\d{1,3}(?:,\d{1,2})\s*%|\b\d+\s*(?:reais|real|centavos|parcelas|meses|mil)\b|\b(?:seis|cinco|quatro|tr[eê]s|dois|sete|oito|nove)\s+mil\b/i;

export function contemValorFinanceiro(texto) {
  return REGEX_VALOR_FINANCEIRO.test(String(texto || ""));
}

function normalizarDigitos(texto) {
  return String(texto || "")
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function normTexto(texto) {
  return String(texto || "").trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Confere se todo valor monetário/percentual do texto aparece explicitamente
 * na simulação validada pelo consultor.
 */
export function validarIntegridadeFinanceiraParaAudio(texto, simulacaoValidada = null) {
  const s = String(texto || "");
  if (!contemValorFinanceiro(s)) {
    return { ok: true, contemValores: false, valoresDetectados: [], ausentes: [] };
  }

  const valores = Array.from(
    s.matchAll(/R\$\s*\d[\d.,]*|\d{1,3}(?:,\d{1,2})\s*%/gi)
  ).map((m) => m[0].replace(/\s+/g, ""));

  if (!simulacaoValidada) {
    return {
      ok: false,
      contemValores: true,
      motivo: "simulacao_nao_validada",
      valoresDetectados: valores,
      ausentes: valores,
    };
  }

  const base = normalizarDigitos(JSON.stringify(simulacaoValidada));
  const ausentes = [];
  for (const v of valores) {
    const digitos = v.replace(/[R$%\s.]/gi, "");
    const baseLimpa = base.replace(/\s+/g, "");
    if (!baseLimpa.includes(digitos)) {
      ausentes.push(v);
    }
  }

  if (ausentes.length > 0) {
    return {
      ok: false,
      contemValores: true,
      motivo: "valor_sem_lastro_na_simulacao",
      valoresDetectados: valores,
      ausentes,
    };
  }

  return { ok: true, contemValores: true, valoresDetectados: valores, ausentes: [] };
}

export const AVISO_AUDIO_SINTETICO =
  "Áudio com voz sintética do atendimento automatizado do Ryan (Capital Cred) — condições completas seguem por escrito abaixo.";

export function criarOrquestradorVozHibrido({ clienteVoz = criarClienteVoz() } = {}) {
  return {
    async prepararRespostaVocal({
      texto,
      chaveFrequente = null,
      finalidadeComercial = null,
      categoria = "",
      nomeCliente = "",
      bancoCliente = "",
      cidadeCliente = "",
      convenioCliente = "",
      simulacaoValidada = null,
      condicoesPorEscrito = null,
      motor = null,
      voz = null,
      perfilId = null,
      velocidade = 1.0,
      expressividade = null,
    }) {
      const textoLimpo = String(texto || "").trim();
      if (!textoLimpo) {
        return { modo: "texto", fallbackTexto: true, motivo: "texto_vazio", texto: "" };
      }

      // 1. Segurança financeira obrigatória antes de sintetizar
      const checkFin = validarIntegridadeFinanceiraParaAudio(textoLimpo, simulacaoValidada);
      if (!checkFin.ok) {
        return {
          modo: "bloqueado_seguranca",
          fallbackTexto: false,
          requerAprovacaoHumana: true,
          motivo: checkFin.motivo,
          valoresAusentes: checkFin.ausentes,
        };
      }

      const exigeAprovacao = Boolean(checkFin.contemValores);
      const avisoSintetico = AVISO_AUDIO_SINTETICO;

      // 2. Consulta biblioteca para reutilizar áudio original aprovado ou cache aprovado
      let biblioteca = [];
      try {
        const respBib = await clienteVoz.listarBiblioteca("todos");
        biblioteca = Array.isArray(respBib?.itens) ? respBib.itens : Array.isArray(respBib) ? respBib : [];
      } catch {
        return {
          modo: "texto",
          fallbackTexto: true,
          motivo: "servico_voz_offline",
          texto: textoLimpo,
          requerAprovacaoHumana: exigeAprovacao,
        };
      }

      const finalidadeAlvo =
        finalidadeComercial ||
        inferirFinalidadeComercial({ categoria, texto: textoLimpo, chaveFrequente });

      // 2a. Gravação original do Ryan — exige aprovação explícita + compatibilidade semântica/factual
      const original = selecionarAudioOriginalAprovado(biblioteca, {
        textoAlvo: textoLimpo,
        finalidadeAlvo,
        nomeCliente,
        bancoCliente,
        cidadeCliente,
        convenioCliente,
      });
      if (original) {
        return {
          modo: "audio_original_consultor",
          fallbackTexto: false,
          reutilizadoCache: true,
          item: original,
          texto: textoLimpo,
          finalidadeComercial: finalidadeAlvo,
          identificacaoSintetica: false,
          requerAprovacaoHumana: exigeAprovacao,
          condicoesPorEscrito: exigeAprovacao ? (condicoesPorEscrito || textoLimpo) : null,
        };
      }

      // 2b. Se o texto exato foi reprovado pelo Ryan em voz sintética, bloqueia uso
      const textoNorm = normTexto(textoLimpo);
      const rejeitado = biblioteca.find(
        (i) =>
          i.categoria !== "original" &&
          ehItemRejeitado(i) &&
          normTexto(i.texto) === textoNorm &&
          (!voz || !i.voz || i.voz === voz)
      );
      if (rejeitado) {
        return {
          modo: "texto",
          fallbackTexto: true,
          motivo: "sintetico_rejeitado_pelo_consultor",
          texto: textoLimpo,
          requerAprovacaoHumana: exigeAprovacao,
        };
      }

      // 2c. Cache de áudio sintético EXPLICITAMENTE aprovado pelo Ryan
      const aprovado = biblioteca.find(
        (i) =>
          i.categoria !== "original" &&
          ehItemExplicitamenteAprovado(i) &&
          (normTexto(i.texto) === textoNorm || (chaveFrequente && i.chave_frequente === chaveFrequente && normTexto(i.texto) === textoNorm))
      );
      if (aprovado) {
        return {
          modo: "audio_cache_aprovado",
          fallbackTexto: false,
          reutilizadoCache: true,
          item: aprovado,
          texto: textoLimpo,
          finalidadeComercial: finalidadeAlvo,
          identificacaoSintetica: true,
          avisoSintetico,
          requerAprovacaoHumana: exigeAprovacao,
          condicoesPorEscrito: exigeAprovacao ? (condicoesPorEscrito || textoLimpo) : null,
        };
      }

      // 3. Geração dinâmica (ou reaproveitamento SHA-256 exato no servidor)
      try {
        const gerado = await clienteVoz.gerarAudio({
          texto: textoLimpo,
          motor,
          voz,
          perfilId,
          velocidade,
          expressividade,
          categoria: chaveFrequente ? "frequente" : "gerado",
          chaveFrequente,
          usarCache: true,
          autoOtimizar: true,
          converterWhatsapp: true,
        });

        const item = gerado?.item || gerado;
        if (!item || ehItemRejeitado(item) || (item.avaliacao_tecnica?.nota_tecnica ?? 10) < 4.5) {
          return {
            modo: "texto",
            fallbackTexto: true,
            motivo: ehItemRejeitado(item) ? "sintetico_rejeitado_pelo_consultor" : "qualidade_tecnica_insuficiente",
            texto: textoLimpo,
            requerAprovacaoHumana: exigeAprovacao,
          };
        }

        return {
          modo: gerado?.cache_hit ? "audio_cache_aprovado" : "audio_sintetico_gerado",
          fallbackTexto: false,
          reutilizadoCache: Boolean(gerado?.cache_hit),
          item,
          texto: textoLimpo,
          finalidadeComercial: finalidadeAlvo,
          identificacaoSintetica: true,
          avisoSintetico,
          requerAprovacaoHumana: exigeAprovacao,
          condicoesPorEscrito: exigeAprovacao ? (condicoesPorEscrito || textoLimpo) : null,
        };
      } catch (err) {
        return {
          modo: "texto",
          fallbackTexto: true,
          motivo: "falha_sintese",
          erro: err.message,
          texto: textoLimpo,
          requerAprovacaoHumana: exigeAprovacao,
        };
      }
    },
  };
}
