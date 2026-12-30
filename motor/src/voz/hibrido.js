/*
  ============================================================================
  ORQUESTRADOR HÍBRIDO DE VOZ — ECONOMIA DE CPU + SEGURANÇA FINANCEIRA

  Ordem de prioridade:
  1. Áudio original gravado pelo consultor (quando existir para a chave);
  2. Cache / biblioteca de áudio já aprovado para texto exatamente igual;
  3. Geração dinâmica (bloqueada se houver valor financeiro sem lastro!);
  4. Degradação automática para texto se o serviço estiver offline ou falhar.

  Regras obrigatórias de segurança:
  - Apresentações com valores financeiros exigem aprovação humana explícita;
  - Todo áudio sintético enviado deve ser identificado como sintético e
    acompanhado das condições completas por escrito.
  ============================================================================
*/

import { criarClienteVoz } from "./cliente_voz.js";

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
  "Áudio gerado por assistente virtual (voz sintética) da CapitalCred — condições completas seguem por escrito abaixo.";

export function criarOrquestradorVozHibrido({ clienteVoz = criarClienteVoz() } = {}) {
  return {
    async prepararRespostaVocal({
      texto,
      chaveFrequente = null,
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

      // 2. Consulta biblioteca para reutilizar áudio original do consultor ou cache aprovado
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

      if (chaveFrequente) {
        const original = biblioteca.find(
          (i) => i.categoria === "original" && i.chave_frequente === chaveFrequente && i.status !== "rejeitado"
        );
        if (original) {
          return {
            modo: "audio_original_consultor",
            fallbackTexto: false,
            reutilizadoCache: true,
            item: original,
            texto: textoLimpo,
            identificacaoSintetica: false,
            requerAprovacaoHumana: exigeAprovacao,
            condicoesPorEscrito: exigeAprovacao ? (condicoesPorEscrito || textoLimpo) : null,
          };
        }

        const aprovado = biblioteca.find(
          (i) =>
            (i.categoria === "frequente" || i.status === "aprovado") &&
            i.chave_frequente === chaveFrequente &&
            i.texto === textoLimpo &&
            i.status !== "rejeitado"
        );
        if (aprovado) {
          return {
            modo: "audio_cache_aprovado",
            fallbackTexto: false,
            reutilizadoCache: true,
            item: aprovado,
            texto: textoLimpo,
            identificacaoSintetica: true,
            avisoSintetico,
            requerAprovacaoHumana: exigeAprovacao,
            condicoesPorEscrito: exigeAprovacao ? (condicoesPorEscrito || textoLimpo) : null,
          };
        }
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
        if (!item || (item.avaliacao_tecnica?.nota_tecnica ?? 10) < 4.5) {
          return {
            modo: "texto",
            fallbackTexto: true,
            motivo: "qualidade_tecnica_insuficiente",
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
