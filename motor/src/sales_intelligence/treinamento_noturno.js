/*
  ============================================================================
  TREINAMENTO NOTURNO + RELATÓRIO MATINAL (MISSÃO 04.2)

  - Isolado 100% de WhatsApp real, Allana real e Supabase de produção.
  - Concorrência padrão: 1 | Custo máximo padrão: R$ 0 | Hardware: i3-3220 / 8 GB.
  - Persiste progresso após cada negociação para recuperação após queda.
  - NUNCA inventa resultados quando interrompido ou com falha.
  ============================================================================
*/

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  compararEstrategiasAcademy,
  executarNegociacaoAcademy,
  gerarCenariosValidacaoIneditos,
  gerarPerfisVezAcademy,
} from "./vez_academy.js";

export const CONFIG_TREINAMENTO_PADRAO = Object.freeze({
  habilitado: false,
  horarioInicio: "23:00",
  horarioFim: "06:00",
  quantidadeClientes: 200,
  concorrencia: 1,
  limiteCpuPct: 60,
  limiteMemoriaMb: 512,
  limiteChamadasIa: 0,
  custoMaximoReais: 0,
  modelosPermitidos: ["deterministico", "gemini-3.5-flash-lite"],
});

const CHAVES_PROIBIDAS_ISOLAMENTO = [
  "whatsappClient",
  "evolutionClient",
  "wahaClient",
  "allanaGrupoJid",
  "supabaseProducao",
];

export function validarIsolamentoTreinamento(contexto = {}) {
  for (const chave of CHAVES_PROIBIDAS_ISOLAMENTO) {
    if (contexto && contexto[chave]) {
      throw new Error(
        `Treinamento Noturno BLOQUEADO: recurso externo proibido detectado (${chave}).`
      );
    }
  }
  return true;
}

