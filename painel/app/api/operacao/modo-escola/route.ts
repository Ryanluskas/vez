import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/supabase/servidor";

export const runtime = "nodejs";

const PADRAO = {
  ativo: true,
  fuso: "America/Sao_Paulo",
  diasSemana: {
    0: { ativo: false, inicio: "07:00", fim: "12:15" },
    1: { ativo: true, inicio: "07:00", fim: "12:15" },
    2: { ativo: true, inicio: "07:00", fim: "12:15" },
    3: { ativo: true, inicio: "07:00", fim: "12:15" },
    4: { ativo: true, inicio: "07:00", fim: "12:15" },
    5: { ativo: true, inicio: "07:00", fim: "12:15" },
    6: { ativo: false, inicio: "07:00", fim: "12:15" },
  },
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
  return path.join(/* turbopackIgnore: true */ dir, "modo_escola.json");
}

function ler() {
  try {
    const p = arquivo();
    if (!fs.existsSync(p)) return PADRAO;
    return { ...PADRAO, ...JSON.parse(fs.readFileSync(p, "utf8")) };
  } catch {
    return PADRAO;
  }
}

function avaliarAtivo(cfg: typeof PADRAO) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: cfg.fuso || "America/Sao_Paulo",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const m = Object.fromEntries(fmt.formatToParts(new Date()).map((p) => [p.type, p.value]));
  const mapDia: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const dia = mapDia[m.weekday] ?? 0;
  const min = (m.hour === "24" ? 0 : Number(m.hour)) * 60 + Number(m.minute);
  const j = (cfg.diasSemana as Record<number, { ativo: boolean; inicio: string; fim: string }>)[dia];
  const paraMin = (hhmm: string) => {
    const [h, mm] = String(hhmm || "0:0").split(":").map(Number);
    return (h || 0) * 60 + (mm || 0);
  };
  return {
    ativoAgora: Boolean(cfg.ativo && j?.ativo && min >= paraMin(j.inicio) && min < paraMin(j.fim)),
    horaLocal: `${m.hour === "24" ? "00" : m.hour}:${m.minute}`,
    janelaHoje: j ?? null,
  };
}

export async function GET() {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  const config = ler();
  return NextResponse.json({ config, estado: avaliarAtivo(config) });
}

export async function POST(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ erro: "Corpo inválido." }, { status: 400 });

  const atual = ler();
  const proximo = {
    ...atual,
    ativo: body.ativo !== undefined ? Boolean(body.ativo) : atual.ativo,
    fuso: body.fuso ? String(body.fuso) : atual.fuso,
    diasSemana: body.diasSemana && typeof body.diasSemana === "object" ? body.diasSemana : atual.diasSemana,
    atualizadoEm: new Date().toISOString(),
  };

  const p = arquivo();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = `${p}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(proximo, null, 2), "utf8");
  fs.renameSync(tmp, p);
  return NextResponse.json({ ok: true, config: proximo, estado: avaliarAtivo(proximo) });
}
