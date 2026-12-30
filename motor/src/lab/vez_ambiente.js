import { fork } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { criarRedatorPermitido } from "./redacao_permitida.js";

const WORKER = fileURLToPath(new URL("./ambiente_worker.js", import.meta.url));
const TELEFONE_SINTETICO = /^5500\d{9}$/;
const TIMEOUT_MS = 60_000;
const redatores = new Map();

function ambienteMinimo(diretorio, configuracaoVez = null, redacaoLab = null) {
  const env = {};
  for (const chave of ["SystemRoot", "WINDIR", "PATH", "VEZ_OCR_WSL_DIR", "VEZ_OCR_BIN", "TESSDATA_PREFIX"]) {
    if (process.env[chave]) env[chave] = process.env[chave];
  }
  const base = {
    ...env,
    TEMP: diretorio,
    TMP: diretorio,
    TZ: "America/Sao_Paulo",
    BOTZAPZAP_DIR: diretorio,
    VEZ_GATEWAY: "evolution",
    OLLAMA_URL: "http://vez-lab-modelo.invalid",
  };
  if (redacaoLab) {
    base.VEZ_LAB_REDACAO_PERMITIDA = "1";
    return base;
  }
  if (configuracaoVez?.usarOpenAI && configuracaoVez?.chave) {
    base.OPENAI_API_KEY = configuracaoVez.chave;
    base.OPENAI_MODELO = configuracaoVez.modelo || "gpt-4o-mini";
    base.VEZ_PROVEDOR_PRIMARIO = "openai";
    base.VEZ_PROVEDOR_SECUNDARIO = configuracaoVez.fallbackOllama ? "ollama" : "nenhum";
    base.VEZ_LAB_PERMITIR_OPENAI = "1";
  }
  if (configuracaoVez?.usarGemini && configuracaoVez?.chave) {
    base.GEMINI_API_KEY = configuracaoVez.chave;
    base.GEMINI_MODELO = configuracaoVez.modelo || "gemini-3.5-flash-lite";
    base.VEZ_PROVEDOR_PRIMARIO = "gemini";
    base.VEZ_PROVEDOR_SECUNDARIO = configuracaoVez.fallbackOllama ? "ollama" : "nenhum";
    base.VEZ_LAB_PERMITIR_GEMINI = "1";
  }
  if (configuracaoVez?.usarOllama || configuracaoVez?.fallbackOllama) {
    base.OLLAMA_URL = configuracaoVez.ollamaUrl || "http://127.0.0.1:11434";
    base.OLLAMA_MODELO = configuracaoVez.modeloOllama || configuracaoVez.modelo || "qwen2.5:1.5b";
    base.VEZ_LAB_PERMITIR_OLLAMA = "1";
    if (configuracaoVez?.usarOllama && !configuracaoVez?.usarGemini && !configuracaoVez?.usarOpenAI) {
      base.VEZ_PROVEDOR_PRIMARIO = "ollama";
      base.VEZ_PROVEDOR_SECUNDARIO = "nenhum";
    }
  }
  if (configuracaoVez?.usarOpenRouter && configuracaoVez?.chave) {
    base.OPENROUTER_API_KEY = configuracaoVez.chave;
    base.OPENROUTER_MODELO = configuracaoVez.modelo || "deepseek/deepseek-chat";
    base.VEZ_PROVEDOR_PRIMARIO = "openrouter";
    base.OPENROUTER_SITE_URL = "https://capitalcred.com.br";
    base.OPENROUTER_APP_TITLE = "Vez Lab 2.0";
    base.OPENROUTER_MINIMIZAR_PII = "true";
    base.VEZ_LAB_PERMITIR_OPENROUTER = "1";
  }
  return base;
}

/**
 * A instância do motor nunca herda ambiente, relógio, disjuntores ou conexões
 * do processo que orquestra o lote. O processo só expõe operações de fixture.
 */
