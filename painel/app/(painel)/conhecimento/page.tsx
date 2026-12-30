"use client";

import { useEffect, useState } from "react";
import { BookOpen, Plus, RotateCcw } from "lucide-react";

type Exemplo = {
  id: string;
  categoria: string;
  acao: string;
  contexto: string;
  sugestaoVez: string;
  respostaRyan: string;
  statusPromocao: string;
  versao: number;
  historicoVersoes: Array<{ versao: number; respostaRyan: string }>;
};

export default function PaginaConhecimento() {
  const [exemplos, setExemplos] = useState<Exemplo[]>([]);
  const [categoria, setCategoria] = useState("objecoes");
  const [contexto, setContexto] = useState("");
  const [sugestaoVez, setSugestaoVez] = useState("");
  const [respostaRyan, setRespostaRyan] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/conhecimento")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.exemplos) setExemplos(d.exemplos); })
      .catch(() => {});
  }, []);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/conhecimento", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ categoria, acao: "eu_responderia_assim", contexto, sugestaoVez, respostaRyan }),
    });
    if (res.ok) {
      const data = await res.json();
      setExemplos((prev) => [data.exemplo, ...prev]);
      setContexto("");
      setSugestaoVez("");
      setRespostaRyan("");
      setAviso("Exemplo anonimizado salvo (aguardando validação no Laboratório).");
    }
  }

  async function restaurar(id: string, versao: number) {
    const res = await fetch("/api/conhecimento", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ operacao: "restaurar", id, versao }),
    });
    if (res.ok) {
      const data = await res.json();
      setExemplos((prev) => prev.map((x) => (x.id === id ? data.exemplo : x)));
    }
  }

  return (
    <div className="vez-page space-y-5 p-4 sm:p-6">
      <div>
        <span className="text-[11px] font-mono uppercase tracking-wider text-jade">Aprendizado Supervisionado</span>
        <h1 className="font-display text-[22px] font-semibold text-texto">Biblioteca de Conhecimento</h1>
        <p className="text-[13px] text-texto2">
          CPFs, telefones e e-mails são anonimizados automaticamente antes de salvar. Toda melhoria passa pelo Laboratório.
        </p>
      </div>

      <form onSubmit={salvar} className="rounded-2xl border border-fio bg-sup p-5 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className="h-9 rounded-lg border border-fio bg-sup2 px-3 text-[12px] text-texto">
            {["abordagem", "apresentacao", "explicacao", "objecoes", "duvidas", "simulacao", "documentacao", "formalizacao", "pos_venda", "venda_perdida"].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input value={contexto} onChange={(e) => setContexto(e.target.value)} placeholder="Contexto comercial (anonimizado)" className="h-9 rounded-lg border border-fio bg-sup2 px-3 text-[12px] text-texto" required />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <textarea value={sugestaoVez} onChange={(e) => setSugestaoVez(e.target.value)} placeholder="Sugestão original do Vez" rows={2} className="rounded-lg border border-fio bg-sup2 p-2.5 text-[12px] text-texto" />
          <textarea value={respostaRyan} onChange={(e) => setRespostaRyan(e.target.value)} placeholder="Como o Ryan respondeu / responderia" rows={2} className="rounded-lg border border-fio bg-sup2 p-2.5 text-[12px] text-texto" required />
        </div>
        <button type="submit" className="h-9 rounded-lg bg-jade px-4 text-[12px] font-medium text-jade-texto hover:bg-jade-forte flex items-center gap-1.5 cursor-pointer">
          <Plus className="h-4 w-4" />
          Salvar exemplo anonimizado
        </button>
        {aviso && <p className="text-[12px] text-jade">{aviso}</p>}
      </form>

      <div className="space-y-3">
        {exemplos.length === 0 ? (
          <p className="text-[13px] text-texto3">Nenhum exemplo revisado cadastrado ainda.</p>
        ) : (
          exemplos.map((ex) => (
            <article key={ex.id} className="rounded-2xl border border-fio bg-sup p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12px]">
                  <BookOpen className="h-4 w-4 text-jade" />
                  <strong className="text-texto">{ex.categoria}</strong>
                  <span className="font-mono text-texto3">v{ex.versao}</span>
                </div>
                <span className="rounded-full bg-morno/15 px-2.5 py-0.5 text-[10px] text-morno">
                  Aguardando validação no Laboratório
                </span>
              </div>
              <p className="text-[12px] text-texto2"><strong>Contexto:</strong> {ex.contexto}</p>
              <p className="text-[12px] text-texto2"><strong>Ryan:</strong> {ex.respostaRyan}</p>
              {ex.historicoVersoes?.length > 0 && (
                <button
                  type="button"
                  onClick={() => restaurar(ex.id, ex.historicoVersoes[ex.historicoVersoes.length - 1].versao)}
                  className="text-[11px] text-jade hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Restaurar v{ex.historicoVersoes[ex.historicoVersoes.length - 1].versao}
                </button>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
}
