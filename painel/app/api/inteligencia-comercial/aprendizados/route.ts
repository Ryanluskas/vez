import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/supabase/servidor";
import { gravarJsonLocal, lerJsonLocal } from "@/lib/sales-intelligence-local";

export const runtime = "nodejs";

export async function GET() {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  return NextResponse.json({
    pendencias: lerJsonLocal<Array<Record<string, unknown>>>("aprendizados_pendentes.json", []),
  });
}

export async function POST(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const id = String(body?.id || "");
  const decisao = String(body?.decisao || "");
  if (!id || !["aprovado", "rejeitado"].includes(decisao)) {
    return NextResponse.json({ erro: "Informe id e decisao ('aprovado' ou 'rejeitado')." }, { status: 400 });
  }

  const pendencias = lerJsonLocal<Array<Record<string, unknown>>>("aprendizados_pendentes.json", []);
  const item = pendencias.find((p) => p.id === id);
  if (!item) return NextResponse.json({ erro: "Aprendizado não encontrado." }, { status: 404 });

  item.status = decisao;
  item.revisadoEm = new Date().toISOString();
  item.revisadoPor = usuario.email || "Ryan";
  gravarJsonLocal("aprendizados_pendentes.json", pendencias);

  if (decisao === "aprovado") {
    const versoes = lerJsonLocal<Array<Record<string, unknown>>>("versoes_estrategia.json", []);
    versoes.unshift({
      versao: `v1.0.${versoes.length}`,
      data: new Date().toISOString(),
      descricao: `Aprendizado aprovado manualmente por ${usuario.email || "Ryan"}: ${String(item.problemaIdentificado || "")}`,
      aprendizadosAprovados: [item.id],
      comparacaoValidacao: item.resultadoLaboratorio || null,
      regrasProducaoAlteradasAutomaticamente: false,
    });
    gravarJsonLocal("versoes_estrategia.json", versoes);
  }

  return NextResponse.json({ ok: true, item });
}