export async function criarAmbienteVez({ cenario, modoAutonomo = true, configuracaoVez = null, restauracao = null, redacaoLab = null } = {}) {
  if (cenario?.sintetico !== true || !TELEFONE_SINTETICO.test(cenario.telefone ?? "")) {
    throw new Error("O Vez Lab exige um cenário marcado como sintético e um telefone fictício DDD 00.");
  }

  const diretorio = await mkdtemp(join(tmpdir(), "vez-lab-"));
  let filho;
  try {
    filho = fork(WORKER, [], {
      cwd: diretorio,
      env: ambienteMinimo(diretorio, configuracaoVez, redacaoLab),
      execArgv: [],
      stdio: ["ignore", "ignore", "ignore", "ipc"],
      windowsHide: true,
    });
  } catch (erro) {
    await rmdir(diretorio);
    throw erro;
  }

  let sequencia = 0;
  let fechado = false;
  const pendentes = new Map();
  const chave = redacaoLab?.chaveOpenRouter;
  if (redacaoLab && !redatores.has(chave)) redatores.set(chave, criarRedatorPermitido({
    chave, tempoReal: true, pausaOpenRouterAte: process.env.VEZ_LAB_OPENROUTER_PAUSA_ATE,
  }));
  const redator = redacaoLab && (redacaoLab.redator ?? redatores.get(chave));

  function falharPendentes(erro) {
    for (const item of pendentes.values()) {
      clearTimeout(item.timer);
      item.cancelar.abort();
      item.reject(erro);
    }
    pendentes.clear();
  }

  const terminou = new Promise((resolve) => filho.once("exit", (codigo, sinal) => {
    fechado = true;
    falharPendentes(new Error(`Processo sintético do Vez encerrou (${sinal ?? codigo}).`));
    resolve();
  }));
  filho.on("error", (erro) => falharPendentes(erro));
  filho.on("message", ({ id, resultado, erro, tipo, pedido, numero, progresso }) => {
    const item = pendentes.get(id);
    if (!item) return;
    if (tipo === "progresso") {
      item.progresso?.(progresso);
      return;
    }
    if (tipo === "redacao") {
      if (!redator) return;
      void Promise.resolve().then(() => redator({
        plano: pedido.plano, modo: pedido.modo, restanteMs: pedido.restanteMs,
        cancelar: item.cancelar.signal,
        progresso: (etapa, dados) => {
          if (pendentes.get(id) === item && filho.connected) filho.send({ id, numero, tipo: "progresso_redacao", etapa, dados }, () => {});
        },
      })).then((resposta) => {
        if (pendentes.get(id) === item && filho.connected) filho.send({ id, numero, tipo: "resultado_redacao", resposta }, () => {});
      }).catch(() => {
        if (pendentes.get(id) === item && filho.connected) filho.send({ id, numero, tipo: "resultado_redacao", resposta: null }, () => {});
      });
      return;
    }
    clearTimeout(item.timer);
    pendentes.delete(id);
    item.cancelar.abort();
    if (erro) item.reject(new Error(erro));
    else item.resolve(resultado);
  });

  function chamar(operacao, dados, progresso) {
    if (fechado || !filho.connected) return Promise.reject(new Error("Sessão sintética indisponível."));
    return new Promise((resolve, reject) => {
      const id = ++sequencia;
      const cancelar = new AbortController();
      const timer = setTimeout(() => {
        pendentes.delete(id);
        cancelar.abort();
        filho.kill();
        reject(new Error(`Tempo limite da sessão sintética: ${operacao}.`));
      }, TIMEOUT_MS);
      pendentes.set(id, { resolve, reject, timer, cancelar, progresso });
      filho.send({ id, operacao, dados }, (erro) => {
        if (erro && pendentes.delete(id)) {
          clearTimeout(timer);
          cancelar.abort();
          reject(erro);
        }
      });
    });
  }

  let limpeza;
  function encerrar() {
    return limpeza ??= (async () => {
      if (!fechado) filho.kill();
      await terminou;
      await rm(diretorio, { recursive: true, force: true });
    })();
  }

  try {
    const { idCenario, seed, telefone, nomeCliente, simulacao, gateway, convenio, etapaInicial, operacaoAutomatica, instancia, reterRetorno } = cenario;
    await chamar("iniciar", {
      cenario: { idCenario, seed, telefone, nomeCliente, simulacao, gateway, convenio, etapaInicial, operacaoAutomatica, instancia, reterRetorno },
      modoAutonomo,
      restauracao,
      modoRedacao: redacaoLab?.modo,
    });
  } catch (erro) {
    await encerrar();
    throw erro;
  }

  return {
    pid: filho.pid,
    receberTurno: (dados, progresso) => chamar("turno", dados, progresso),
    responderComoConsultor: (dados) => chamar("consultor", dados),
    injetarSimulacao: (dados) => chamar("injetarSimulacao", dados),
    atualizarEtapa: (dados) => chamar("atualizarEtapa", dados),
    aprovarFollowup: (dados) => chamar("aprovarFollowup", dados),
    obterEvidencias: () => chamar("evidencias"),
    operar: (dados) => chamar("operar", dados),
    snapshot: () => chamar("snapshot"),
    encerrar,
  };
}
