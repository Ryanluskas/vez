/*
  ============================================================================
  MONITORAMENTO E SAÚDE DO SISTEMA

  Coleta leve (ideal para Core i3-3220 / 8 GB RAM):
  - Sem loops agressivos e sem reiniciar serviços compartilhados.
  - Circuit breaker com limite de tentativas e registro de incidentes.
  - Nunca interfere em outros projetos do computador.
  ============================================================================
*/

import os from "node:os";
import path from "node:path";
import net from "node:net";
import { obterDiretorioEstado, lerJsonSeguro, gravarJsonAtomico } from "./recuperacao_sistema.js";
import { lerPausas } from "./pausa_emergencia.js";

function arquivoIncidentes(dir) {
  return path.join(obterDiretorioEstado(dir), "incidentes.json");
}

export function registrarIncidente({ servico, severidade = "media", mensagem, detalhe = null }, dir = null) {
  const lista = lerJsonSeguro(arquivoIncidentes(dir), []);
  const incidente = {
    id: `inc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    servico,
    severidade,
    mensagem: String(mensagem || "").slice(0, 300),
    detalhe: detalhe ? String(detalhe).slice(0, 300) : null,
    em: new Date().toISOString(),
    resolvido: false,
  };
  const nova = [incidente, ...(Array.isArray(lista) ? lista : [])].slice(0, 150);
  gravarJsonAtomico(arquivoIncidentes(dir), nova);
  return incidente;
}

export function listarIncidentes(dir = null) {
  const lista = lerJsonSeguro(arquivoIncidentes(dir), []);
  return Array.isArray(lista) ? lista : [];
}

/**
 * Circuit breaker simples com limite máximo de falhas e backoff progressivo.
 * Impede ciclos infinitos de reinicialização.
 */
export function criarCircuitBreaker({ limiteFalhas = 3, resfriamentoBaseMs = 30_000, maxResfriamentoMs = 300_000 } = {}) {
  let falhas = 0;
  let abertoAte = 0;
  let tentativasAbertura = 0;

  return {
    podeExecutar(agora = Date.now()) {
      return agora >= abertoAte;
    },
    registrarSucesso() {
      falhas = 0;
      abertoAte = 0;
      tentativasAbertura = 0;
    },
    registrarFalha(agora = Date.now()) {
      falhas++;
      if (falhas >= limiteFalhas) {
        tentativasAbertura++;
        const espera = Math.min(resfriamentoBaseMs * 2 ** (tentativasAbertura - 1), maxResfriamentoMs);
        abertoAte = agora + espera;
      }
      return { falhas, abertoAte };
    },
    estado(agora = Date.now()) {
      return {
        aberto: agora < abertoAte,
        falhas,
        tentativasAbertura,
        abertoAte: abertoAte ? new Date(abertoAte).toISOString() : null,
      };
    },
  };
}

export function coletarMetricasHardware() {
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const usedBytes = Math.max(0, totalBytes - freeBytes);
  const procMem = process.memoryUsage();
  const cpus = os.cpus();

  return {
    plataforma: os.platform(),
    arquitetura: os.arch(),
    cpuModelo: cpus[0]?.model?.trim() || "desconhecido",
    cpuNucleos: cpus.length,
    loadAvg: os.loadavg(),
    ramTotalMB: Math.round(totalBytes / 1048576),
    ramLivreMB: Math.round(freeBytes / 1048576),
    ramUsoPct: Number(((usedBytes / totalBytes) * 100).toFixed(1)),
    processoRssMB: Math.round(procMem.rss / 1048576),
    uptimeSegundos: Math.round(os.uptime()),
  };
}

export function testarPortaLocal(host, porta, timeoutMs = 1200) {
  return new Promise((resolve) => {
    const inicio = Date.now();
    const socket = new net.Socket();
    let finalizado = false;

    const concluir = (online, erro = null) => {
      if (finalizado) return;
      finalizado = true;
      socket.destroy();
      resolve({ online, ms: Date.now() - inicio, erro });
    };

    socket.setTimeout(timeoutMs);
    socket.once("connect", () => concluir(true));
    socket.once("timeout", () => concluir(false, "timeout"));
    socket.once("error", (err) => concluir(false, err.code || err.message));
    socket.connect(porta, host);
  });
}

export async function verificarSaudeCompleta({ dir = null } = {}) {
  const [motor, evolution, postgres, redis, ollama, voz, painel] = await Promise.all([
    testarPortaLocal("127.0.0.1", 3333),
    testarPortaLocal("127.0.0.1", 8085),
    testarPortaLocal("127.0.0.1", 5433),
    testarPortaLocal("127.0.0.1", 6380),
    testarPortaLocal("127.0.0.1", 11434),
    testarPortaLocal("127.0.0.1", 8090),
    testarPortaLocal("127.0.0.1", 3001),
  ]);

  const estado = lerJsonSeguro(path.join(obterDiretorioEstado(dir), "estado_operacional.json"), null);
  const pausas = lerPausas(dir);
  const incidentes = listarIncidentes(dir).slice(0, 15);
  const hardware = coletarMetricasHardware();

  const heartbeatAt = estado?.execucaoAtual?.heartbeatAt || null;
  const heartbeatIdadeSeg = heartbeatAt ? Math.round((Date.now() - Date.parse(heartbeatAt)) / 1000) : null;

  return {
    coletadoEm: new Date().toISOString(),
    hardware,
    pausaGlobal: pausas.global,
    servicos: [
      { id: "painel", nome: "Painel Vez (3001)", online: painel.online, ms: painel.ms, critico: true },
      { id: "motor", nome: "Motor Vez / Webhook (3333)", online: motor.online, ms: motor.ms, critico: true, heartbeatIdadeSeg },
      { id: "evolution", nome: "Evolution API (8085)", online: evolution.online, ms: evolution.ms, critico: true },
      { id: "postgres", nome: "PostgreSQL Evolution (5433)", online: postgres.online, ms: postgres.ms, critico: true },
      { id: "redis", nome: "Redis Evolution (6380)", online: redis.online, ms: redis.ms, critico: false },
      { id: "ollama", nome: "Ollama Local CPU (11434)", online: ollama.online, ms: ollama.ms, critico: false },
      { id: "voz", nome: "Vez Voice Studio (8090)", online: voz.online, ms: voz.ms, critico: false },
      {
        id: "allana",
        nome: "Allana Bot (integração passiva)",
        online: null,
        ms: null,
        critico: false,
        nota: "Serviço externo não gerenciado pelo Vez",
      },
      {
        id: "bot_master",
        nome: "WhatsApp Bot Master (integração passiva)",
        online: null,
        ms: null,
        critico: false,
        nota: "Serviço externo não gerenciado pelo Vez",
      },
    ],
    incidentes,
    ultimaExecucao: estado?.ultimaExecucao || null,
    ultimoRelatorioRecuperacao: estado?.ultimoRelatorioRecuperacao || null,
  };
}
