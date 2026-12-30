import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/supabase/servidor";

export const runtime = "nodejs";

type Versao = { versao: number; contexto: string; respostaRyan: string; salvoEm: string };
type Exemplo = {
  id: string;
  categoria: string;
  acao: string;
  contexto: string;
  sugestaoVez: string;
  respostaRyan: string;
  resultadoPosterior: string;
  statusPromocao: string;
  versao: number;
  historicoVersoes: Versao[];
  atualizadoEm: string;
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
  return path.join(/* turbopackIgnore: true */ dir, "biblioteca_conhecimento.json");
}

function anonimizar(texto: string) {
  return String(texto ?? "")
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[CPF]")
    .replace(/\b(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?9?\d{4}-?\d{4}\b/g, "[TELEFONE]")
    .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, "[EMAIL]")
    .replace(/\b(?:ag[eê]ncia|ag\.?|conta|c\/c|pix)\s*[:#-]?\s*[0-9xX.\-/]{3,}/gi, "[DADO_BANCARIO]");
}

function ler(): Exemplo[] {
  try {
    const p = arquivo();
    if (!fs.existsSync(p)) return [];
    const d = JSON.parse(fs.readFileSync(p, "utf8"));
    return Array.isArray(d) ? d : [];
  } catch {
    return [];
  }
}

function gravar(lista: Exemplo[]) {
  const p = arquivo();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = `${p}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(lista, null, 2), "utf8");
  fs.renameSync(tmp, p);
}

export async function GET() {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  return NextResponse.json({ exemplos: ler() });
}

export async function POST(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ erro: "Corpo inválido." }, { status: 400 });

  const lista = ler();
  if (body.operacao === "restaurar" && body.id && body.versao) {
    const alvo = lista.find((i) => i.id === body.id);
    const antiga = alvo?.historicoVersoes?.find((v) => v.versao === Number(body.versao));
    if (!alvo || !antiga) return NextResponse.json({ erro: "Versão não encontrada." }, { status: 404 });
    alvo.historicoVersoes.push({
      versao: alvo.versao,
      contexto: alvo.contexto,
      respostaRyan: alvo.respostaRyan,
      salvoEm: alvo.atualizadoEm,
    });
    alvo.versao += 1;
    alvo.contexto = antiga.contexto;
    alvo.respostaRyan = antiga.respostaRyan;
    alvo.statusPromocao = "aguardando_laboratorio";
    alvo.atualizadoEm = new Date().toISOString();
    gravar(lista);
    return NextResponse.json({ ok: true, exemplo: alvo });
  }

  const novo: Exemplo = {
    id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    categoria: String(body.categoria || "explicacao"),
    acao: String(body.acao || "salvar_como_exemplo"),
    contexto: anonimizar(body.contexto || ""),
    sugestaoVez: anonimizar(body.sugestaoVez || ""),
    respostaRyan: anonimizar(body.respostaRyan || ""),
    resultadoPosterior: anonimizar(body.resultadoPosterior || ""),
    statusPromocao: "aguardando_laboratorio",
    versao: 1,
    historicoVersoes: [],
    atualizadoEm: new Date().toISOString(),
  };
  gravar([novo, ...lista]);
  return NextResponse.json({ ok: true, exemplo: novo });
}
