import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/supabase/servidor";

export const runtime = "nodejs";

function caminhoAtalhoStartup(): string | null {
  const appData = process.env.APPDATA;
  if (!appData || process.platform !== "win32") return null;
  return path.join(/* turbopackIgnore: true */ appData, "Microsoft", "Windows", "Start Menu", "Programs", "Startup", "Vez-Iniciar.cmd");
}

function caminhoIniciarBat(): string {
  const base = process.cwd().endsWith("painel") ? path.resolve(process.cwd(), "..") : process.cwd();
  return path.join(/* turbopackIgnore: true */ base, "INICIAR-VEZ.bat");
}

export async function GET() {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });

  const atalho = caminhoAtalhoStartup();
  if (!atalho) {
    return NextResponse.json({
      suportado: false,
      ativo: false,
      motivo: "Autostart via pasta Startup disponível apenas no Windows.",
    });
  }
  return NextResponse.json({
    suportado: true,
    ativo: fs.existsSync(atalho),
    caminho: atalho,
  });
}

export async function POST(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });

  const atalho = caminhoAtalhoStartup();
  if (!atalho) {
    return NextResponse.json({ erro: "Não suportado neste sistema operacional." }, { status: 501 });
  }
  const body = await req.json().catch(() => null);
  const ativar = Boolean(body?.ativar);

  try {
    if (ativar) {
      const dir = path.dirname(atalho);
      fs.mkdirSync(dir, { recursive: true });
      const bat = caminhoIniciarBat();
      fs.writeFileSync(atalho, `@echo off\r\nstart "" /min "${bat}"\r\n`, "utf8");
    } else if (fs.existsSync(atalho)) {
      fs.unlinkSync(atalho);
    }
    return NextResponse.json({ ok: true, suportado: true, ativo: fs.existsSync(atalho) });
  } catch (e) {
    return NextResponse.json({ erro: `Falha ao atualizar autostart: ${(e as Error).message}` }, { status: 500 });
  }
}