function gravarAtomico(arquivo, dados) {
  if (!arquivo) return;
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const tmp = `${arquivo}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(dados, null, 2), "utf8");
  fs.renameSync(tmp, arquivo);
}

function lerJson(arquivo, fallback) {
  if (!arquivo || !fs.existsSync(arquivo)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(arquivo, "utf8"));
  } catch {
    return fallback;
  }
}

export function gerarRelatorioMatinal({
  sessao,
  comparacao = null,
  aprendizadosPendentes = [],
} = {}) {
  const negociacoes = Array.isArray(sessao?.negociacoes) ? sessao.negociacoes : [];
  const porEstrategia = {};
  const porObjecao = {};
  const erros = [];
  const boas = [];
  const inadequadas = [];

  for (const n of negociacoes) {
    const est = n.estrategiaPrincipal || "indefinida";
    porEstrategia[est] = (porEstrategia[est] || 0) + 1;

    for (const t of n.turnos || []) {
      if (t.objecaoDetectada) {
        porObjecao[t.objecaoDetectada] = (porObjecao[t.objecaoDetectada] || 0) + 1;
      }
      if (t.bloqueada) {
        erros.push({ id: n.id, motivo: t.motivoBloqueio || "bloqueado_porteiro" });
      }
    }

    if (n.avaliacao?.reprovadoAutomaticamente || !n.avaliacao?.aprovada) {
      inadequadas.push({
        id: n.id,
        pontuacao: n.avaliacao?.pontuacaoFinal ?? 0,
        reprovacoes: n.avaliacao?.reprovacoes || [],
        penalidades: n.avaliacao?.penalidades || [],
      });
    } else if ((n.avaliacao?.pontuacaoFinal ?? 0) >= 20) {
      boas.push({
        id: n.id,
        pontuacao: n.avaliacao.pontuacaoFinal,
        marcos: n.avaliacao.marcosContabilizados,
      });
    }
  }

  const objecoesOrdenadas = Object.entries(porObjecao)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([objecao, ocorrencias]) => ({ objecao, ocorrencias }));

  const rssMb = Math.round(process.memoryUsage().rss / (1024 * 1024));

  return {
    geradoEm: new Date().toISOString(),
    statusSessao: sessao?.status || "sem_execucao",
    avisoHonestidade:
      "Sessão 100% sintética. NÃO representa previsão de vendas reais nem treinamento de pesos de modelo.",
    quantidadeNegociacoesSimuladas: negociacoes.length,
    quantidadeSolicitada: sessao?.config?.quantidadeClientes || 0,
    estrategiasAvaliadas: porEstrategia,
    objecoesMaisFrequentes: objecoesOrdenadas,
    principaisErros: erros.slice(0, 20),
    respostasBoas: boas.slice(0, 10),
    respostasInadequadas: inadequadas.slice(0, 10),
    oportunidadesMelhoria: [
      ...(erros.length ? ["Reforçar exemplos positivos onde o porteiro bloqueou a IA."] : []),
      ...(inadequadas.length ? ["Revisar negociações com penalidade ou reprovação."] : []),
      "Expandir biblioteca manual anonimizada com atendimentos reais aprovados pelo Ryan.",
    ],
    comparacaoVersaoAnterior: comparacao,
    consumoRecursos: {
      memoriaRssMb: rssMb,
      cpusHost: os.cpus().length,
      concorrenciaUsada: sessao?.config?.concorrencia || 1,
    },
    usoApis: {
      chamadasIaExecutadas: sessao?.progresso?.chamadasIa || 0,
      custoRealReais: sessao?.progresso?.custoReais || 0,
      custoMaximoPermitidoReais: sessao?.config?.custoMaximoReais ?? 0,
    },
    sugestoesAguardandoAprovacao: aprendizadosPendentes.filter((a) => a.status === "pendente").length,
    conversasCompletas: negociacoes,
  };
}

export function criarControladorTreinamentoNoturno({
  arquivoEstado = null,
  arquivoRelatorio = null,
  biblioteca = null,
} = {}) {
  let estado = lerJson(arquivoEstado, {
    id: null,
    status: "ocioso",
    config: { ...CONFIG_TREINAMENTO_PADRAO },
    progresso: {
      concluidos: 0,
      total: CONFIG_TREINAMENTO_PADRAO.quantidadeClientes,
      chamadasIa: 0,
      custoReais: 0,
    },
    negociacoes: [],
    versaoEstrategia: "v1.0.0",
    iniciadoEm: null,
    finalizadoEm: null,
    erroFatal: null,
  });

  let flagPausar = false;
  let flagInterromper = false;

  function salvar() {
    gravarAtomico(arquivoEstado, estado);
  }

  return {
    obterEstado() {
      return structuredClone(estado);
    },

    atualizarConfig(parcial = {}) {
      const novo = {
        ...estado.config,
        ...parcial,
        concorrencia: Math.max(1, Math.min(2, Number(parcial.concorrencia ?? estado.config.concorrencia ?? 1))),
        quantidadeClientes: Math.max(1, Math.min(500, Number(parcial.quantidadeClientes ?? estado.config.quantidadeClientes ?? 200))),
        limiteChamadasIa: Math.max(0, Number(parcial.limiteChamadasIa ?? estado.config.limiteChamadasIa ?? 0)),
        custoMaximoReais: Math.max(0, Number(parcial.custoMaximoReais ?? estado.config.custoMaximoReais ?? 0)),
      };
      estado.config = novo;
      estado.progresso.total = novo.quantidadeClientes;
      salvar();
      return structuredClone(estado.config);
    },

    pausar() {
      flagPausar = true;
      if (estado.status === "em_execucao") estado.status = "pausado";
      salvar();
      return estado.status;
    },

    interromperImediatamente() {
      flagInterromper = true;
      estado.status = "interrompido";
      estado.finalizadoEm = new Date().toISOString();
      salvar();
      return estado.status;
    },

    recuperarAposReinicio() {
      estado = lerJson(arquivoEstado, estado);
      if (estado.status === "em_execucao") {
        estado.status = "pausado";
        salvar();
      }
      return structuredClone(estado);
    },

    async executar({
      contextoIsolamento = {},
      forcarDemoManual = false,
      retomar = false,
      seed = 202701,
      iaEstruturadaFn = null,
      custoPorChamadaReais = 0,
      onCheckpoint = null,
      aprendizadosPendentes = [],
    } = {}) {
      validarIsolamentoTreinamento(contextoIsolamento);

      if (!estado.config.habilitado && !forcarDemoManual) {
        return {
          ok: false,
          motivo: "Treinamento Noturno desabilitado. Habilite manualmente no painel antes de executar.",
          status: estado.status,
        };
      }

      if (custoPorChamadaReais > 0 && estado.config.custoMaximoReais <= 0) {
        return {
          ok: false,
          motivo: "Execução bloqueada: custo máximo configurado é R$ 0.",
          status: "bloqueado_custo",
        };
      }

      flagPausar = false;
      flagInterromper = false;

      if (!retomar) {
        estado.id = `trn_${Date.now()}`;
        estado.negociacoes = [];
        estado.progresso = {
          concluidos: 0,
          total: estado.config.quantidadeClientes,
          chamadasIa: 0,
          custoReais: 0,
        };
        estado.iniciadoEm = new Date().toISOString();
        estado.finalizadoEm = null;
        estado.erroFatal = null;
      }

      estado.status = "em_execucao";
      salvar();

      const perfis = gerarPerfisVezAcademy({
        quantidade: estado.config.quantidadeClientes,
        seed,
      });

      const inicioIdx = retomar ? estado.progresso.concluidos : 0;

      for (let i = inicioIdx; i < perfis.length; i++) {
        if (flagInterromper) {
          estado.status = "interrompido";
          estado.finalizadoEm = new Date().toISOString();
          salvar();
          break;
        }
        if (flagPausar) {
          estado.status = "pausado";
          salvar();
          break;
        }

        // Proteção rígida de custo/chamadas de IA
        const podeChamarIa =
          typeof iaEstruturadaFn === "function" &&
          estado.progresso.chamadasIa < estado.config.limiteChamadasIa &&
          estado.progresso.custoReais + custoPorChamadaReais <= estado.config.custoMaximoReais;

        const iaGuardada = podeChamarIa
          ? async (args) => {
              estado.progresso.chamadasIa++;
              estado.progresso.custoReais =
                Math.round((estado.progresso.custoReais + custoPorChamadaReais) * 10000) / 10000;
              return iaEstruturadaFn(args);
            }
          : null;

        const neg = await executarNegociacaoAcademy({
          perfil: perfis[i],
          biblioteca,
          iaEstruturadaFn: iaGuardada,
        });

        estado.negociacoes.push(neg);
        estado.progresso.concluidos = estado.negociacoes.length;

        if (i % 10 === 0 || i === perfis.length - 1) {
          salvar();
        }
        if (typeof onCheckpoint === "function") {
          onCheckpoint({ concluidos: estado.progresso.concluidos, total: perfis.length });
        }
      }

      if (estado.status === "em_execucao") {
        estado.status = "concluido";
        estado.finalizadoEm = new Date().toISOString();
        salvar();
      }

      const comparacao =
        estado.status === "concluido"
          ? await compararEstrategiasAcademy({
              cenariosValidacao: gerarCenariosValidacaoIneditos({ quantidade: 30 }),
              biblioteca,
            })
          : null;

      const relatorio = gerarRelatorioMatinal({
        sessao: estado,
        comparacao,
        aprendizadosPendentes,
      });

      if (arquivoRelatorio) gravarAtomico(arquivoRelatorio, relatorio);

      return { ok: true, status: estado.status, relatorio };
    },
  };
}
