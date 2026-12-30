import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/supabase/servidor";
import { CONFIG_METAS_PADRAO, calcularPainelMetas } from "@/lib/gestao/metas.mjs";

export const runtime = "nodejs";

function arquivo() {
  const dir = process.env.VEZ_STATE_DIR
    ? path.resolve(/* turbopackIgnore: true */ process.env.VEZ_STATE_DIR)
    : path.join(
        /* turbopackIgnore: true */
        process.cwd().endsWith("painel") ? path.resolve(/* turbopackIgnore: true */ process.cwd(), "..") : process.cwd(),
        "motor",
        "sessao"
      );
  return path.join(/* turbopackIgnore: true */ dir, "metas_comerciais.json");
}

function lerConfig() {
  try {
    const p = arquivo();
    if (!fs.existsSync(p)) return CONFIG_METAS_PADRAO;
    return { ...CONFIG_METAS_PADRAO, ...JSON.parse(fs.readFileSync(p, "utf8")) };
  } catch {
    return CONFIG_METAS_PADRAO;
  }
}

export async function GET() {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  const config = lerConfig();
  return NextResponse.json({
    config,
    calculo: calcularPainelMetas({ config }),
  });
}

export async function POST(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ erro: "Corpo inválido." }, { status: 400 });

  const atual = lerConfig();
  const proximo = {
    metaPsMensal: Math.max(1, Number(body.metaPsMensal ?? atual.metaPsMensal)),
    comissaoReferenciaPct: Math.max(0, Math.min(100, Number(body.comissaoReferenciaPct ?? atual.comissaoReferenciaPct))),
    divisaoClientePct: 60,
    divisaoPsPct: 40,
  };
  const p = arquivo();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = `${p}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(proximo, null, 2), "utf8");
  fs.renameSync(tmp, p);

  return NextResponse.json({
    ok: true,
    config: proximo,
    calculo: calcularPainelMetas({ config: proximo }),
  });
}
