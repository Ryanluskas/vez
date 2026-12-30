import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/supabase/servidor";

export const runtime = "nodejs";

type Notificacao = {
  id: string;
  tipo: string;
  prioridade: string;
  titulo: string;
  mensagem: string;
  link: string;
  resolvida: boolean;
  adiadaAte: string | null;
  criadaEm: string;
};

function arquivo() {
  const dir = process.env.VEZ_STATE_DIR
    ? path.resolve(/* turbopackIgnore: true */ process.env.VEZ_STATE_DIR)
    : path.join(
        /* turbopackIgnore: true */
        process.cwd().endsWith("painel") ? path.resolve(/* turbopackIgnore: true */ process.cwd(), "..") : process.cwd(),
        "motor",
        "sessao"
      );
  return path.join(/* turbopackIgnore: true */ dir, "notificacoes.json");
}

function sanitizar(texto: string) {
  return String(texto ?? "")
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[CPF ocultado]")
    .replace(/\b(?:ag[eê]ncia|ag\.?|conta|c\/c|pix)\s*[:#-]?\s*[0-9xX.\-/]{3,}/gi, "[dado bancário ocultado]")
    .replace(/[\wÀ-ÿ\-.\s]+\.(?:pdf|jpe?g|png|webp)\b/gi, "[documento ocultado]");
}

function ler(): Notificacao[] {
  try {
    const p = arquivo();
    if (!fs.existsSync(p)) return [];
    const data = JSON.parse(fs.readFileSync(p, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function salvar(lista: Notificacao[]) {
  const p = arquivo();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = `${p}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(lista, null, 2), "utf8");
  fs.renameSync(tmp, p);
}

export async function GET() {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  const lista = ler();
  const abertas = lista.filter((n) => !n.resolvida);
  return NextResponse.json({
    totalAbertas: abertas.length,
    urgentes: abertas.filter((n) => n.prioridade === "P0" || n.prioridade === "P1").length,
    notificacoes: lista.slice(0, 60),
  });
}

export async function POST(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const lista = ler();
  if (body?.acao === "resolver" && body?.id) {
    const alvo = lista.find((n) => n.id === body.id);
    if (alvo) alvo.resolvida = true;
    salvar(lista);
    return NextResponse.json({ ok: true });
  }
  if (body?.acao === "adiar" && body?.id) {
    const alvo = lista.find((n) => n.id === body.id);
    if (alvo) alvo.adiadaAte = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    salvar(lista);
    return NextResponse.json({ ok: true });
  }
  if (body?.acao === "criar") {
    const nova: Notificacao = {
      id: `not_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tipo: String(body.tipo || "resumo_dia"),
      prioridade: ["P0", "P1", "P2", "P3"].includes(body.prioridade) ? body.prioridade : "P2",
      titulo: sanitizar(body.titulo || "Aviso").slice(0, 120),
      mensagem: sanitizar(body.mensagem || "").slice(0, 280),
      link: String(body.link || "/oportunidades"),
      resolvida: false,
      adiadaAte: null,
      criadaEm: new Date().toISOString(),
    };
    salvar([nova, ...lista].slice(0, 300));
    return NextResponse.json({ ok: true, notificacao: nova });
  }
  return NextResponse.json({ erro: "Ação inválida." }, { status: 400 });
}
