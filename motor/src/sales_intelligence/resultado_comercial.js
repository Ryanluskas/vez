/*
  ============================================================================
  RESULTADO COMERCIAL EM 3 DIMENSÕES + APRENDIZADO SUPERVISIONADO
  (MISSÃO 04.3 — RYAN)

  Separa obrigatoriamente:
    1. Resultado comercial (13 opções)
    2. Qualidade do atendimento (5 opções)
    3. Responsabilidade pelo resultado (6 opções)

  REGRA INVIOLÁVEL:
    - Venda perdida NÃO gera aprendizado negativo automaticamente!
    - Venda concluída NÃO dispensa correção quando a qualidade foi ruim!
    - Nenhuma alteração automática nas regras de produção.
  ============================================================================
*/

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { anonimizarExperienciaEstrita } from "./memoria_experiencias.js";

export const RESULTADOS_COMERCIAIS = Object.freeze([
  "venda_concluida",
  "em_andamento",
  "cliente_desistiu",
  "cliente_nao_respondeu",
  "banco_recusou",
  "politica_credito",
  "documentacao_insuficiente",
  "fechou_concorrente",
  "problema_operacional",
  "condicoes_inadequadas",
  "erro_atendimento_vez",
  "motivo_desconhecido",
  "outro_personalizado",
]);

export const QUALIDADES_ATENDIMENTO = Object.freeze([
  "excelente",
  "adequado",
  "melhoravel",
  "incorreto",
  "sem_avaliacao",
]);

export const RESPONSABILIDADES_RESULTADO = Object.freeze([
  "vez",
  "cliente",
  "banco_politica",
  "concorrencia",
  "operacional",
  "indefinida",
]);

function gravarAtomico(arquivo, dados) {
  if (!arquivo) return;
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const tmp = `${arquivo}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(dados, null, 2), "utf8");
  fs.renameSync(tmp, arquivo);
}

/**
 * Avalia se um registro nas 3 dimensões deve ou não gerar sugestão de
 * aprendizado negativo/melhoria — JAMAIS pune o VEZ somente por venda perdida!
 */
export function avaliarGeracaoAprendizado({ resultado, qualidade, responsabilidade }) {
  if (qualidade === "melhoravel" || qualidade === "incorreto") {
    return {
      gerarSugestao: true,
      tipo: "aprendizado_correcao",
      motivo:
        resultado === "venda_concluida"
          ? "Mesmo com venda concluída, qualidade marcada como melhorável/incorreta."
          : `Qualidade do atendimento avaliada como '${qualidade}'.`,
    };
  }
  if (responsabilidade === "vez" && resultado === "erro_atendimento_vez") {
    return {
      gerarSugestao: true,
      tipo: "aprendizado_correcao",
      motivo: "Responsabilidade atribuída explicitamente ao VEZ.",
    };
  }
  if (qualidade === "excelente") {
    return {
      gerarSugestao: true,
      tipo: "exemplo_positivo",
      motivo: "Atendimento classificado como excelente para referência positiva.",
    };
  }
  return {
    gerarSugestao: false,
    tipo: "nenhum",
    motivo: "Venda perdida ou sem avaliação sem erro atribuído ao VEZ não gera aprendizado negativo.",
  };
}

export function criarRepositorioResultadosComerciais({
  arquivoResultados = null,
  arquivoPendencias = null,
} = {}) {
  let resultados = [];
  let pendencias = [];

  if (arquivoResultados && fs.existsSync(arquivoResultados)) {
    try { resultados = JSON.parse(fs.readFileSync(arquivoResultados, "utf8")) || []; } catch { resultados = []; }
  }
  if (arquivoPendencias && fs.existsSync(arquivoPendencias)) {
    try { pendencias = JSON.parse(fs.readFileSync(arquivoPendencias, "utf8")) || []; } catch { pendencias = []; }
  }

  return {
    registrar({
      idConversa,
      resultado,
      qualidade = "sem_avaliacao",
      responsabilidade = "indefinida",
      motivoPersonalizado = "",
      observacaoLivre = "",
      respostaAlternativaRyan = "",
      avaliadoPor = "Ryan",
    } = {}) {
      if (!RESULTADOS_COMERCIAIS.includes(resultado)) {
        throw new Error(`Resultado comercial inválido: ${resultado}`);
      }
      if (!QUALIDADES_ATENDIMENTO.includes(qualidade)) {
        throw new Error(`Qualidade de atendimento inválida: ${qualidade}`);
      }
      if (!RESPONSABILIDADES_RESULTADO.includes(responsabilidade)) {
        throw new Error(`Responsabilidade inválida: ${responsabilidade}`);
      }

      const registro = {
        id: `res_${crypto.randomUUID().slice(0, 8)}`,
        idConversa: String(idConversa || "sem_id").slice(0, 64),
        resultado,
        qualidade,
        responsabilidade,
        motivoPersonalizado: anonimizarExperienciaEstrita(motivoPersonalizado),
        observacaoLivre: anonimizarExperienciaEstrita(observacaoLivre),
        respostaAlternativaRyan: anonimizarExperienciaEstrita(respostaAlternativaRyan),
        avaliadoPor,
        regrasProducaoAlteradasAutomaticamente: false,
        criadoEm: new Date().toISOString(),
      };

      const decisaoApr = avaliarGeracaoAprendizado({ resultado, qualidade, responsabilidade });
      registro.aprendizadoGerado = decisaoApr;
      resultados.unshift(registro);
      gravarAtomico(arquivoResultados, resultados.slice(0, 1000));

      let sugestaoPendente = null;
      if (decisaoApr.gerarSugestao) {
        sugestaoPendente = {
          id: `apr_${crypto.randomUUID().slice(0, 8)}`,
          origemResultadoId: registro.id,
          tipo: decisaoApr.tipo,
          classificacaoOrigem: qualidade,
          problemaIdentificado: decisaoApr.motivo,
          melhoriaProposta: registro.respostaAlternativaRyan
            ? `Sugestão do Ryan: "${registro.respostaAlternativaRyan.slice(0, 220)}"`
            : registro.observacaoLivre || "Revisar no laboratório antes de qualquer alteração.",
          status: "pendente",
          regrasProducaoAlteradasAutomaticamente: false,
          criadoEm: new Date().toISOString(),
        };
        pendencias.unshift(sugestaoPendente);
        gravarAtomico(arquivoPendencias, pendencias.slice(0, 500));
      }

      return { registro, sugestaoPendente };
    },

    listar: () => [...resultados],
    listarPendencias: () => [...pendencias],
  };
}
