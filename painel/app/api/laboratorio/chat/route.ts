import { NextResponse } from "next/server";
import { spawn } from "node:child_process";
import path from "node:path";
import { usuarioAtual } from "@/lib/supabase/servidor";

export const runtime = "nodejs";

function dirMotor() {
  return path.resolve(
    process.cwd(),
    process.cwd().endsWith("painel") ? "../motor" : "motor"
  );
}

export async function POST(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) {
    return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ erro: "Corpo inválido." }, { status: 400 });
  }

  const motorDir = dirMotor();
  const script = path.join(/* turbopackIgnore: true */ motorDir, "src", "lab", "executar_sandbox_json.js");
  const payload = JSON.stringify({
    acao: "chat",
    nomeCliente: body.nomeCliente,
    convenio: body.convenio,
    presetSimulacao: body.presetSimulacao,
    modoIa: body.modoIa,
    historico: Array.isArray(body.historico) ? body.historico.slice(-25) : [],
    novaAcao: body.novaAcao ?? null,
  });

  const saida = await new Promise<{ code: number; stdout: string; stderr: string }>((resolve) => {
    const filho = spawn(process.execPath, ["--env-file-if-exists=.env", script], {
      cwd: motorDir,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      filho.kill();
      resolve({ code: 124, stdout, stderr: "Tempo limite excedido (60s)." });
    }, 60_000);
    filho.stdout.on("data", (d) => { stdout += d.toString("utf8"); });
    filho.stderr.on("data", (d) => { stderr += d.toString("utf8"); });
    filho.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, stderr });
    });
    filho.stdin.end(payload);
  });

  if (saida.code !== 0) {
    return NextResponse.json(
      { erro: "Falha no sandbox interativo.", detalhe: (saida.stderr || saida.stdout).slice(0, 400) },
      { status: 500 }
    );
  }

  try {
    const json = JSON.parse(saida.stdout.trim().split(/\r?\n/).at(-1) || "{}");
    return NextResponse.json(json);
  } catch {
    return NextResponse.json({ erro: "Resposta inválida do sandbox." }, { status: 500 });
  }
}
