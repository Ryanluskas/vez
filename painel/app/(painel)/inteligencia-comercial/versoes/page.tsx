"use client";

import { useEffect, useState } from "react";
import { GitBranch } from "lucide-react";

type Versao = {
  versao: string;
  data: string;
  descricao: string;
  aprendizadosAprovados: string[];
  regrasProducaoAlteradasAutomaticamente: boolean;
};

export default function PaginaVersoes() {
  const [versoes, setVersoes] = useState<Versao[]>([]);

  useEffect(() => {
    fetch("/api/inteligencia-comercial")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.versoes) setVersoes(d.versoes); })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-3">
      {versoes.map((v) => (
        <article key={v.versao + v.data} className="rounded-2xl border border-fio bg-sup p-4 text-[12px] space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-jade" />
              <strong className="font-mono text-texto">{v.versao}</strong>
            </div>
            <span className="text-[11px] text-texto3">{new Date(v.data).toLocaleString("pt-BR")}</span>
          </div>
          <p className="text-texto2">{v.descricao}</p>
          <p className="text-[11px] text-texto3">
            Alteração automática em produção: <strong className="text-jade">{v.regrasProducaoAlteradasAutomaticamente ? "Sim" : "Não"}</strong>
          </p>
        </article>
      ))}
    </div>
  );
}
