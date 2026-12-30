import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { usuarioAtual } from "@/lib/supabase/servidor";

export const runtime = "nodejs";

export type AvaliacaoHumana = {
  id: string;
  criadoEm: string;
  cenarioId: string;
  turno: number;
  mensagemCliente: string;
  respostaVez: string;
  nota: "boa" | "ruim" | "reescrita";
  respostaIdeal?: string;
  observacao?: string;
  somenteReferenciaEstilo: true;
  avaliadoPor: string;
};

function caminhoBiblioteca() {
  return path.resolve(
    process.cwd(),
    process.cwd().endsWith("painel")
      ? "../motor/src/lab/resultados/exemplos_revisados.json"
      : "motor/src/lab/resultados/exemplos_revisados.json"
  );
}

async function lerBiblioteca(): Promise<AvaliacaoHumana[]> {
  try {
    const raw = await fs.readFile(/* turbopackIgnore: true */ caminhoBiblioteca(), "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function GET() {
  const usuario = await usuarioAtual();
  if (!usuario) {
    return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  }
  const itens = await lerBiblioteca();
  return NextResponse.json({ itens });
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

  const nota = body.nota;
  if (!["boa", "ruim", "reescrita"].includes(nota)) {
    return NextResponse.json({ erro: "Nota inválida. Use boa, ruim ou reescrita." }, { status: 400 });
  }
  const cenarioId = String(body.cenarioId ?? "").trim().slice(0, 40);
  const turno = Number(body.turno);
  const mensagemCliente = String(body.mensagemCliente ?? "").trim().slice(0, 2000);
  const respostaVez = String(body.respostaVez ?? "").trim().slice(0, 2000);
  const respostaIdeal = body.respostaIdeal ? String(body.respostaIdeal).trim().slice(0, 2000) : undefined;
  const observacao = body.observacao ? String(body.observacao).trim().slice(0, 500) : undefined;

  if (!cenarioId || !Number.isFinite(turno) || turno < 1) {
    return NextResponse.json({ erro: "cenarioId e turno válidos são obrigatórios." }, { status: 400 });
  }
  if (nota === "reescrita" && !respostaIdeal) {
    return NextResponse.json({ erro: "Informe a respostaIdeal ao marcar como reescrita." }, { status: 400 });
  }

  const novo: AvaliacaoHumana = {
    id: crypto.randomUUID(),
    criadoEm: new Date().toISOString(),
    cenarioId,
    turno,
    mensagemCliente,
    respostaVez,
    nota,
    ...(respostaIdeal ? { respostaIdeal } : {}),
    ...(observacao ? { observacao } : {}),
    somenteReferenciaEstilo: true,
    avaliadoPor: usuario.email || usuario.id,
  };

  const itens = await lerBiblioteca();
  itens.unshift(novo);
  const arquivo = caminhoBiblioteca();
  await fs.mkdir(path.dirname(arquivo), { recursive: true });
  await fs.writeFile(/* turbopackIgnore: true */ arquivo, JSON.stringify(itens.slice(0, 500), null, 2), "utf8");

  return NextResponse.json({ ok: true, item: novo, total: itens.length });
}
