import { NextResponse } from "next/server";
import { criarClienteServidor, usuarioAtual } from "@/lib/supabase/servidor";
import { ESTRATEGIAS_CATALOGO, lerJsonLocal } from "@/lib/sales-intelligence-local";

export const runtime = "nodejs";

export async function GET() {
  const usuario = await usuarioAtual();
  if (!usuario) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });

  const supabase = await criarClienteServidor();
  const [
    { count: iniciadas },
    { count: respondidas },
    { count: qualificadas },
    { data: operacao },
    { count: vendasConfirmadas },
    { count: followupsPendentes },
  ] = await Promise.all([
    supabase.from("bot_master_abordagens").select("id", { count: "exact", head: true }),
    supabase.from("bot_master_abordagens").select("id", { count: "exact", head: true }).in("status", ["cliente_respondeu", "atendimento_iniciado"]),
    supabase.from("conversas").select("id", { count: "exact", head: true }).in("qualificacao", ["quente", "morna"]),
    supabase.rpc("allana_indicadores"),
    supabase.from("allana_solicitacoes").select("request_id", { count: "exact", head: true }).eq("status", "finalizado"),
    supabase.from("solicitacoes_followup").select("id", { count: "exact", head: true }).in("status", ["pendente", "aprovada"]),
  ]);

  const experiencias = lerJsonLocal<Array<Record<string, unknown>>>("experiencias.json", []);
  const pendencias = lerJsonLocal<Array<Record<string, unknown>>>("aprendizados_pendentes.json", []);
  const resultados = lerJsonLocal<Array<Record<string, unknown>>>("resultados_comerciais.json", []);
  const versoes = lerJsonLocal<Array<Record<string, unknown>>>("versoes_estrategia.json", []);
  const relatorioMatinal = lerJsonLocal<Record<string, unknown> | null>("relatorio_matinal.json", null);
  const treinamentoEstado = lerJsonLocal<Record<string, unknown> | null>("treinamento_estado.json", null);

  const motivosPerda: Record<string, number> = {};
  const qualidadeAtendimento: Record<string, number> = {
    excelente: 0,
    adequado: 0,
    melhoravel: 0,
    incorreto: 0,
    sem_avaliacao: 0,
  };
  let errosAtribuidosVez = 0;
  let vendasManuais = 0;
  for (const r of resultados) {
    const res = String(r.resultado || "");
    const q = String(r.qualidade || "sem_avaliacao");
    const resp = String(r.responsabilidade || "indefinida");
    if (q in qualidadeAtendimento) qualidadeAtendimento[q]++;
    if (resp === "vez" || res === "erro_atendimento_vez") errosAtribuidosVez++;
    if (res === "venda_concluida") vendasManuais++;
    if (["cliente_desistiu", "cliente_nao_respondeu", "banco_recusou", "politica_credito", "documentacao_insuficiente", "fechou_concorrente", "problema_operacional", "condicoes_inadequadas", "erro_atendimento_vez", "motivo_desconhecido", "outro_personalizado"].includes(res)) {
      motivosPerda[res] = (motivosPerda[res] || 0) + 1;
    }
  }

  const totalResp = respondidas ?? 0;
  const totalSimAut = operacao?.solicitadas ?? 0;
  const totalProp = operacao?.apresentadas ?? 0;
  const totalVendas = (vendasConfirmadas ?? 0) + vendasManuais;
  const taxa = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);

  return NextResponse.json({
    indicadoresReais: {
      fonte: "dados_reais_supabase",
      misturaLaboratorio: false,
      metaVendasJaneiro2027: 10,
      conversasIniciadas: iniciadas ?? 0,
      clientesResponderam: totalResp,
      conversasQualificadas: qualificadas ?? 0,
      simulacoesAutorizadas: totalSimAut,
      simulacoesRecebidas: operacao?.recebidas ?? 0,
      propostasApresentadas: totalProp,
      objecoesIdentificadas: operacao?.objecoesIdentificadas ?? 0,
      followUpsPendentes: followupsPendentes ?? 0,
      documentacoesPendentes: operacao?.documentosPendentes ?? 0,
      prontosParaCoreSys: operacao?.prontosCoreSys ?? 0,
      vendasConfirmadas: totalVendas,
      motivosPerda,
      errosAtribuidosVez,
      qualidadeAtendimento,
      sugestoesAprendizadoPendentes: pendencias.filter((p) => p.status === "pendente").length,
      conversaoPorEtapa: {
        iniciadaParaRespostaPct: taxa(totalResp, iniciadas ?? 0),
        respostaParaSimulacaoPct: taxa(totalSimAut, totalResp),
        simulacaoParaPropostaPct: taxa(totalProp, totalSimAut),
        propostaParaVendaPct: taxa(totalVendas, totalProp),
      },
      psRealizadaCentavos: operacao?.psConfirmada ?? 0,
    },
    resumoInteligencia: {
      experienciasCount: experiencias.length,
      pendenciasCount: pendencias.filter((p) => p.status === "pendente").length,
      versoesCount: versoes.length,
      estrategias: ESTRATEGIAS_CATALOGO,
    },
    relatorioMatinal,
    treinamentoEstado,
    versoes,
  });
}
