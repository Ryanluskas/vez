"use client";

import { useMemo, useState } from "react";
import { Filter, BarChart3, Layers } from "lucide-react";
import { filtrarListas, calcularMetricasListas } from "@/lib/listas/metricas.mjs";
import type { Lista } from "@/lib/campos-da-lista";

type AbordagemResumo = {
  id_lista?: string | null;
  status: string;
  confirmada?: boolean;
  respondeu?: boolean;
};

type ConversaResumo = {
  id_lista_origem?: string | null;
  estado_operacional?: string | null;
  opt_out?: boolean;
};

type ConexaoResumo = {
  id: string;
  nome?: string | null;
  numero?: string | null;
};

export function DashboardListas({
  listas,
  abordagens = [],
  conversas = [],
  conexoes = [],
  migration30Aplicada = false,
}: {
  listas: Lista[];
  abordagens?: AbordagemResumo[];
  conversas?: ConversaResumo[];
  conexoes?: ConexaoResumo[];
  migration30Aplicada?: boolean;
}) {
  const [cidade, setCidade] = useState("");
  const [convenio, setConvenio] = useState("");
  const [idConexao, setIdConexao] = useState("");
  const [situacao, setSituacao] = useState("");
  const [periodoInicio, setPeriodoInicio] = useState("");
  const [periodoFim, setPeriodoFim] = useState("");
  const [busca, setBusca] = useState("");

  const cidades = useMemo(
    () => [...new Set(listas.map((l) => l.cidade).filter(Boolean) as string[])].sort(),
    [listas]
  );
  const convenios = useMemo(
    () => [...new Set(listas.map((l) => l.convenio).filter(Boolean) as string[])].sort(),
    [listas]
  );

  const filtradas = useMemo(
    () =>
      filtrarListas(listas, {
        cidade,
        convenio,
        id_conexao: idConexao,
        situacao,
        periodo_inicio: periodoInicio,
        periodo_fim: periodoFim,
        busca,
      }),
    [listas, cidade, convenio, idConexao, situacao, periodoInicio, periodoFim, busca]
  );

  const metricas = useMemo(
    () =>
      calcularMetricasListas({
        listas: filtradas,
        abordagens,
        conversas,
      }),
    [filtradas, abordagens, conversas]
  );

  const cartoes = [
    { rotulo: "Importados", valor: metricas.total_importados },
    { rotulo: "Aguardando abordagem", valor: metricas.aguardando_abordagem },
    { rotulo: "Abordagens enviadas", valor: metricas.abordagens_enviadas },
    { rotulo: "Confirmadas", valor: metricas.abordagens_confirmadas },
    { rotulo: "Não responderam", valor: metricas.nao_responderam },
    { rotulo: "Responderam", valor: metricas.responderam, extra: `${metricas.taxa_resposta_pct}%` },
    { rotulo: "Identidades confirmadas", valor: metricas.identidades_confirmadas },
    { rotulo: "Simulações autorizadas", valor: metricas.simulacoes_autorizadas, extra: `${metricas.taxa_autorizacao_pct}%` },
    { rotulo: "Solicitadas à Allana", valor: metricas.simulacoes_solicitadas },
    { rotulo: "Aguardando Allana", valor: metricas.aguardando_allana },
    { rotulo: "Simulações recebidas", valor: metricas.simulacoes_recebidas },
    { rotulo: "Propostas apresentadas", valor: metricas.propostas_apresentadas },
    { rotulo: "Documentação recebida", valor: metricas.documentacao_recebida },
    { rotulo: "Prontos para CRM", valor: metricas.prontos_para_crm, extra: `${metricas.taxa_pronto_crm_pct}%` },
    { rotulo: "Sem interesse / bloqueados", valor: metricas.sem_interesse_ou_bloqueados },
  ];

  const temFiltro = Boolean(cidade || convenio || idConexao || situacao || periodoInicio || periodoFim || busca);

  return (
    <section className="mt-6 rounded-2xl border border-fio bg-sup/50 backdrop-blur-xl p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-jade" />
          <h2 className="font-display text-[16px] font-semibold text-texto">
            Resultados por Lista e Campanha
          </h2>
        </div>
        {!migration30Aplicada && (
          <span className="rounded-full border border-morno/40 bg-morno/10 px-2.5 py-0.5 text-[11px] text-morno">
            Métricas do Bot Master aguardam Migration 30
          </span>
        )}
      </div>

      {/* 7 filtros reais */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <input
          type="text"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar lista, arquivo ou responsável..."
          className="h-9 rounded-lg border border-fio bg-sup2 px-3 text-[12px] text-texto placeholder:text-texto3 focus:border-jade focus:outline-none"
        />
        <select
          value={cidade}
          onChange={(e) => setCidade(e.target.value)}
          aria-label="Filtrar por cidade"
          className="h-9 rounded-lg border border-fio bg-sup2 px-2.5 text-[12px] text-texto focus:border-jade focus:outline-none"
        >
          <option value="">Todas as cidades</option>
          {cidades.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={convenio}
          onChange={(e) => setConvenio(e.target.value)}
          aria-label="Filtrar por convênio"
          className="h-9 rounded-lg border border-fio bg-sup2 px-2.5 text-[12px] text-texto focus:border-jade focus:outline-none"
        >
          <option value="">Todos os convênios</option>
          {convenios.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={idConexao}
          onChange={(e) => setIdConexao(e.target.value)}
          aria-label="Filtrar por número WhatsApp"
          className="h-9 rounded-lg border border-fio bg-sup2 px-2.5 text-[12px] text-texto focus:border-jade focus:outline-none"
        >
          <option value="">Todos os números</option>
          {conexoes.map((cx) => (
            <option key={cx.id} value={cx.id}>{cx.nome || cx.numero || cx.id.slice(0, 8)}</option>
          ))}
        </select>
        <select
          value={situacao}
          onChange={(e) => setSituacao(e.target.value)}
          aria-label="Filtrar por situação"
          className="h-9 rounded-lg border border-fio bg-sup2 px-2.5 text-[12px] text-texto focus:border-jade focus:outline-none"
        >
          <option value="">Todas as situações</option>
          <option value="importada">Importada</option>
          <option value="ativa">Ativa</option>
          <option value="em_campanha">Em campanha</option>
          <option value="pausada">Pausada</option>
          <option value="encerrada">Encerrada</option>
        </select>
        <input
          type="date"
          value={periodoInicio}
          onChange={(e) => setPeriodoInicio(e.target.value)}
          aria-label="Data inicial"
          className="h-9 rounded-lg border border-fio bg-sup2 px-2.5 text-[12px] text-texto focus:border-jade focus:outline-none"
        />
        <input
          type="date"
          value={periodoFim}
          onChange={(e) => setPeriodoFim(e.target.value)}
          aria-label="Data final"
          className="h-9 rounded-lg border border-fio bg-sup2 px-2.5 text-[12px] text-texto focus:border-jade focus:outline-none"
        />
        <button
          type="button"
          onClick={() => {
            setCidade("");
            setConvenio("");
            setIdConexao("");
            setSituacao("");
            setPeriodoInicio("");
            setPeriodoFim("");
            setBusca("");
          }}
          disabled={!temFiltro}
          className="h-9 rounded-lg border border-fio bg-sup px-3 text-[12px] text-texto2 hover:text-texto disabled:opacity-40 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Filter className="h-3.5 w-3.5" />
          Limpar filtros
        </button>
      </div>

      {/* 15 métricas reais */}
      <div className="grid gap-2.5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {cartoes.map((c) => (
          <div key={c.rotulo} className="rounded-xl border border-fio bg-sup2/70 p-3">
            <span className="block text-[11px] text-texto3 leading-snug">{c.rotulo}</span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="num text-[18px] font-semibold text-texto">
                {c.valor.toLocaleString("pt-BR")}
              </span>
              {c.extra ? (
                <span className="num text-[11px] text-jade">{c.extra}</span>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {/* Visão tabular das listas filtradas */}
      {filtradas.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-fio">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-sup2 text-texto3">
              <tr>
                <th className="px-3 py-2 font-medium">Lista</th>
                <th className="px-3 py-2 font-medium">Cidade / Convênio</th>
                <th className="px-3 py-2 font-medium">Origem</th>
                <th className="px-3 py-2 font-medium text-right">Contatos</th>
                <th className="px-3 py-2 font-medium">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fio bg-sup/40">
              {filtradas.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2 text-texto font-medium flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-texto3 shrink-0" />
                    {l.nome}
                  </td>
                  <td className="px-3 py-2 text-texto2">
                    {[l.cidade, l.estado, l.convenio].filter(Boolean).join(" · ") || "—"}
                  </td>
                  <td className="px-3 py-2 text-texto3">{l.origem || "importacao_manual"}</td>
                  <td className="px-3 py-2 text-right num text-texto">{l.linhas.toLocaleString("pt-BR")}</td>
                  <td className="px-3 py-2">
                    <span className={`text-[11px] font-medium ${l.ativa ? "text-jade" : "text-texto3"}`}>
                      {l.situacao || (l.ativa ? "ativa" : "pausada")}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
