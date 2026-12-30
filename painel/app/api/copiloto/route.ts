import { NextResponse } from "next/server";
import { criarClienteServidor, usuarioAtual } from "@/lib/supabase/servidor";
import { responderCopiloto } from "@/lib/gestao/copiloto.mjs";
import { calcularPainelMetas, CONFIG_METAS_PADRAO } from "@/lib/gestao/metas.mjs";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const pergunta = String(body?.pergunta ?? "").trim();
  if (!pergunta) return NextResponse.json({ erro: "Informe sua pergunta." }, { status: 400 });

  // Consulta estritamente somente leitura com o RLS do próprio Ryan
  const supabase = await criarClienteServidor();
  const [{ data: pendencias }, { data: ops }] = await Promise.all([
    supabase.from("pendencias").select("id, status").eq("status", "aberta").limit(100),
    supabase.from("allana_solicitacoes").select("request_id, nome, status, comissao_confirmada_centavos").limit(100),
  ]);

  const prontasCrm = (ops ?? []).filter((o) => o.status === "aguardando_conferencia" || o.status === "pronto_crm");
  const hoje = new Date().toISOString().slice(0, 10);
  const vendasConfirmadas = (ops ?? [])
    .filter((o) => o.status === "finalizado")
    .map(() => ({ psBruta: 0 }));

  const resposta = responderCopiloto(pergunta, {
    aguardandoResposta: (pendencias ?? []).map((p) => ({ nome: `Pendência ${p.id.slice(0, 6)}` })),
    prontasCrm: prontasCrm.map((o) => ({ nome: o.nome })),
    simulacoesHoje: (ops ?? []).length,
    metas: calcularPainelMetas({ config: CONFIG_METAS_PADRAO, vendasConfirmadas }),
    resumoManha: {
      data: hoje,
      clientesAtendidos: 0,
      novasRespostas: pendencias?.length ?? 0,
      simulacoesPositivas: 0,
      propostasProntasCrm: prontasCrm.length,
      clientesAguardandoRetornoHumano: pendencias?.length ?? 0,
    },
    oportunidades: (pendencias ?? []).map(() => ({ prioridade: "P0" })),
  });

  return NextResponse.json({ ok: true, ...resposta });
}
