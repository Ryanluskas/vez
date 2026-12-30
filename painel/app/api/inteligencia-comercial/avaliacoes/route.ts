import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/supabase/servidor";
import { anonimizarEstrito, gravarJsonLocal, lerJsonLocal, novoId } from "@/lib/sales-intelligence-local";

export const runtime = "nodejs";

const CLASSIFICACOES = [
  "excelente",
  "boa",
  "fraca",
  "robotica",
  "incorreta",
  "perdeu_oportunidade",
  "precisou_intervencao",
];

export async function GET() {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  return NextResponse.json({
    avaliacoes: lerJsonLocal<Array<Record<string, unknown>>>("avaliacoes_ryan.json", []),
  });
}

export async function POST(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ erro: "Corpo inválido." }, { status: 400 });
  }
  const classificacao = String(body.classificacao || "");
  if (!CLASSIFICACOES.includes(classificacao)) {
    return NextResponse.json({ erro: "Classificação inválida." }, { status: 400 });
  }

  const av = {
    id: novoId("av"),
    idConversa: String(body.idConversa || "anon").slice(0, 64),
    classificacao,
    exemploPositivo: Boolean(body.exemploPositivo),
    contextoAnonimizado: anonimizarEstrito(String(body.mensagemCliente || "")),
    respostaVezAnonimizada: anonimizarEstrito(String(body.respostaVez || "")),
    respostaRyanAnonimizada: anonimizarEstrito(String(body.respostaRyan || "")),
    observacao: anonimizarEstrito(String(body.observacao || "")),
    avaliadoPor: usuario.email || "Ryan",
    regrasProducaoAlteradasAutomaticamente: false,
    criadoEm: new Date().toISOString(),
  };

  const avaliacoes = lerJsonLocal<Array<Record<string, unknown>>>("avaliacoes_ryan.json", []);
  gravarJsonLocal("avaliacoes_ryan.json", [av, ...avaliacoes].slice(0, 500));

  let sugestao = null;
  if (
    ["fraca", "robotica", "incorreta", "perdeu_oportunidade", "precisou_intervencao"].includes(classificacao) ||
    Boolean(av.exemploPositivo && av.respostaRyanAnonimizada)
  ) {
    sugestao = {
      id: novoId("apr"),
      origemAvaliacaoId: av.id,
      classificacaoOrigem: classificacao,
      problemaIdentificado: `Avaliação '${classificacao}' registrada pelo Ryan.`,
      exemploAnonimizado: `Cliente: "${av.contextoAnonimizado}" | Vez: "${av.respostaVezAnonimizada}" | Ryan: "${av.respostaRyanAnonimizada || "—"}"`,
      melhoriaProposta: av.respostaRyanAnonimizada
        ? `Usar referência humana anonimizada: "${av.respostaRyanAnonimizada.slice(0, 200)}"`
        : `Revisar formulação da resposta "${av.respostaVezAnonimizada.slice(0, 140)}" no laboratório.`,
      beneficioEsperado: "Maior naturalidade e redução de intervenção humana.",
      riscoIdentificado: "Validar na Vez Academy antes de adotar; nenhuma regra de produção é alterada automaticamente.",
      resultadoLaboratorio: { status: "aguardando_validacao_academy" },
      status: "pendente",
      regrasProducaoAlteradasAutomaticamente: false,
      criadoEm: new Date().toISOString(),
      revisadoEm: null,
    };
    const pendencias = lerJsonLocal<Array<Record<string, unknown>>>("aprendizados_pendentes.json", []);
    gravarJsonLocal("aprendizados_pendentes.json", [sugestao, ...pendencias].slice(0, 500));
  }

  return NextResponse.json({ ok: true, avaliacao: av, sugestao });
}
