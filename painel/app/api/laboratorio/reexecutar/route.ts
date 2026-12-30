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
  const idCenario = String(body?.idCenario ?? "").trim();
  const modo = body?.modo === "llm" ? "llm" : "deterministic";

  if (!/^(?:CEN|COM)-\d{3}$/.test(idCenario)) {
    return NextResponse.json({ erro: "ID de cenário inválido (use CEN-xxx ou COM-xxx)." }, { status: 400 });
  }

  const motorDir = dirMotor();
  const script = path.join(/* turbopackIgnore: true */ motorDir, "src", "lab", "executar_sandbox_json.js");

  const payload = JSON.stringify({ acao: "reexecutar", idCenario, modo });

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
      { erro: "Falha ao reexecutar cenário.", detalhe: (saida.stderr || saida.stdout).slice(0, 400) },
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
