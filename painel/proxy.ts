import { NextResponse, type NextRequest } from "next/server";
import { atualizarSessao } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  if (process.env.NODE_ENV === "development" && process.env.VEZ_LAB_OPERACAO_LOCAL === "1"
    && ["/lab-operacao-local", "/api/lab-operacao-local"].includes(request.nextUrl.pathname)
    && /^(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(request.headers.get("host") ?? "")) {
    return NextResponse.next();
  }
  return atualizarSessao(request);
}

export const config = {
  matcher: [
    // Tudo, menos estaticos e arquivos de imagem.
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
