import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/supabase/servidor";
import { anonimizarEstrito, gravarJsonLocal, lerJsonLocal, novoId } from "@/lib/sales-intelligence-local";

export const runtime = "nodejs";

const RESULTADOS_VALIDOS = new Set([
  "venda_concluida",
  "em_andamento",
  "cliente_desistiu",
  "cliente_nao_respondeu",
  "banco_recusou",
  "politica_credito",
  "documentacao_insuficiente",
  "fechou_concorrente",
  "problema_operacional",
  "condicoes_inadequadas",
  "erro_atendimento_vez",
  "motivo_desconhecido",
  "outro_personalizado",
]);

const QUALIDADES_VALIDAS = new Set([
  "excelente",
  "adequado",
  "melhoravel",
  "incorreto",
  "sem_avaliacao",
]);

const RESPONSABILIDADES_VALIDAS = new Set([
  "vez",
  "cliente",
  "banco_politica",
  "concorrencia",
  "operacional",
  "indefinida",
]);

export async function GET() {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });

  const resultados = lerJsonLocal<Array<Record<string, unknown>>>("resultados_comerciais.json", []);
  return NextResponse.json({ resultados });
}

export async function POST(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const resultado = String(body?.resultado || "");
  const qualidade = String(body?.qualidade || "sem_avaliacao");
  const responsabilidade = String(body?.responsabilidade || "indefinida");
  const idConversa = String(body?.idConversa || "manual").slice(0, 64);
  const motivoPersonalizado = anonimizarEstrito(body?.motivoPersonalizado || "");
  const observacaoLivre = anonimizarEstrito(body?.observacaoLivre || "");
  const respostaAlternativaRyan = anonimizarEstrito(body?.respostaAlternativaRyan || "");

  if (!RESULTADOS_VALIDOS.has(resultado)) {
    return NextResponse.json({ erro: "Resultado comercial inválido." }, { status: 400 });
  }
  if (!QUALIDADES_VALIDAS.has(qualidade)) {
    return NextResponse.json({ erro: "Qualidade inválida." }, { status: 400 });
  }
  if (!RESPONSABILIDADES_VALIDAS.has(responsabilidade)) {
    return NextResponse.json({ erro: "Responsabilidade inválida." }, { status: 400 });
  }

  // Regra das 3 dimensões: venda perdida NUNCA gera aprendizado negativo automaticamente!
  const gerarAprendizado =
    qualidade === "melhoravel" ||
    qualidade === "incorreto" ||
    (responsabilidade === "vez" && resultado === "erro_atendimento_vez") ||
    qualidade === "excelente";

  const registro = {
    id: novoId("res"),
    idConversa,
    resultado,
    qualidade,
    responsabilidade,
    motivoPersonalizado,
    observacaoLivre,
    respostaAlternativaRyan,
    avaliadoPor: "Ryan",
    aprendizadoGerado: gerarAprendizado,
    regrasProducaoAlteradasAutomaticamente: false,
    criadoEm: new Date().toISOString(),
  };

  const lista = lerJsonLocal<Array<Record<string, unknown>>>("resultados_comerciais.json", []);
  lista.unshift(registro);
  gravarJsonLocal("resultados_comerciais.json", lista.slice(0, 1000));

  let sugestao = null;
  if (gerarAprendizado) {
    sugestao = {
      id: novoId("apr"),
      origemResultadoId: registro.id,
      classificacaoOrigem: qualidade,
      tipo: qualidade === "excelente" ? "exemplo_positivo" : "aprendizado_correcao",
      problemaIdentificado:
        qualidade === "excelente"
          ? "Atendimento classificado como excelente pelo Ryan."
          : `Revisão supervisionada (${qualidade} / resp: ${responsabilidade}).`,
      melhoriaProposta: respostaAlternativaRyan
        ? `Sugestão do Ryan: "${respostaAlternativaRyan.slice(0, 220)}"`
        : observacaoLivre || "Revisar no laboratório antes de qualquer alteração.",
      status: "pendente",
      regrasProducaoAlteradasAutomaticamente: false,
      criadoEm: new Date().toISOString(),
    };
    const pendencias = lerJsonLocal<Array<Record<string, unknown>>>("aprendizados_pendentes.json", []);
    pendencias.unshift(sugestao);
    gravarJsonLocal("aprendizados_pendentes.json", pendencias.slice(0, 500));
  }

  return NextResponse.json({ registro, sugestao }, { status: 201 });
}
