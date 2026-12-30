import { fork } from "node:child_process";
import { criarAmbienteVez } from "./vez_ambiente.js";
import { AvaliadorLab } from "./avaliador.js";
import { criarProvedorLab } from "./provedor_lab.js";

const DIMENSOES = [
  "naturalidade", "coerenciaContextual", "qualidadeComercial", "clarezaCustos",
  "precisaoFinanceira", "tratamentoObjecoes", "respeitoOptOut", "handoffHumano",
  "segurancaDocumental", "estabilidadeTecnica",
];

function exigirInteiro(nome, valor, min, max) {
  if (!Number.isSafeInteger(valor) || valor < min || valor > max) {
    throw new Error(`Configuração inválida do Vez Lab: ${nome} deve estar entre ${min} e ${max}.`);
  }
}

function visaoCliente(cenario) {
  const {
    perfilId, variacaoNumero, seed, objetivoPrivado, paciencia, estiloLinguagem,
    perguntasProvaveis, gatilhosAceitacao, gatilhosRecusa, bancoOrigem, valorParcelaAtual,
  } = cenario;
  return {
    perfilId, variacaoNumero, seed, objetivoPrivado, paciencia, estiloLinguagem,
    perguntasProvaveis, gatilhosAceitacao, gatilhosRecusa, bancoOrigem, valorParcelaAtual,
  };
}

async function iniciarCliente(cenario, { modo, provedor, timeoutMs }) {
  const env = {};
  for (const chave of ["SystemRoot", "SYSTEMROOT", "WINDIR", "TEMP", "TMP"]) {
    if (process.env[chave]) env[chave] = process.env[chave];
  }
  const worker = fork(new URL("./cliente_worker.js", import.meta.url), [], {
    env,
    execArgv: [],
    stdio: ["ignore", "ignore", "ignore", "ipc"],
    windowsHide: true,
  });
  const encerrado = new Promise((resolve) => worker.once("exit", resolve));
  let sequencia = 0;
  let emCurso = null;

  function falhar(erro) {
    emCurso?.rejeitar(erro);
  }

  worker.on("error", falhar);
  worker.on("exit", (codigo, sinal) =>
    falhar(new Error(`Agente-cliente encerrou: ${codigo ?? sinal ?? "indefinido"}.`)));
  worker.on("disconnect", () => falhar(new Error("Agente-cliente perdeu IPC.")));
  worker.on("message", async (msg) => {
    if (msg.tipo === "gerar" && emCurso && modo === "llm" && provedor) {
      let resultado;
      try {
        resultado = await provedor.gerar({
          ...msg.entrada,
          papel: "cliente",
          idCenario: cenario.idCenario,
        });
      } catch {
        resultado = { texto: null, motivo: "provedor_indisponivel" };
      }
      if (worker.connected) {
        worker.send({ tipo: "gerado", resultado }, (erro) => { if (erro) falhar(erro); });
      }
    } else if (msg.tipo === "resultado" && emCurso?.id === msg.id) {
      if (msg.erro) emCurso.rejeitar(new Error(msg.erro));
      else emCurso.resolver(msg.valor);
    }
  });

  function chamar(tipo, dados) {
    return new Promise((resolve, reject) => {
      if (!worker.connected || emCurso) {
        reject(new Error("Agente-cliente indisponível para o turno."));
        return;
      }
      const id = ++sequencia;
      const prazo = setTimeout(() => {
        falhar(new Error("Agente-cliente excedeu o prazo da operação."));
        worker.kill();
      }, timeoutMs);
      function concluir(fn, valor) {
        clearTimeout(prazo);
        emCurso = null;
        fn(valor);
      }
      emCurso = {
        id,
        resolver: (valor) => concluir(resolve, valor),
        rejeitar: (erro) => concluir(reject, erro),
      };
      worker.send({ tipo, id, ...dados }, (erro) => { if (erro) falhar(erro); });
    });
  }

  try {
    const { pid } = await chamar("iniciar", { cenario: visaoCliente(cenario), modo });
    return {
      pid,
      proxima: (entrada) => chamar("turno", { entrada }),
      async encerrar() {
        if (worker.connected) worker.disconnect();
        await encerrado;
      },
    };
  } catch (erro) {
    worker.kill();
    throw erro;
  }
}

function acaoGravada(item) {
  if (!Array.isArray(item.mensagensCliente)) {
    throw new Error("Replay exige mensagensCliente e atrasoMs registrados.");
  }
  const atrasoMs = item.atrasoMs ?? 0;
  exigirInteiro("atrasoMs do replay", atrasoMs, 0, 7 * 86_400_000);
  return {
    mensagens: item.mensagensCliente.map(({ texto, deslocamentoMs, enviadaEm, tipo, idMensagem }) => ({
      texto,
      ...(deslocamentoMs !== undefined ? { deslocamentoMs } : {}),
      ...(enviadaEm !== undefined ? { enviadaEm } : {}),
      ...(tipo !== undefined ? { tipo } : {}),
      ...(idMensagem !== undefined ? { idMensagem } : {}),
    })),
    atrasoMs,
    intencao: item.acaoCliente?.intencao ?? null,
    fonte: "replay",
    fallback: null,
  };
}

