import os from "node:os";
import net from "node:net";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/supabase/servidor";

export const runtime = "nodejs";

function dirSessao() {
  if (process.env.VEZ_STATE_DIR) return path.resolve(/* turbopackIgnore: true */ process.env.VEZ_STATE_DIR);
  const raiz = process.cwd().endsWith("painel") ? path.resolve(/* turbopackIgnore: true */ process.cwd(), "..") : process.cwd();
  return path.join(/* turbopackIgnore: true */ raiz, "motor", "sessao");
}

function lerJson(nome: string) {
  try {
    const p = path.join(/* turbopackIgnore: true */ dirSessao(), nome);
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return null;
  }
}

function testarPorta(porta: number, timeoutMs = 1000): Promise<{ online: boolean; ms: number }> {
  return new Promise((resolve) => {
    const ini = Date.now();
    const s = new net.Socket();
    let done = false;
    const end = (online: boolean) => {
      if (done) return;
      done = true;
      s.destroy();
      resolve({ online, ms: Date.now() - ini });
    };
    s.setTimeout(timeoutMs);
    s.once("connect", () => end(true));
    s.once("timeout", () => end(false));
    s.once("error", () => end(false));
    s.connect(porta, "127.0.0.1");
  });
}

export async function GET() {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });

  const [motor, evolution, postgres, redis, ollama, voz] = await Promise.all([
    testarPorta(3333),
    testarPorta(8085),
    testarPorta(5433),
    testarPorta(6380),
    testarPorta(11434),
    testarPorta(8090),
  ]);

  const estado = lerJson("estado_operacional.json");
  const pausas = lerJson("pausas_operacionais.json");
  const incidentes = lerJson("incidentes.json") ?? [];
  const totalMem = os.totalmem();
  const freeMem = os.freemem();

  return NextResponse.json({
    coletadoEm: new Date().toISOString(),
    hardware: {
      cpuModelo: os.cpus()[0]?.model?.trim() || "desconhecido",
      cpuNucleos: os.cpus().length,
      ramTotalMB: Math.round(totalMem / 1048576),
      ramLivreMB: Math.round(freeMem / 1048576),
      ramUsoPct: Number((((totalMem - freeMem) / totalMem) * 100).toFixed(1)),
      uptimeHoras: Number((os.uptime() / 3600).toFixed(1)),
    },
    pausaGlobal: pausas?.global ?? { ativa: false, motivo: null },
    servicos: [
      { id: "painel", nome: "Painel Web (3001)", online: true, ms: 1, critico: true },
      { id: "motor", nome: "Motor Vez / Webhook (3333)", online: motor.online, ms: motor.ms, critico: true },
      { id: "evolution", nome: "Evolution API (8085)", online: evolution.online, ms: evolution.ms, critico: true },
      { id: "postgres", nome: "PostgreSQL Evolution (5433)", online: postgres.online, ms: postgres.ms, critico: true },
      { id: "redis", nome: "Redis Evolution (6380)", online: redis.online, ms: redis.ms, critico: false },
      { id: "ollama", nome: "Ollama Local CPU (11434)", online: ollama.online, ms: ollama.ms, critico: false },
      { id: "voz", nome: "Vez Voice Studio (8090)", online: voz.online, ms: voz.ms, critico: false },
      { id: "allana", nome: "Allana Bot (passivo)", online: null, ms: null, critico: false, nota: "Externo" },
      { id: "bot_master", nome: "WhatsApp Bot Master (passivo)", online: null, ms: null, critico: false, nota: "Externo" },
    ],
    incidentes: Array.isArray(incidentes) ? incidentes.slice(0, 15) : [],
    ultimaExecucao: estado?.ultimaExecucao ?? null,
    ultimoRelatorioRecuperacao: estado?.ultimoRelatorioRecuperacao ?? null,
  });
}
