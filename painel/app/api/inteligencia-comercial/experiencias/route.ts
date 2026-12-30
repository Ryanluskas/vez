import { NextResponse } from "next/server";
import { usuarioAtual } from "@/lib/supabase/servidor";
import {
  anonimizarEstrito,
  contemSensivelBruto,
  gravarJsonLocal,
  lerJsonLocal,
  novoId,
} from "@/lib/sales-intelligence-local";

export const runtime = "nodejs";

const CLASSIFICACOES = [
  "venda_concluida",
  "venda_perdida",
  "negociacao_interrompida",
  "objecao_resolvida",
  "atendimento_exemplar",
  "atendimento_inadequado",
  "intervencao_humana",
];

type Exp = {
  id: string;
  classificacao: string;
  origemImportacao: string;
  etapa: string;
  objecao: string | null;
  contextoAnonimizado: string;
  problemaEncontrado: string;
  estrategiaUtilizada: string;
  resultadoObservado: string;
  aprendizados: string[];
  limitacoes: string[];
  criadoEm: string;
};

export async function GET(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").toLowerCase().trim();
  const itens = lerJsonLocal<Exp[]>("experiencias.json", []);
  const filtrados = q
    ? itens.filter((i) =>
        `${i.contextoAnonimizado} ${i.problemaEncontrado} ${i.resultadoObservado} ${i.objecao || ""} ${(i.aprendizados || []).join(" ")}`
          .toLowerCase()
          .includes(q)
      )
    : itens;
  return NextResponse.json({ itens: filtrados });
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

  const contexto = String(body.contexto || "");
  const problema = String(body.problemaEncontrado || "");
  const resultado = String(body.resultadoObservado || "");
  if ([contexto, problema, resultado].some(contemSensivelBruto)) {
    return NextResponse.json(
      { erro: "Remova CPF, telefone ou e-mail antes de importar a experiência." },
      { status: 400 }
    );
  }

  const novo: Exp = {
    id: novoId("exp"),
    classificacao,
    origemImportacao: "manual_anonimizada",
    etapa: String(body.etapa || "tratamento_objecao").slice(0, 60),
    objecao: body.objecao ? String(body.objecao).slice(0, 60) : null,
    contextoAnonimizado: anonimizarEstrito(contexto),
    problemaEncontrado: anonimizarEstrito(problema),
    estrategiaUtilizada: String(body.estrategiaUtilizada || "responder_duvida_direta").slice(0, 80),
    resultadoObservado: anonimizarEstrito(resultado),
    aprendizados: String(body.aprendizados || "")
      .split("\n")
      .map((l) => anonimizarEstrito(l))
      .filter(Boolean)
      .slice(0, 8),
    limitacoes: String(body.limitacoes || "")
      .split("\n")
      .map((l) => anonimizarEstrito(l))
      .filter(Boolean)
      .slice(0, 8),
    criadoEm: new Date().toISOString(),
  };

  const atuais = lerJsonLocal<Exp[]>("experiencias.json", []);
  gravarJsonLocal("experiencias.json", [novo, ...atuais].slice(0, 500));
  return NextResponse.json({ ok: true, item: novo });
}
