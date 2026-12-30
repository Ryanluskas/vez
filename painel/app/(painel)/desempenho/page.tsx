"use client";

import { useMemo, useState } from "react";
import { BarChart3, Info } from "lucide-react";
import { agregarDesempenho } from "@/lib/gestao/desempenho.mjs";

const AMOSTRA_DEMO = [
  ...Array.from({ length: 24 }, (_, i) => ({
    cidade: "Araguaína",
    estado: "TO",
    convenio: "Servidor Estadual",
    lista: "Lista 01 — Araguaína",
    campanha: "Dezembro TO",
    numero: "5562900001001",
    abordagem: "Quebra-gelo identidade",
    abordagemConfirmada: true,
    respondeu: i < 11,
    interessado: i < 6,
    simulacaoSolicitada: i < 5,
    simulacaoPositiva: i < 3,
    simulacaoNegativa: i === 3 || i === 4,
    propostaApresentada: i < 3,
    documentacaoRecebida: i < 2,
    encaminhadoCrm: i < 2,
    vendaConfirmada: i < 2,
    psPotencial: i < 3 ? 4000 : 0,
    psConfirmada: i < 2 ? 4000 : 0,
    tempoFechamentoDias: i < 2 ? 4 : undefined,
  })),
  ...Array.from({ length: 8 }, (_, i) => ({
    cidade: "Itumbiara",
    estado: "GO",
    convenio: "Servidor Municipal",
    lista: "Lista 02 — Itumbiara",
    campanha: "Dezembro GO",
    numero: "5562900001002",
    abordagem: "Quebra-gelo identidade",
    abordagemConfirmada: true,
    respondeu: i < 4,
    interessado: i < 2,
    simulacaoSolicitada: i < 1,
    simulacaoPositiva: i < 1,
    vendaConfirmada: i < 1,
    psPotencial: i < 1 ? 3200 : 0,
    psConfirmada: i < 1 ? 3200 : 0,
    tempoFechamentoDias: i < 1 ? 3 : undefined,
  })),
];

function brl(n: number) {
  return `R$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function PaginaDesempenho() {
  const [dimensao, setDimensao] = useState("cidade");
  const grupos = useMemo(() => agregarDesempenho(AMOSTRA_DEMO, dimensao, { comissaoPct: 37 }), [dimensao]);

  return (
    <div className="vez-page space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-jade">Inteligência Comercial</span>
          <h1 className="font-display text-[22px] font-semibold text-texto">Desempenho por Listas e Cidades</h1>
          <p className="text-[13px] text-texto2">Rankings comparativos com proteção contra conclusões baseadas em amostras pequenas.</p>
        </div>
        <span className="rounded-full border border-morno/40 bg-morno/10 px-3 py-1 text-[11px] text-morno">
          Dados fictícios de demonstração
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          ["cidade", "Cidade"],
          ["estado", "Estado"],
          ["convenio", "Convênio"],
          ["lista", "Lista"],
          ["campanha", "Campanha"],
          ["numero", "Número WhatsApp"],
          ["abordagem", "Abordagem"],
        ].map(([chave, rotulo]) => (
          <button
            key={chave}
            type="button"
            onClick={() => setDimensao(chave)}
            className={`h-8 rounded-lg border px-3 text-[12px] cursor-pointer ${
              dimensao === chave ? "border-jade bg-jade/15 text-jade font-medium" : "border-fio bg-sup text-texto2"
            }`}
          >
            {rotulo}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-fio bg-sup">
        <table className="w-full text-left text-[12px]">
          <thead className="bg-sup2 text-texto3">
            <tr>
              <th className="px-3 py-2.5">Grupo</th>
              <th className="px-3 py-2.5 text-right">Confirmadas</th>
              <th className="px-3 py-2.5 text-right">Resp. %</th>
              <th className="px-3 py-2.5 text-right">Sim. (+/−)</th>
              <th className="px-3 py-2.5 text-right">Vendas</th>
              <th className="px-3 py-2.5 text-right">PS Confirmada</th>
              <th className="px-3 py-2.5 text-right">Comissão (37%)</th>
              <th className="px-3 py-2.5 text-right">Tempo médio</th>
              <th className="px-3 py-2.5">Amostra</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-fio">
            {grupos.map((g) => (
              <tr key={g.chave}>
                <td className="px-3 py-2.5 font-medium text-texto flex items-center gap-1.5">
                  <BarChart3 className="h-3.5 w-3.5 text-jade shrink-0" />
                  {g.chave}
                </td>
                <td className="px-3 py-2.5 text-right num text-texto">{g.abordagensConfirmadas}</td>
                <td className="px-3 py-2.5 text-right num text-jade">{g.taxaRespostaPct}%</td>
                <td className="px-3 py-2.5 text-right num text-texto2">{g.simulacoesPositivas} / {g.simulacoesNegativas}</td>
                <td className="px-3 py-2.5 text-right num text-texto">{g.vendasConfirmadas}</td>
                <td className="px-3 py-2.5 text-right num text-texto">{brl(g.psConfirmada)}</td>
                <td className="px-3 py-2.5 text-right num text-jade">{brl(g.comissaoConfirmada)}</td>
                <td className="px-3 py-2.5 text-right num text-texto2">{g.tempoMedioFechamentoDias}d</td>
                <td className="px-3 py-2.5">
                  <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] ${g.amostraSuficiente ? "bg-jade/15 text-jade" : "bg-morno/15 text-morno"}`}>
                    <Info className="h-3 w-3" />
                    {g.amostraSuficiente ? "Adequada" : "Insuficiente"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[12px] text-texto3">
        Regra estatística ativa: grupos com menos de 20 abordagens confirmadas recebem aviso de amostra insuficiente (correlação ≠ causalidade).
      </p>
    </div>
  );
}
