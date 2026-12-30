"use client";

import { useState } from "react";
import Link from "next/link";
import { Send, Bot, ShieldCheck } from "lucide-react";

type Mensagem = {
  autor: "ryan" | "copiloto";
  texto: string;
  links?: Array<{ rotulo: string; href: string }>;
  bloqueado?: boolean;
};

const ATALHOS = [
  "Quem está aguardando minha resposta?",
  "Quais propostas estão prontas para o CRM?",
  "Quais clientes precisam de apenas um documento?",
  "Quantas simulações fizemos hoje?",
  "Qual cidade apresentou melhor resultado?",
  "Quanto falta para minha meta?",
  "Quais atendimentos tiveram problemas?",
  "Quais clientes solicitaram retorno hoje?",
  "Como foi minha manhã?",
  "O que preciso resolver agora?",
];

export default function PaginaCopiloto() {
  const [entrada, setEntrada] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [historico, setHistorico] = useState<Mensagem[]>([
    {
      autor: "copiloto",
      texto: "Olá, Ryan! Sou o Copiloto Vez (somente leitura). Pergunte sobre fila, CRM, simulações, metas, desempenho ou problemas de qualidade.",
      links: [{ rotulo: "Abrir Oportunidades", href: "/oportunidades" }],
    },
  ]);

  async function perguntar(texto: string) {
    const q = texto.trim();
    if (!q || carregando) return;
    setEntrada("");
    setHistorico((h) => [...h, { autor: "ryan", texto: q }]);
    setCarregando(true);
    try {
      const res = await fetch("/api/copiloto", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pergunta: q }),
      });
      const data = await res.json();
      setHistorico((h) => [
        ...h,
        {
          autor: "copiloto",
          texto: data.resposta || data.erro || "Sem dados suficientes.",
          links: data.links || [],
          bloqueado: Boolean(data.acaoBloqueada),
        },
      ]);
    } catch {
      setHistorico((h) => [...h, { autor: "copiloto", texto: "Não consegui consultar os dados internos agora." }]);
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="vez-page space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-jade">Assistente exclusivo do Ryan</span>
          <h1 className="font-display text-[22px] font-semibold text-texto">Copiloto Vez</h1>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-jade/30 bg-jade/10 px-3 py-1 text-[11px] text-jade">
          <ShieldCheck className="h-3.5 w-3.5" />
          Somente leitura · zero SQL · zero envio externo
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {ATALHOS.map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => perguntar(a)}
            className="rounded-lg border border-fio bg-sup px-2.5 py-1.5 text-[11px] text-texto2 hover:border-jade hover:text-texto cursor-pointer"
          >
            {a}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-fio bg-sup p-4 space-y-3 min-h-[280px] max-h-[460px] overflow-y-auto">
        {historico.map((m, i) => (
          <div key={i} className={`flex flex-col ${m.autor === "ryan" ? "items-end" : "items-start"}`}>
            <div
              className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-[13px] ${
                m.autor === "ryan"
                  ? "bg-jade text-jade-texto"
                  : m.bloqueado
                    ? "border border-erro/40 bg-erro/10 text-erro"
                    : "border border-fio bg-sup2 text-texto"
              }`}
            >
              {m.autor === "copiloto" && <Bot className="inline h-3.5 w-3.5 mr-1.5 text-jade" />}
              {m.texto}
            </div>
            {m.links && m.links.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-2">
                {m.links.map((l) => (
                  <Link key={l.href} href={l.href} className="text-[11px] text-jade hover:underline">
                    {l.rotulo} →
                  </Link>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          perguntar(entrada);
        }}
        className="flex gap-2"
      >
        <input
          value={entrada}
          onChange={(e) => setEntrada(e.target.value)}
          placeholder="Pergunte ao Copiloto Vez..."
          className="h-10 flex-1 rounded-xl border border-fio bg-sup px-3.5 text-[13px] text-texto focus:border-jade focus:outline-none"
        />
        <button
          type="submit"
          disabled={carregando}
          className="h-10 rounded-xl bg-jade px-4 text-[13px] font-medium text-jade-texto hover:bg-jade-forte disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
        >
          <Send className="h-4 w-4" />
          Enviar
        </button>
      </form>
    </div>
  );
}
