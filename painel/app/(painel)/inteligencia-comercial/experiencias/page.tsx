"use client";

import { useEffect, useState } from "react";
import { BookOpen, Search, ShieldCheck } from "lucide-react";

type Exp = {
  id: string;
  classificacao: string;
  etapa: string;
  objecao: string | null;
  contextoAnonimizado: string;
  problemaEncontrado: string;
  estrategiaUtilizada: string;
  resultadoObservado: string;
  aprendizados: string[];
  limitacoes: string[];
};

const CLASSES = [
  "venda_concluida",
  "venda_perdida",
  "negociacao_interrompida",
  "objecao_resolvida",
  "atendimento_exemplar",
  "atendimento_inadequado",
  "intervencao_humana",
];

export default function PaginaExperiencias() {
  const [itens, setItens] = useState<Exp[]>([]);
  const [busca, setBusca] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [form, setForm] = useState({
    classificacao: "objecao_resolvida",
    etapa: "tratamento_objecao",
    objecao: "medo_golpe",
    estrategiaUtilizada: "responder_duvida_direta",
    contexto: "",
    problemaEncontrado: "",
    resultadoObservado: "",
    aprendizados: "",
    limitacoes: "",
  });

  function carregar(q = "") {
    fetch(`/api/inteligencia-comercial/experiencias${q ? `?q=${encodeURIComponent(q)}` : ""}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.itens) setItens(d.itens); })
      .catch(() => {});
  }

  useEffect(() => { carregar(); }, []);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErro(null);
    const r = await fetch("/api/inteligencia-comercial/experiencias", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(form),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setErro(d?.erro || "Falha ao importar experiência.");
      return;
    }
    setMsg("Experiência manual anonimizada adicionada à biblioteca.");
    setForm({ ...form, contexto: "", problemaEncontrado: "", resultadoObservado: "", aprendizados: "", limitacoes: "" });
    carregar(busca);
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-jade/30 bg-jade/5 p-3 text-[12px] text-texto2 flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-jade shrink-0" />
        Importação somente manual e anonimizada. Registros com CPF, telefone ou e-mail bruto são bloqueados automaticamente.
      </div>

      <form onSubmit={salvar} className="rounded-2xl border border-fio bg-sup p-4 space-y-3">
        <h2 className="text-[14px] font-semibold text-texto">Importar experiência anonimizada</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[12px]">
          <select value={form.classificacao} onChange={(e) => setForm({ ...form, classificacao: e.target.value })} className="h-9 rounded-lg border border-fio bg-sup2 px-2 text-texto">
            {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <input value={form.objecao} onChange={(e) => setForm({ ...form, objecao: e.target.value })} placeholder="Objeção (ex.: medo_golpe)" className="h-9 rounded-lg border border-fio bg-sup2 px-2.5 text-texto" />
          <input value={form.estrategiaUtilizada} onChange={(e) => setForm({ ...form, estrategiaUtilizada: e.target.value })} placeholder="Estratégia utilizada" className="h-9 rounded-lg border border-fio bg-sup2 px-2.5 text-texto" />
        </div>
        <textarea required value={form.contexto} onChange={(e) => setForm({ ...form, contexto: e.target.value })} rows={2} placeholder="Contexto anonimizado (sem nome real, CPF, telefone ou valores individuais)..." className="w-full rounded-lg border border-fio bg-sup2 p-2.5 text-[12px] text-texto" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input value={form.problemaEncontrado} onChange={(e) => setForm({ ...form, problemaEncontrado: e.target.value })} placeholder="Problema encontrado" className="h-9 rounded-lg border border-fio bg-sup2 px-2.5 text-[12px] text-texto" />
          <input value={form.resultadoObservado} onChange={(e) => setForm({ ...form, resultadoObservado: e.target.value })} placeholder="Resultado observado" className="h-9 rounded-lg border border-fio bg-sup2 px-2.5 text-[12px] text-texto" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <textarea value={form.aprendizados} onChange={(e) => setForm({ ...form, aprendizados: e.target.value })} rows={2} placeholder="Aprendizados (um por linha)" className="rounded-lg border border-fio bg-sup2 p-2 text-[12px] text-texto" />
          <textarea value={form.limitacoes} onChange={(e) => setForm({ ...form, limitacoes: e.target.value })} rows={2} placeholder="Limitações da estratégia (uma por linha)" className="rounded-lg border border-fio bg-sup2 p-2 text-[12px] text-texto" />
        </div>
        {erro && <p className="text-[12px] text-erro">{erro}</p>}
        {msg && <p className="text-[12px] text-jade">{msg}</p>}
        <button type="submit" className="h-9 rounded-lg bg-jade px-4 text-[12px] font-medium text-white cursor-pointer">
          Adicionar experiência
        </button>
      </form>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="h-3.5 w-3.5 text-texto3 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar experiências por contexto, objeção ou aprendizado..." className="h-9 w-full rounded-lg border border-fio bg-sup pl-8 pr-3 text-[12px] text-texto" />
        </div>
        <button type="button" onClick={() => carregar(busca)} className="h-9 rounded-lg border border-fio bg-sup px-3 text-[12px] text-texto cursor-pointer">
          Buscar
        </button>
      </div>

      <div className="space-y-3">
        {itens.map((item) => (
          <article key={item.id} className="rounded-2xl border border-fio bg-sup p-4 space-y-1.5 text-[12px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-3.5 w-3.5 text-jade" />
                <strong className="text-texto">{item.classificacao}</strong>
                {item.objecao && <span className="rounded bg-sup2 px-2 py-0.5 font-mono text-[10px] text-texto2">{item.objecao}</span>}
              </div>
              <span className="font-mono text-[10px] text-texto3">{item.estrategiaUtilizada}</span>
            </div>
            <p className="text-texto2">{item.contextoAnonimizado}</p>
            {item.resultadoObservado && <p className="text-texto3"><strong>Resultado:</strong> {item.resultadoObservado}</p>}
            {item.aprendizados?.length > 0 && (
              <p className="text-jade text-[11px]">Aprendizados: {item.aprendizados.join(" · ")}</p>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
