/*
  ============================================================================
  APRENDIZADO COM O RYAN (MISSÃO 04.2)

  - Permite ao Ryan classificar a resposta anterior do Vez em 7 categorias.
  - Compara resposta anterior vs intervenção humana (tudo anonimizado).
  - Gera sugestões em fila de aprovação (`aprendizados_pendentes`).
  - NENHUMA alteração automática em regras de produção.
  ============================================================================
*/

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { anonimizarExperienciaEstrita } from "./memoria_experiencias.js";

export const CLASSIFICACOES_RYAN = Object.freeze([
  "excelente",
  "boa",
  "fraca",
  "robotica",
  "incorreta",
  "perdeu_oportunidade",
  "precisou_intervencao",
]);

function lerJson(arquivo, fallback) {
  if (!arquivo || !fs.existsSync(arquivo)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(arquivo, "utf8"));
  } catch {
    return fallback;
  }
}

function gravarAtomico(arquivo, dados) {
  if (!arquivo) return;
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const tmp = `${arquivo}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(dados, null, 2), "utf8");
  fs.renameSync(tmp, arquivo);
}

function diagnosticarComparacao(classificacao, respostaVez, respostaRyan) {
  const mapaProblema = {
    robotica: "Tom mecânico ou burocrático detectado pelo Ryan.",
    incorreta: "Resposta factualmente ou estrategicamente incorreta.",
    fraca: "Resposta rasa ou pouco útil para avançar a dúvida do cliente.",
    perdeu_oportunidade: "O Vez respondeu sem aproveitar um sinal claro de interesse.",
    precisou_intervencao: "Caso exigiu intervenção humana do Ryan para destravar ou corrigir.",
    boa: "Resposta adequada, com espaço para ajuste fino de estilo.",
    excelente: "Resposta aprovada como referência de qualidade.",
  };

  const mapaRisco = {
    incorreta: "Alto se regra similar for aplicada sem validação no laboratório.",
    perdeu_oportunidade: "Médio: tentar forçar fechamento pode pressionar clientes cautelosos.",
    robotica: "Baixo: ajuste de estilo/variação textual.",
    fraca: "Baixo a médio: manter sempre limites de não inventar valores.",
    precisou_intervencao: "Médio: automatizar caso sensível sem aprovação pode gerar erro.",
    boa: "Baixo.",
    excelente: "Baixo.",
  };

  const melhoria = respostaRyan
    ? `Adotar abordagem semelhante à intervenção humana: "${anonimizarExperienciaEstrita(respostaRyan).slice(0, 200)}"`
    : `Revisar formulação da resposta anterior ("${anonimizarExperienciaEstrita(respostaVez).slice(0, 120)}") no laboratório.`;

  return {
    problemaIdentificado: mapaProblema[classificacao] || "Ajuste comercial sugerido.",
    melhoriaProposta: melhoria,
    beneficioEsperado:
      classificacao === "excelente" || classificacao === "boa"
        ? "Reforçar biblioteca de exemplos positivos."
        : "Reduzir retrabalho humano e elevar clareza/naturalidade.",
    riscoIdentificado: mapaRisco[classificacao] || "Revisar no laboratório antes de adotar.",
  };
}

export function criarGestorAprendizadoRyan({
  arquivoAvaliacoes = null,
  arquivoPendencias = null,
  arquivoVersoes = null,
} = {}) {
  let avaliacoes = lerJson(arquivoAvaliacoes, []);
  let pendencias = lerJson(arquivoPendencias, []);
  let versoes = lerJson(arquivoVersoes, [
    {
      versao: "v1.0.0",
      data: "2026-12-30T00:00:00.000Z",
      descricao: "Versão base Sales Intelligence (Missão 04.2): Cérebro Comercial, Especialista Semântico, Motor de Fechamento e 11 estratégias.",
      aprendizadosAprovados: [],
      comparacaoValidacao: null,
      regrasProducaoAlteradasAutomaticamente: false,
    },
  ]);

  return {
    registrarIntervencaoRyan({
      idConversa = "anon",
      classificacao,
      exemploPositivo = false,
      mensagemCliente = "",
      respostaVez = "",
      respostaRyan = "",
      observacao = "",
      avaliadoPor = "Ryan",
    } = {}) {
      if (!CLASSIFICACOES_RYAN.includes(classificacao)) {
        throw new Error(`Classificação do Ryan inválida: ${classificacao}`);
      }

      const av = {
        id: `av_${crypto.randomUUID().slice(0, 8)}`,
        idConversa: String(idConversa).slice(0, 64),
        classificacao,
        exemploPositivo: Boolean(exemploPositivo),
        contextoAnonimizado: anonimizarExperienciaEstrita(mensagemCliente),
        respostaVezAnonimizada: anonimizarExperienciaEstrita(respostaVez),
        respostaRyanAnonimizada: anonimizarExperienciaEstrita(respostaRyan),
        observacao: anonimizarExperienciaEstrita(observacao),
        avaliadoPor,
        regrasProducaoAlteradasAutomaticamente: false,
        criadoEm: new Date().toISOString(),
      };
      avaliacoes.unshift(av);
      gravarAtomico(arquivoAvaliacoes, avaliacoes.slice(0, 500));

      let sugestao = null;
      const geraSugestao =
        ["fraca", "robotica", "incorreta", "perdeu_oportunidade", "precisou_intervencao"].includes(classificacao) ||
        Boolean(exemploPositivo && respostaRyan);

      if (geraSugestao) {
        const diag = diagnosticarComparacao(classificacao, respostaVez, respostaRyan);
        sugestao = {
          id: `apr_${crypto.randomUUID().slice(0, 8)}`,
          origemAvaliacaoId: av.id,
          classificacaoOrigem: classificacao,
          problemaIdentificado: diag.problemaIdentificado,
          exemploAnonimizado: `Cliente: "${av.contextoAnonimizado}" | Vez: "${av.respostaVezAnonimizada}" | Ryan: "${av.respostaRyanAnonimizada || "—"}"`,
          melhoriaProposta: diag.melhoriaProposta,
          beneficioEsperado: diag.beneficioEsperado,
          riscoIdentificado: diag.riscoIdentificado,
          resultadoLaboratorio: { status: "aguardando_validacao_academy" },
          status: "pendente",
          regrasProducaoAlteradasAutomaticamente: false,
          criadoEm: new Date().toISOString(),
          revisadoEm: null,
        };
        pendencias.unshift(sugestao);
        gravarAtomico(arquivoPendencias, pendencias.slice(0, 500));
      }

      return { avaliacao: av, sugestao };
    },

    decidirAprendizado({ id, decisao, revisadoPor = "Ryan", nota = "" } = {}) {
      if (!["aprovado", "rejeitado"].includes(decisao)) {
        throw new Error("Decisão deve ser 'aprovado' ou 'rejeitado'.");
      }
      const item = pendencias.find((p) => p.id === id);
      if (!item) throw new Error(`Aprendizado não encontrado: ${id}`);

      item.status = decisao;
      item.revisadoEm = new Date().toISOString();
      item.revisadoPor = revisadoPor;
      item.notaRevisao = anonimizarExperienciaEstrita(nota);
      gravarAtomico(arquivoPendencias, pendencias);

      if (decisao === "aprovado") {
        const num = versoes.length;
        versoes.unshift({
          versao: `v1.0.${num}`,
          data: new Date().toISOString(),
          descricao: `Aprendizado aprovado manualmente por ${revisadoPor}: ${item.problemaIdentificado}`,
          aprendizadosAprovados: [item.id],
          comparacaoValidacao: item.resultadoLaboratorio || null,
          regrasProducaoAlteradasAutomaticamente: false,
        });
        gravarAtomico(arquivoVersoes, versoes);
      }

      return item;
    },

    listarAvaliacoes() {
      return [...avaliacoes];
    },
    listarPendencias() {
      return [...pendencias];
    },
    listarVersoes() {
      return [...versoes];
    },
  };
}