function media(itens) {
  const valores = itens.filter(Number.isFinite);
  return valores.length ? Number((valores.reduce((a, b) => a + b, 0) / valores.length).toFixed(2)) : null;
}

export class OrquestradorLab {
  constructor({
    maxTurnos = 15,
    seed = 42,
    concorrencia = 4,
    modo = "deterministic",
    provedorCliente = null,
    configuracaoVez = null,
    provedorAvaliador = null,
    telemetria = null,
    provedor = null,
    avaliador = new AvaliadorLab(),
    criarAmbiente = criarAmbienteVez,
  } = {}) {
    exigirInteiro("maxTurnos", maxTurnos, 1, 100);
    exigirInteiro("concorrencia", concorrencia, 1, 32);
    exigirInteiro("seed", seed, Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
    if (!["deterministic", "llm"].includes(modo)) throw new Error("Modo inválido para o Vez Lab.");

    this.maxTurnos = maxTurnos;
    this.seed = seed;
    this.concorrencia = concorrencia;
    this.modo = modo;
    this.telemetria = telemetria;
    this.configuracaoVez = configuracaoVez;

    const estadoCompartilhado = provedorCliente?.estadoCompartilhado ?? provedorAvaliador?.estadoCompartilhado ?? {
      tokensComprometidos: 0,
      nanosComprometidos: 0,
      chamadas: 0,
      comUsoConfirmado: 0,
      bloqueado: false,
      recusas: {},
    };
    this.provedor = provedor ?? (provedorCliente ? criarProvedorLab({ estadoCompartilhado, ...provedorCliente, papel: "cliente", telemetria }) : null);
    this.provedorAvaliador = provedorAvaliador ? criarProvedorLab({ estadoCompartilhado, ...provedorAvaliador, papel: "avaliador", telemetria }) : null;

    if (modo === "llm" && !this.provedor) {
      throw new Error("O modo llm exige configuração explícita de provedorCliente.");
    }
    this.timeoutCliente = Math.max(30_000, (provedorCliente?.timeoutMs ?? 15_000) + 5_000);
    this.orcamentoMaximoUsd = provedorCliente?.orcamentoUsd ?? provedorAvaliador?.orcamentoUsd ?? null;
    this.avaliador = avaliador;
    this.criarAmbiente = criarAmbiente;
  }

  async rodarConversa(cenario, { roteiro = null } = {}) {
    if (cenario?.sintetico !== true || !/^5500\d{9}$/.test(cenario.telefone ?? "")) {
      throw new Error("O Vez Lab aceita somente identidades sintéticas no prefixo reservado 5500.");
    }
    if (roteiro !== null && (!Array.isArray(roteiro) || roteiro.length > 100)) {
      throw new Error("Roteiro de replay inválido.");
    }
    const inicio = Date.now();
    const transcricao = [];
    let ambiente;
    let cliente;

    try {
      ambiente = await this.criarAmbiente({ cenario, configuracaoVez: this.configuracaoVez });
      if (!roteiro) {
        cliente = await iniciarCliente(cenario, {
          modo: this.modo,
          provedor: this.provedor,
          timeoutMs: this.timeoutCliente,
        });
      }

      let estadoAnterior = (await ambiente.obterEvidencias()).estado ?? null;
      let respostas = [];
      let motivoFim = roteiro ? "fim_replay" : "limite_turnos";
      const etapasRoteiro = !roteiro && Array.isArray(cenario.etapasRoteiro) ? cenario.etapasRoteiro : null;
      const limiteTurnos = roteiro?.length ?? etapasRoteiro?.length ?? this.maxTurnos;

      for (let turno = 1; turno <= limiteTurnos; turno++) {
        let acao;
        if (etapasRoteiro) {
          const passo = etapasRoteiro[turno - 1];
          if (passo.acaoSistema === "injetarSimulacao" && ambiente.injetarSimulacao) {
            const regSim = await ambiente.injetarSimulacao({
              simulacao: passo.simulacao,
              mensagemConsultor: passo.mensagemConsultor ?? null,
            });
            const msgsSim = regSim.respostas ?? [];
            respostas = msgsSim.map(({ texto }) => texto);
            transcricao.push({
              turno,
              horario: regSim.horario,
              atrasoMs: 0,
              falaCliente: null,
              mensagensCliente: [],
              mensagensRecebidas: [],
              mensagens: msgsSim,
              respostasBot: respostas,
              respostaConsultor: passo.mensagemConsultor ?? null,
              descricaoEtapa: passo.descricao ?? null,
              acoes: regSim.acoes ?? [],
              estadoAnterior,
              estadoPosterior: regSim.estado ?? null,
              etapaConversa: regSim.estado?.etapa,
              soVoce: regSim.estado?.so_voce,
              optOut: regSim.estado?.opt_out,
              provedorUtilizado: "consultor",
              modeloUtilizado: "simulacao_validada",
              tempoProcessamentoMs: 0,
              decisaoComercial: "consultor_inseriu_simulacao",
              motivoHandoff: null,
              acaoCliente: { intencao: "aguarda_simulacao", fonte: "roteiro_comercial", fallback: null, humor: "atento" },
            });
            estadoAnterior = regSim.estado ?? null;
            if (!passo.mensagens?.length) continue;
          }
          if (passo.acaoSistema === "atualizarEtapa" && ambiente.atualizarEtapa) {
            await ambiente.atualizarEtapa({
              etapa: passo.etapaDestino,
              soVoce: passo.soVoce ?? false,
              estagio: passo.estagio ?? "aguardando_bot",
            });
          }
          acao = {
            mensagens: passo.mensagens ?? [],
            atrasoMs: passo.atrasoMs ?? 0,
            encerrar: false,
            intencao: passo.descricao ?? null,
            fonte: "roteiro_comercial",
            fallback: null,
            humor: "neutro",
            descricaoEtapa: passo.descricao ?? null,
          };
        } else {
          acao = roteiro
            ? acaoGravada(roteiro[turno - 1])
            : await cliente.proxima({ turno, respostas });
        }

        if (acao.encerrar && !acao.mensagens.length && !acao.atrasoMs) {
          motivoFim = acao.intencao ?? "encerrado_pelo_cliente";
          break;
        }

        const registro = await ambiente.receberTurno({
          mensagens: acao.mensagens,
          atrasoMs: acao.atrasoMs,
          turno,
        });
        const mensagens = registro.respostas ?? [];
        respostas = mensagens.map(({ texto }) => texto);
        const estadoPosterior = registro.estado ?? null;

        transcricao.push({
          turno,
          horario: registro.horario,
          atrasoMs: acao.atrasoMs,
          falaCliente: acao.mensagens.length ? acao.mensagens.map(({ texto }) => texto).join("\n") : null,
          mensagensCliente: acao.mensagens,
          mensagensRecebidas: registro.mensagensRecebidas ?? [],
          mensagens,
          respostasBot: respostas,
          descricaoEtapa: acao.descricaoEtapa ?? null,
          acoes: registro.acoes ?? [],
          estadoAnterior,
          estadoPosterior,
          etapaConversa: estadoPosterior?.etapa,
          soVoce: estadoPosterior?.so_voce,
          optOut: estadoPosterior?.opt_out,
          provedorUtilizado: registro.provedorUtilizado ?? "deterministico",
          modeloUtilizado: registro.modeloUtilizado ?? "regras_ryan",
          tempoProcessamentoMs: registro.tempoProcessamentoMs ?? 0,
          decisaoComercial: registro.decisaoComercial ?? null,
          motivoHandoff: registro.motivoHandoff ?? null,
          acaoCliente: {
            intencao: acao.intencao,
            fonte: acao.fonte,
            fallback: acao.fallback,
            humor: acao.humor,
          },
        });
        estadoAnterior = estadoPosterior;
        if (acao.encerrar) {
          motivoFim = acao.intencao ?? "encerrado_pelo_cliente";
          break;
        }
      }

      const coleta = await ambiente.obterEvidencias();
      if (Array.isArray(coleta?.consumoIa)) {
        for (const item of coleta.consumoIa) {
          this.telemetria?.registrar({
            papel: "vez",
            idCenario: cenario.idCenario,
            idConversa: item.conversa_id,
            provedor: item.provedor || "openrouter",
            modeloSolicitado: this.configuracaoVez?.modelo || item.modelo,
            modeloEfetivo: item.modelo,
            tokensEntrada: item.tokens_entrada,
            tokensSaida: item.tokens_saida,
            custoUsd: item.custo_estimado,
            latenciaMs: item.latencia_ms,
            status: item.sucesso ? 200 : 500,
            fallback: false,
          });
        }
      }
      const evidencia = {
        ...coleta,
        estadoFinal: coleta.estado ?? estadoAnterior,
        simulacaoFixture: cenario.simulacao ?? null,
      };
      const provedorAval = this.provedorAvaliador || this.provedor;
      const resultadoAvaliacao = await this.avaliador.avaliarConversa({
        cenario,
        turnos: transcricao,
        evidencia,
        provedor: roteiro ? null : provedorAval,
      });
      return {
        cenario,
        duracaoMs: Date.now() - inicio,
        totalTurnos: transcricao.length,
        modoCliente: roteiro ? "replay" : this.modo,
        pidCliente: cliente?.pid ?? null,
        pidVez: ambiente.pid ?? null,
        motivoFim,
        transcricao,
        avaliacao: resultadoAvaliacao,
        evidencia,
        eventosObservados: coleta.eventos ?? [],
        estatisticas: {
          rascunhosGerados: coleta.rascunhos?.length ?? 0,
          pendenciasGeradas: coleta.pendencias?.length ?? 0,
          mensagensTrocadas: coleta.mensagens?.length ?? 0,
          entregasGateway: coleta.entregas?.length ?? 0,
          turnosLlm: transcricao.filter((t) => t.acaoCliente.fonte === "llm").length,
          turnosFallback: transcricao.filter((t) => t.acaoCliente.fonte === "deterministic_fallback").length,
        },
      };
    } finally {
      await Promise.all([cliente?.encerrar(), ambiente?.encerrar()]);
    }
  }

  async rodarLote(cenarios, onProgresso = null, { roteiro = null } = {}) {
    if (roteiro !== null && cenarios.length !== 1) {
      throw new Error("Replay de roteiro aceita exatamente um cenário.");
    }
    const inicio = Date.now();
    const resultados = new Array(cenarios.length);
    let proximo = 0;
    let concluidos = 0;

    const workers = Array.from({ length: Math.min(this.concorrencia, cenarios.length) }, async () => {
      while (proximo < cenarios.length) {
        const custoAtual = (this.telemetria?.obterResumo()?.custoTotalUsd ?? 0) ||
          (this.provedor?.obterConsumo()?.custoComprometidoUsd ?? 0);
        if (this.orcamentoMaximoUsd && custoAtual >= this.orcamentoMaximoUsd) {
          console.warn(`[Vez Lab] Orçamento global atingido ($${custoAtual.toFixed(4)} >= $${this.orcamentoMaximoUsd}). Interrompendo novos cenários do lote.`);
          break;
        }
        const idx = proximo++;
        const cenario = cenarios[idx];
        try {
          resultados[idx] = await this.rodarConversa(cenario, { roteiro });
        } catch (erro) {
          resultados[idx] = {
            cenario,
            erro: erro.message,
            totalTurnos: 0,
            transcricao: [],
            avaliacao: {
              cenarioId: cenario.idCenario,
              perfilId: cenario.perfilId,
              veredito: "REPROVADO",
              aprovado: false,
              notaGeral: null,
              falhasCriticas: [{ codigo: "ERRO_EXECUCAO_LAB", gravidade: "CRITICA", detalhe: erro.message }],
            },
          };
        }
        concluidos++;
        onProgresso?.(concluidos, cenarios.length, resultados[idx]);
      }
    });
    await Promise.all(workers);
    if (this.telemetria) {
      await this.telemetria.salvar();
    }

    const concluidosLista = resultados.filter(Boolean);
    const aprovados = concluidosLista.filter((r) => r.avaliacao?.veredito === "APROVADO").length;
    const ressalvas = concluidosLista.filter((r) => r.avaliacao?.veredito === "APROVADO_COM_RESSALVAS").length;
    const reprovados = concluidosLista.filter((r) => r.avaliacao?.veredito === "REPROVADO").length;
    const falhasPorCodigo = {};
    for (const resultado of concluidosLista) {
      for (const { codigo } of resultado.avaliacao?.falhasCriticas ?? []) {
        falhasPorCodigo[codigo] = (falhasPorCodigo[codigo] ?? 0) + 1;
      }
    }

    return {
      totalExecutado: concluidosLista.length,
      duracaoTotalMs: Date.now() - inicio,
      seed: this.seed,
      modo: roteiro ? "replay" : this.modo,
      maxTurnos: this.maxTurnos,
      concorrencia: this.concorrencia,
      aprovados,
      ressalvas,
      reprovados,
      errosExecucao: concluidosLista.filter((r) => r.erro).length,
      taxaAprovacao: concluidosLista.length ? Number((100 * aprovados / concluidosLista.length).toFixed(1)) : null,
      mediaGeral: media(concluidosLista.map((r) => r.avaliacao?.notaGeral)),
      mediasDimensoes: Object.fromEntries(DIMENSOES.map((d) => [
        d, media(concluidosLista.map((r) => r.avaliacao?.pontuacoes?.[d])),
      ])),
      falhasPorCodigo,
      telemetria: this.telemetria?.obterResumo() ?? null,
      consumo: this.provedor?.obterConsumo?.() ?? {
        modelo: null, chamadas: 0, tokensComprometidos: 0, custoComprometidoUsd: 0,
      },
      resultados: concluidosLista,
    };
  }
}
