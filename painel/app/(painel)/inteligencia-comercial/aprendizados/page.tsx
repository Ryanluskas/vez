"use client";

import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";

type Aprendizado = {
  id: string;
  classificacaoOrigem?: string;
  problemaIdentificado: string;
  exemploAnonimizado: string;
  melhoriaProposta: string;
  beneficioEsperado: string;
  riscoIdentificado: string;
  resultadoLaboratorio?: { status?: string };
  status: "pendente" | "aprovado" | "rejeitado";
};

export default function PaginaAprendizadosPendentes() {
  const [itens, setItens] = useState<Aprendizado[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  function carregar() {
    fetch("/api/inteligencia-comercial/aprendizados")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.pendencias) setItens(d.pendencias); })
      .catch(() => {});
  }

  useEffect(() => { carregar(); }, []);

  async function decidir(id: string, decisao: "aprovado" | "rejeitado") {
    setMsg(null);
    const r = await fetch("/api/inteligencia-comercial/aprendizados", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, decisao }),
    });
    if (r.ok) {
      setMsg(`Sugestão marcada como '${decisao}'. Nenhuma regra de produção foi alterada automaticamente.`);
      carregar();
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-[12px] text-texto2">
        Fila de revisão humana obrigatória. Aprovar aqui registra uma nova versão no histórico sem sobrescrever regras críticas automaticamente.
      </p>
      {msg && <p className="text-[12px] text-jade">{msg}</p>}

      {itens.length === 0 && (
        <p className="text-[12px] text-texto3">Nenhuma sugestão na fila no momento.</p>
      )}

      <div className="space-y-3">
        {itens.map((item) => (
          <article key={item.id} className="rounded-2xl border border-fio bg-sup p-4 space-y-2 text-[12px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-texto">{item.problemaIdentificado}</strong>
              <span className="rounded-full border border-fio bg-sup2 px-2.5 py-0.5 font-mono text-[10px] text-texto2">
                {item.status}
              </span>
            </div>
            <p className="text-texto2"><strong>Exemplo anonimizado:</strong> {item.exemploAnonimizado}</p>
            <p className="text-texto"><strong>Melhoria proposta:</strong> {item.melhoriaProposta}</p>
            <p className="text-texto3"><strong>Benefício:</strong> {item.beneficioEsperado} · <strong>Risco:</strong> {item.riscoIdentificado}</p>
            <p className="text-texto3"><strong>Laboratório:</strong> {item.resultadoLaboratorio?.status || "pendente"}</p>

            {item.status === "pendente" && (
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => decidir(item.id, "aprovado")} className="h-8 rounded-lg bg-jade px-3 text-[11px] font-medium text-white flex items-center gap-1 cursor-pointer">
                  <Check className="h-3.5 w-3.5" /> Aprovar
                </button>
                <button type="button" onClick={() => decidir(item.id, "rejeitado")} className="h-8 rounded-lg border border-erro/40 bg-erro/10 px-3 text-[11px] text-erro flex items-center gap-1 cursor-pointer">
                  <X className="h-3.5 w-3.5" /> Rejeitar
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
