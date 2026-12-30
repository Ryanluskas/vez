/*
  ============================================================================
  MOTOR COMERCIAL UNIFICADO — ATENDIMENTO VIVO + LABORATÓRIO (MISSÃO 04.3)

  Única entrada usada tanto pelo atendimento (fluxo/pipeline) quanto pelo
  Vez Academy / testes de competição A vs B vs C.
  Garante que o laboratório teste EXATAMENTE o mesmo cérebro, conhecimento,
  experiências, hierarquia de prioridades e validadores do atendimento real.
  ============================================================================
*/

import { obterConhecimentoPorTopicos } from "../comercial/base_conhecimento.js";
import { classificarAberturaComercial, extrairPerguntasPendentes } from "./compreensao_semantica.js";
import { analisarObjecaoSemantica } from "./especialista_objecoes.js";
import { detectarSinalFechamento } from "./motor_fechamento.js";
import { construirEstadoCerebro } from "./cerebro_estado.js";
import { gerarRespostaAdaptativa, planejarMelhorEstrategia } from "./planejador_estrategias.js";

/**
 * Executa um turno completo com o mesmo pipeline unificado no vivo e no lab.
 */
export async function executarTurnoComercialUnificado({
  idConversa = "sem_id",
  mensagem = "",
  conversa = {},
  memoria = {},
  estadoCerebroAnterior = null,
  historicoBot = [],
  ultimaRespostaConsultor = "",
  bibliotecaExperiencias = null,
  iaEstruturadaFn = null,
  fontesPermitidas = [],
  preferenciaCanal = null,
  statusEnvioAllana = null,
} = {}) {
  const t0 = performance.now();
  const estadoPrev = estadoCerebroAnterior || {};

  const simulacaoValida = Boolean(
    memoria?.simulacao?.status === "validada" ||
      memoria?.simulacao?.alternativas?.length ||
      memoria?.simulacao?.desfavoravel
  );

  const aberturaInfo = classificarAberturaComercial(mensagem, {
    jaSeApresentou: Boolean(estadoPrev.jaSeApresentou || conversa?.ja_se_apresentou),
    identidadeConfirmada: Boolean(estadoPrev.identidadeConfirmada || conversa?.identidade_confirmada || memoria?.identidadeConfirmada),
  });
  const perguntasInfo = extrairPerguntasPendentes(mensagem, estadoPrev.perguntasPendentes || []);
  const objecao = analisarObjecaoSemantica(mensagem);
  const sinalFechamento = detectarSinalFechamento({
    texto: mensagem,
    memoria,
    ultimaPergunta: ultimaRespostaConsultor,
    propostaApresentada: simulacaoValida,
  });

  const experiencias = bibliotecaExperiencias
    ? bibliotecaExperiencias.buscarRelevantes({
        consulta: mensagem,
        etapa: estadoPrev.etapaNegociacao || null,
        objecao: objecao?.categoria || null,
        limite: 2,
      })
    : [];

  const optOutAtivo = Boolean(conversa?.opt_out || objecao?.categoria === "opt_out");
  const humanaAtiva = Boolean(conversa?.so_voce || objecao?.exigeHumano);

  const planoEstrategia = planejarMelhorEstrategia({
    estadoCerebro: estadoPrev,
    mensagem,
    memoria,
    conversa,
    objecao,
    sinalFechamento,
    experiencias,
    simulacaoValida,
    optOutAtivo,
    humanaAtiva,
    aberturaInfo,
    perguntasInfo,
    statusEnvioAllana,
  });

  const gerado = await gerarRespostaAdaptativa({
    planoEstrategia,
    objecao,
    estadoCerebro: estadoPrev,
    memoria,
    conversa,
    mensagem,
    historicoBot,
    experiencias,
    iaEstruturadaFn,
    fontesPermitidas,
  });

  const estadoCerebro = construirEstadoCerebro({
    idConversa,
    conversa,
    memoria,
    mensagem,
    analiseObjecao: objecao,
    sinalFechamento,
    estrategiaEscolhida: planoEstrategia,
    estadoAnterior: estadoPrev,
    preferenciaComunicacao: preferenciaCanal || conversa?.preferencia_canal || "automatico",
    versaoEstrategia: "04.3",
  });

  return {
    texto: gerado.texto,
    canalForcado: gerado.canalForcado || null,
    origem: gerado.origem,
    bloqueada: gerado.bloqueada,
    motivoBloqueio: gerado.motivoBloqueio,
    validacoesAplicadas: gerado.validacoesAplicadas,
    telemetriaIa: gerado.telemetriaIa,
    estrategia: planoEstrategia.estrategia,
    prioridade: planoEstrategia.prioridade,
    planoEstrategia,
    aberturaInfo,
    perguntasInfo,
    objecao,
    sinalFechamento,
    experienciasUsadas: experiencias.map((e) => e.id),
    conhecimentoInjetado: obterConhecimentoPorTopicos(planoEstrategia.topicosConhecimento || []),
    estadoCerebro,
    latenciaTotalMs: Math.round((performance.now() - t0) * 100) / 100,
  };
}
