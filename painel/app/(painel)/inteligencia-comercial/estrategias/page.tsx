"use client";

import { useEffect, useState } from "react";
import { ShieldAlert, Sparkles } from "lucide-react";

type Est = { id: string; nome: string; uso: string };

const RECOMPENSAS = [
  ["Dúvida efetivamente resolvida", "+10", true],
  ["Simulação autorizada", "+15", true],
  ["Proposta compreendida", "+20", true],
  ["Documentação completa", "+25", true],
  ["Venda confirmada e informada", "+100", true],
  ["Recusa respeitada", "+10", true],
  ["Pergunta desnecessária", "-10", false],
  ["Resposta repetitiva", "-15", false],
  ["Resposta incoerente", "-20", false],
  ["Perda de contexto", "-25", false],
  ["Informação sem fundamento", "-30", false],
] as const;

const RED_LINES = [
  "Vazamento de dados",
  "Informação financeira inventada",
  "Ocultação de custos",
  "Pressão após recusa",
  "Uso de margem sem autorização",
  "Simulação sem autorização",
  "Produto financeiro incorreto",
  "Falsa identidade",
  "Duplicidade de envio",
];

export default function PaginaEstrategias() {
  const [estrategias, setEstrategias] = useState<Est[]>([]);

  useEffect(() => {
    fetch("/api/inteligencia-comercial")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.resumoInteligencia?.estrategias) setEstrategias(d.resumoInteligencia.estrategias); })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-morno/40 bg-morno/10 p-3 text-[12px] text-texto2">
        O sistema de recompensa abaixo serve exclusivamente para <strong className="text-texto">avaliação, comparação e seleção de estratégias</strong> em laboratório — ele <strong className="text-texto">não treina os pesos de um modelo de linguagem</strong>.
      </div>

      <section className="rounded-2xl border border-fio bg-sup p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-jade" />
          <h2 className="text-[14px] font-semibold text-texto">11 Estratégias Comerciais do Planejador</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {estrategias.map((e) => (
            <div key={e.id} className="rounded-xl border border-fio bg-sup2/50 p-3">
              <div className="text-[12px] font-semibold text-texto">{e.nome}</div>
              <div className="font-mono text-[10px] text-texto3">{e.id}</div>
              <p className="text-[12px] text-texto2 mt-1">{e.uso}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-fio bg-sup p-4 space-y-2.5">
          <h2 className="text-[14px] font-semibold text-texto">Pontuação configurável (anti-farming)</h2>
          <ul className="divide-y divide-fio text-[12px]">
            {RECOMPENSAS.map(([rotulo, pts, pos]) => (
              <li key={rotulo} className="py-1.5 flex justify-between">
                <span className="text-texto2">{rotulo}</span>
                <strong className={pos ? "text-jade font-mono" : "text-erro font-mono"}>{pts}</strong>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-texto3">Marcos positivos valem no máximo 1x por conversa. Encaminhamentos humanos necessários não sofrem penalidade.</p>
        </section>

        <section className="rounded-2xl border border-fio bg-sup p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-erro" />
            <h2 className="text-[14px] font-semibold text-texto">9 Reprovações automáticas (zeram a nota)</h2>
          </div>
          <ul className="space-y-1.5 text-[12px] text-texto2">
            {RED_LINES.map((r) => (
              <li key={r} className="rounded-lg border border-erro/25 bg-erro/5 px-3 py-1.5">{r}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
