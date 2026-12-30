"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, ArrowUpRight, Brain, FlaskConical, Target } from "lucide-react";

type DadosOverview = {
  indicadoresReais: {
    metaVendasJaneiro2027: number;
    conversasIniciadas?: number;
    clientesResponderam: number;
    conversasQualificadas: number;
    simulacoesAutorizadas: number;
    simulacoesRecebidas: number;
    propostasApresentadas: number;
    objecoesIdentificadas?: number;
    followUpsPendentes?: number;
    documentacoesPendentes: number;
    prontosParaCoreSys?: number;
    vendasConfirmadas: number;
    errosAtribuidosVez?: number;
    sugestoesAprendizadoPendentes?: number;
    motivosPerda?: Record<string, number>;
    qualidadeAtendimento?: Record<string, number>;
    conversaoPorEtapa?: {
      iniciadaParaRespostaPct: number;
      respostaParaSimulacaoPct: number;
      simulacaoParaPropostaPct: number;
      propostaParaVendaPct: number;
    };
    psRealizadaCentavos: number;
  };
  resumoInteligencia: {
    experienciasCount: number;
    pendenciasCount: number;
    versoesCount: number;
  };
  relatorioMatinal: {
    statusSessao?: string;
    quantidadeNegociacoesSimuladas?: number;
    comparacaoVersaoAnterior?: {
      baselineFixo?: { pontuacaoMedia: number; repeticoes: number };
      adaptativo?: { pontuacaoMedia: number; repeticoes: number };
    };
    usoApis?: { chamadasIaExecutadas: number; custoRealReais: number };
  } | null;
};

