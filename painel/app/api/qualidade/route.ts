import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/supabase/servidor";

export const runtime = "nodejs";

function arquivoRegressoes() {
  const dir = process.env.VEZ_STATE_DIR
    ? path.resolve(/* turbopackIgnore: true */ process.env.VEZ_STATE_DIR)
    : path.join(
        /* turbopackIgnore: true */
        process.cwd().endsWith("painel") ? path.resolve(/* turbopackIgnore: true */ process.cwd(), "..") : process.cwd(),
        "motor",
        "sessao"
      );
  return path.join(/* turbopackIgnore: true */ dir, "regressoes_qualidade.json");
}

function ler(): Array<Record<string, unknown>> {
  try {
    const p = arquivoRegressoes();
    if (!fs.existsSync(p)) return [];
    const d = JSON.parse(fs.readFileSync(p, "utf8"));
    return Array.isArray(d) ? d : [];
  } catch {
    return [];
  }
}

export async function GET() {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  return NextResponse.json({ regressoes: ler() });
}

export async function POST(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ erro: "Corpo inválido." }, { status: 400 });

  const atual = ler();
  const novo = {
    id: `reg_${Date.now()}`,
    categoria: String(body.categoria || "geral"),
    entradaCliente: String(body.entradaCliente || "").slice(0, 300),
    evitarPadrao: String(body.evitarPadrao || "").slice(0, 300),
    status: "aguardando_laboratorio",
    criadoPor: usuario.email || "Ryan",
    criadoEm: new Date().toISOString(),
  };
  const p = arquivoRegressoes();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify([novo, ...atual].slice(0, 200), null, 2), "utf8");
  return NextResponse.json({ ok: true, regressao: novo });
}
