import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/supabase/servidor";

export const runtime = "nodejs";

function arquivoPausas() {
  const dir = process.env.VEZ_STATE_DIR
    ? path.resolve(/* turbopackIgnore: true */ process.env.VEZ_STATE_DIR)
    : path.join(
        /* turbopackIgnore: true */
        process.cwd().endsWith("painel") ? path.resolve(/* turbopackIgnore: true */ process.cwd(), "..") : process.cwd(),
        "motor",
        "sessao"
      );
  return path.join(/* turbopackIgnore: true */ dir, "pausas_operacionais.json");
}

function padrao() {
  return {
    versao: 1,
    global: { ativa: false, motivo: null, ativadaPor: null, ativadaEm: null, atualizadaEm: null },
    escopos: { instancia: {}, conversa: {}, campanha: {}, cliente: {}, modulo: {} },
    historico: [] as Array<Record<string, unknown>>,
  };
}

function ler() {
  try {
    const p = arquivoPausas();
    if (!fs.existsSync(p)) return padrao();
    const d = JSON.parse(fs.readFileSync(p, "utf8"));
    return {
      ...padrao(),
      ...d,
      global: { ...padrao().global, ...(d.global || {}) },
      escopos: { ...padrao().escopos, ...(d.escopos || {}) },
      historico: Array.isArray(d.historico) ? d.historico : [],
    };
  } catch {
    return padrao();
  }
}

function gravar(dados: ReturnType<typeof padrao>) {
  const p = arquivoPausas();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = `${p}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(dados, null, 2), "utf8");
  fs.renameSync(tmp, p);
}

export async function GET() {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  return NextResponse.json(ler());
}

export async function POST(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const acao = String(body?.acao ?? "").toLowerCase();
  const escopo = String(body?.escopo ?? "global");
  const alvo = body?.alvo ? String(body.alvo) : null;
  const motivo = String(body?.motivo ?? "Pausa manual pelo consultor").slice(0, 300);

  if (!["global", "instancia", "conversa", "campanha", "cliente", "modulo"].includes(escopo)) {
    return NextResponse.json({ erro: "Escopo inválido." }, { status: 400 });
  }
  if (!["pausar", "retomar"].includes(acao)) {
    return NextResponse.json({ erro: "Ação inválida. Use pausar ou retomar." }, { status: 400 });
  }

  const estado = ler();
  const agora = new Date().toISOString();
  if (acao === "pausar") {
    const entrada = { ativa: true, motivo, ativadaPor: usuario.email || "Ryan", ativadaEm: agora, atualizadaEm: agora };
    if (escopo === "global") estado.global = entrada;
    else if (alvo) {
      estado.escopos[escopo as keyof typeof estado.escopos][alvo] = entrada;
    } else return NextResponse.json({ erro: "Informe o alvo da pausa granular." }, { status: 400 });
  } else {
    if (escopo === "global") {
      estado.global = { ativa: false, motivo: null, ativadaPor: null, ativadaEm: null, atualizadaEm: agora };
    } else if (alvo && estado.escopos[escopo as keyof typeof estado.escopos]) {
      delete estado.escopos[escopo as keyof typeof estado.escopos][alvo];
    }
  }

  estado.historico.unshift({ acao, escopo, alvo, motivo, por: usuario.email || "Ryan", em: agora });
  estado.historico = estado.historico.slice(0, 200);
  gravar(estado);
  return NextResponse.json({ ok: true, estado });
}