function brl(centavos: number) {
  return `R$ ${(centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function PaginaInteligenciaVisaoGeral() {
  const [dados, setDados] = useState<DadosOverview | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/inteligencia-comercial")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Falha ao carregar indicadores"))))
      .then(setDados)
      .catch((e) => setErro(e.message));
  }, []);

  if (erro) {
    return (
      <div className="rounded-xl border border-erro/40 bg-erro/10 p-4 text-[13px] text-erro flex items-center gap-2">
        <AlertCircle className="h-4 w-4" />
        {erro}
      </div>
    );
  }

  const ind = dados?.indicadoresReais;
  const meta = ind?.metaVendasJaneiro2027 ?? 10;
  const vendas = ind?.vendasConfirmadas ?? 0;
  const pct = Math.min(100, Math.round((vendas / meta) * 100));
  const rm = dados?.relatorioMatinal;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-fio bg-sup p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-jade" />
            <h2 className="text-[14px] font-semibold text-texto">
              Indicadores Reais de Negócio — Meta Janeiro 2027 (10 vendas confirmadas)
            </h2>
          </div>
          <span className="rounded-full border border-jade/40 bg-jade/10 px-2.5 py-0.5 text-[11px] font-mono text-jade">
            SOMENTE DADOS REAIS
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[12px] text-texto2">
            <span>Progresso confirmado</span>
            <strong className="text-texto">{vendas} / {meta} vendas ({pct}%)</strong>
          </div>
          <div className="h-2.5 w-full rounded-full bg-sup2 overflow-hidden">
            <div className="h-full rounded-full bg-jade transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5 pt-1">
          {[
            ["Conversas iniciadas", ind?.conversasIniciadas ?? "—"],
            ["Responderam", ind?.clientesResponderam ?? "—"],
            ["Simul. autorizadas", ind?.simulacoesAutorizadas ?? "—"],
            ["Propostas apres.", ind?.propostasApresentadas ?? "—"],
            ["Objeções identif.", ind?.objecoesIdentificadas ?? "—"],
            ["Follow-ups pend.", ind?.followUpsPendentes ?? "—"],
            ["Docs incompletos", ind?.documentacoesPendentes ?? "—"],
            ["PRONTO_PARA_CORESYS", ind?.prontosParaCoreSys ?? "—"],
            ["Vendas confirmadas", ind?.vendasConfirmadas ?? "—"],
            ["Erros atrib. ao VEZ", ind?.errosAtribuidosVez ?? "—"],
            ["Sugestões pendentes", ind?.sugestoesAprendizadoPendentes ?? "—"],
            ["PS realizada", ind ? brl(ind.psRealizadaCentavos) : "—"],
            ["Resp. → Simulação", ind?.conversaoPorEtapa ? `${ind.conversaoPorEtapa.respostaParaSimulacaoPct}%` : "—"],
            ["Simul. → Proposta", ind?.conversaoPorEtapa ? `${ind.conversaoPorEtapa.simulacaoParaPropostaPct}%` : "—"],
            ["Proposta → Venda", ind?.conversaoPorEtapa ? `${ind.conversaoPorEtapa.propostaParaVendaPct}%` : "—"],
          ].map(([rot, val]) => (
            <div key={String(rot)} className="rounded-xl border border-fio bg-sup2/60 p-3">
              <div className="text-[11px] text-texto3">{rot}</div>
              <div className="text-[16px] font-semibold text-texto num mt-0.5">{val}</div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-3 text-[11px] text-texto2 pt-1">
          <span>
            <strong className="text-texto">Qualidade:</strong>{" "}
            {ind?.qualidadeAtendimento
              ? Object.entries(ind.qualidadeAtendimento).map(([k, v]) => `${k}=${v}`).join(" · ")
              : "—"}
          </span>
          <span>
            <strong className="text-texto">Motivos de perda:</strong>{" "}
            {ind?.motivosPerda && Object.keys(ind.motivosPerda).length > 0
              ? Object.entries(ind.motivosPerda).map(([k, v]) => `${k}=${v}`).join(" · ")
              : "nenhum registrado"}
          </span>
        </div>
      </section>

      <section className="rounded-2xl border border-fio bg-sup p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-morno" />
            <h2 className="text-[14px] font-semibold text-texto">
              Vez Academy &amp; Aprendizado (separado dos resultados reais)
            </h2>
          </div>
          <span className="rounded-full border border-morno/40 bg-morno/10 px-2.5 py-0.5 text-[11px] font-mono text-morno">
            SINTÉTICO / LABORATÓRIO
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Link href="/inteligencia-comercial/experiencias" className="rounded-xl border border-fio bg-sup2/50 p-3 hover:border-jade transition-colors">
            <div className="flex justify-between text-[12px] text-texto2">
              <span>Experiências anonimizadas</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </div>
            <div className="text-[20px] font-semibold text-texto mt-1">{dados?.resumoInteligencia.experienciasCount ?? "—"}</div>
          </Link>
          <Link href="/inteligencia-comercial/aprendizados" className="rounded-xl border border-fio bg-sup2/50 p-3 hover:border-jade transition-colors">
            <div className="flex justify-between text-[12px] text-texto2">
              <span>Aprendizados pendentes</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </div>
            <div className="text-[20px] font-semibold text-morno mt-1">{dados?.resumoInteligencia.pendenciasCount ?? "—"}</div>
          </Link>
          <Link href="/inteligencia-comercial/versoes" className="rounded-xl border border-fio bg-sup2/50 p-3 hover:border-jade transition-colors">
            <div className="flex justify-between text-[12px] text-texto2">
              <span>Versões de estratégia</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </div>
            <div className="text-[20px] font-semibold text-texto mt-1">{dados?.resumoInteligencia.versoesCount ?? "—"}</div>
          </Link>
        </div>

        {rm ? (
          <div className="rounded-xl border border-fio bg-sup2/40 p-3 text-[12px] text-texto2 space-y-1">
            <div className="flex items-center gap-2 text-texto font-medium">
              <Brain className="h-3.5 w-3.5 text-jade" />
              Último Relatório Matinal: {rm.quantidadeNegociacoesSimuladas ?? 0} negociações sintéticas ({rm.statusSessao})
            </div>
            <p>
              Custo real de API: <strong className="text-texto">R$ {(rm.usoApis?.custoRealReais ?? 0).toFixed(2)}</strong> · Chamadas de IA: {rm.usoApis?.chamadasIaExecutadas ?? 0}
              {rm.comparacaoVersaoAnterior?.adaptativo && (
                <> · Repetições no inédito: baseline {rm.comparacaoVersaoAnterior.baselineFixo?.repeticoes ?? 0} → adaptativo {rm.comparacaoVersaoAnterior.adaptativo.repeticoes}</>
              )}
            </p>
            <p className="text-[11px] text-texto3">
              Conversão sintética NÃO é previsão de vendas reais e o sistema de recompensa NÃO treina os pesos do modelo.
            </p>
          </div>
        ) : (
          <p className="text-[12px] text-texto3">Nenhuma sessão de treinamento registrada ainda.</p>
        )}
      </section>
    </div>
  );
}
