import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/supabase/servidor";
import { gravarJsonLocal, lerJsonLocal } from "@/lib/sales-intelligence-local";

export const runtime = "nodejs";

const CONFIG_PADRAO = {
  habilitado: false,
  horarioInicio: "23:00",
  horarioFim: "06:00",
  quantidadeClientes: 200,
  concorrencia: 1,
  limiteCpuPct: 60,
  limiteMemoriaMb: 512,
  limiteChamadasIa: 0,
  custoMaximoReais: 0,
  modelosPermitidos: ["deterministico", "gemini-3.5-flash-lite"],
};

export async function GET() {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });

  const estado = lerJsonLocal<Record<string, unknown>>("treinamento_estado.json", {
    status: "ocioso",
    config: CONFIG_PADRAO,
    progresso: { concluidos: 0, total: 200, chamadasIa: 0, custoReais: 0 },
  });
  const relatorio = lerJsonLocal<Record<string, unknown> | null>("relatorio_matinal.json", null);
  return NextResponse.json({ estado, relatorio });
}

export async function POST(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const acao = String(body?.acao || "salvar_config");
  const atual = lerJsonLocal<Record<string, unknown>>("treinamento_estado.json", {
    status: "ocioso",
    config: { ...CONFIG_PADRAO },
    progresso: { concluidos: 0, total: 200, chamadasIa: 0, custoReais: 0 },
    negociacoes: [],
  });

  if (acao === "salvar_config" && body?.config) {
    const c = body.config;
    atual.config = {
      habilitado: Boolean(c.habilitado),
      horarioInicio: String(c.horarioInicio || "23:00"),
      horarioFim: String(c.horarioFim || "06:00"),
      quantidadeClientes: Math.max(1, Math.min(500, Number(c.quantidadeClientes || 200))),
      concorrencia: Math.max(1, Math.min(2, Number(c.concorrencia || 1))),
      limiteCpuPct: Math.max(10, Math.min(90, Number(c.limiteCpuPct || 60))),
      limiteMemoriaMb: Math.max(128, Math.min(2048, Number(c.limiteMemoriaMb || 512))),
      limiteChamadasIa: Math.max(0, Number(c.limiteChamadasIa || 0)),
      custoMaximoReais: Math.max(0, Number(c.custoMaximoReais || 0)),
      modelosPermitidos: Array.isArray(c.modelosPermitidos) ? c.modelosPermitidos : ["deterministico"],
    };
  } else if (acao === "pausar") {
    atual.status = "pausado";
  } else if (acao === "continuar") {
    atual.status = "agendado";
  } else if (acao === "interromper") {
    atual.status = "interrompido";
    atual.finalizadoEm = new Date().toISOString();
  } else {
    return NextResponse.json({ erro: "Ação inválida." }, { status: 400 });
  }

  gravarJsonLocal("treinamento_estado.json", atual);
  return NextResponse.json({ ok: true, estado: atual });
}
