"use client";

import { useEffect, useState } from "react";
import { Target, Save } from "lucide-react";
import { calcularPainelMetas, CONFIG_METAS_PADRAO } from "@/lib/gestao/metas.mjs";

function brl(n: number) {
  return `R$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function PaginaMetas() {
  const [metaPsMensal, setMetaPsMensal] = useState(CONFIG_METAS_PADRAO.metaPsMensal);
  const [comissaoPct, setComissaoPct] = useState(CONFIG_METAS_PADRAO.comissaoReferenciaPct);
  const [salvo, setSalvo] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/gestao/metas")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.config) {
          setMetaPsMensal(d.config.metaPsMensal);
          setComissaoPct(d.config.comissaoReferenciaPct);
        }
      })
      .catch(() => {});
  }, []);

  const painel = calcularPainelMetas({
    config: { metaPsMensal, comissaoReferenciaPct: comissaoPct, divisaoClientePct: 60, divisaoPsPct: 40 },
    vendasConfirmadas: [],
    propostasPotenciais: [],
    simulacoesRealizadas: 0,
  });

  async function salvar() {
    setSalvo(null);
    const res = await fetch("/api/gestao/metas", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ metaPsMensal, comissaoReferenciaPct: comissaoPct }),
    });
    setSalvo(res.ok ? "Configuração salva com sucesso." : "Não consegui salvar agora.");
  }

  return (
    <div className="vez-page space-y-5 p-4 sm:p-6">
      <div>
        <span className="text-[11px] font-mono uppercase tracking-wider text-jade">Planejamento Pessoal</span>
        <h1 className="font-display text-[22px] font-semibold text-texto">Simulador de Metas Comerciais</h1>
        <p className="text-[13px] text-texto2">
          Comissão separada da regra da operação (60% cliente / 40% PS). Documentos recebidos nunca contam como venda confirmada.
        </p>
      </div>

      <section className="rounded-2xl border border-fio bg-sup p-5 flex flex-wrap items-end gap-4">
        <label className="min-w-[200px]">
          <span className="block text-[11px] text-texto3 mb-1">Meta mensal de PS bruta (R$)</span>
          <input
            type="number"
            value={metaPsMensal}
            onChange={(e) => setMetaPsMensal(Number(e.target.value) || 0)}
            className="h-10 w-full rounded-xl border border-fio bg-sup2 px-3 text-[13px] text-texto num"
          />
        </label>
        <label className="min-w-[160px]">
          <span className="block text-[11px] text-texto3 mb-1">Comissão de referência (%)</span>
          <input
            type="number"
            value={comissaoPct}
            onChange={(e) => setComissaoPct(Number(e.target.value) || 0)}
            className="h-10 w-full rounded-xl border border-fio bg-sup2 px-3 text-[13px] text-texto num"
          />
        </label>
        <button
          type="button"
          onClick={salvar}
          className="h-10 rounded-xl bg-jade px-4 text-[13px] font-medium text-jade-texto hover:bg-jade-forte flex items-center gap-2 cursor-pointer"
        >
          <Save className="h-4 w-4" />
          Salvar metas
        </button>
        {salvo && <span className="text-[12px] text-jade">{salvo}</span>}
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Resultado confirmado", brl(painel.confirmado.psConfirmada), `${painel.confirmado.percentualAtingido}% da meta`],
          ["Valor restante", brl(painel.estimado.valorRestante), `${painel.estimado.diasUteisRestantes} dias úteis restantes`],
          ["Meta diária atualizada", brl(painel.estimado.metaDiariaAtualizada), "estimativa"],
          ["Comissão confirmada", brl(painel.confirmado.comissaoConfirmada), `potencial: ${brl(painel.estimado.comissaoPotencial)}`],
          ["PS média por venda", brl(painel.estimado.psMediaPorVenda), painel.estimado.psMediaEhEstimativa ? "estimativa base" : "real"],
          ["Vendas estimadas necessárias", String(painel.estimado.vendasEstimadasNecessarias), "para fechar a meta"],
          ["Simulações estimadas", String(painel.estimado.simulacoesEstimadasNecessarias), "projeção de funil"],
          ["Divisão da operação", "60% / 40%", "cliente / PS"],
        ].map(([rot, val, sub]) => (
          <div key={rot} className="rounded-xl border border-fio bg-sup p-4">
            <span className="text-[11px] text-texto3">{rot}</span>
            <p className="mt-1 num text-[19px] font-semibold text-texto">{val}</p>
            <span className="text-[11px] text-jade">{sub}</span>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-fio bg-sup p-5 space-y-3">
        <div className="flex items-center gap-2 text-[14px] font-semibold text-texto">
          <Target className="h-4 w-4 text-jade" />
          Projeções do Mês
        </div>
        <div className="grid gap-3 sm:grid-cols-3 text-[13px]">
          <div className="rounded-xl bg-sup2 p-3">
            <span className="text-[11px] text-texto3">Conservadora</span>
            <p className="num text-[17px] font-semibold text-texto">{brl(painel.projecoes.conservadora)}</p>
          </div>
          <div className="rounded-xl bg-sup2 p-3">
            <span className="text-[11px] text-texto3">Ritmo atual</span>
            <p className="num text-[17px] font-semibold text-jade">{brl(painel.projecoes.ritmoAtual)}</p>
          </div>
          <div className="rounded-xl bg-sup2 p-3">
            <span className="text-[11px] text-texto3">Otimista</span>
            <p className="num text-[17px] font-semibold text-texto">{brl(painel.projecoes.otimista)}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
