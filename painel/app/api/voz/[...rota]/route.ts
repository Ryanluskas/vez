import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/supabase/servidor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE_VOZ = () =>
  (process.env.VEZ_VOZ_URL || "http://127.0.0.1:8090").replace(/\/+$/, "");

async function proxy(req: Request, rota: string[]) {
  const usuario = await usuarioAtual();
  if (!usuario) {
    return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  }

  const caminho = "/" + rota.map((s) => encodeURIComponent(s)).join("/");
  const urlReq = new URL(req.url);
  const destino = `${BASE_VOZ()}${caminho}${urlReq.search}`;

  const metodo = req.method;
  const contentType = req.headers.get("content-type") || "";

  let body: BodyInit | undefined;
  const headers: Record<string, string> = {};

  if (metodo !== "GET" && metodo !== "HEAD") {
    if (contentType.includes("multipart/form-data")) {
      body = await req.formData();
    } else {
      const txt = await req.text();
      if (txt) {
        body = txt;
        headers["Content-Type"] = contentType || "application/json";
      }
    }
  }

  try {
    const res = await fetch(destino, {
      method: metodo,
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(180_000),
    });

    const respType = res.headers.get("content-type") || "";
    if (respType.startsWith("audio/") || caminho.startsWith("/audio/")) {
      const bytes = await res.arrayBuffer();
      return new NextResponse(bytes, {
        status: res.status,
        headers: {
          "Content-Type": respType || "audio/wav",
          "Cache-Control": "no-store",
        },
      });
    }

    const texto = await res.text();
    return new NextResponse(texto, {
      status: res.status,
      headers: {
        "Content-Type": respType || "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        offline: true,
        erro: "Serviço local Vez Voice Studio offline na porta 8090. Inicie voz/servidor.py.",
      },
      { status: 503 }
    );
  }
}

export async function GET(req: Request, ctx: { params: Promise<{ rota: string[] }> }) {
  const { rota } = await ctx.params;
  return proxy(req, rota);
}

export async function POST(req: Request, ctx: { params: Promise<{ rota: string[] }> }) {
  const { rota } = await ctx.params;
  return proxy(req, rota);
}

export async function DELETE(req: Request, ctx: { params: Promise<{ rota: string[] }> }) {
  const { rota } = await ctx.params;
  return proxy(req, rota);
}
