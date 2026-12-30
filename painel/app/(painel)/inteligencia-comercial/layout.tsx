"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const ABAS = [
  { href: "/inteligencia-comercial", nome: "Visão geral", exato: true },
  { href: "/inteligencia-comercial/experiencias", nome: "Biblioteca de experiências" },
  { href: "/inteligencia-comercial/estrategias", nome: "Estratégias" },
  { href: "/inteligencia-comercial/treinamento-noturno", nome: "Treinamento noturno" },
  { href: "/inteligencia-comercial/avaliacao", nome: "Avaliação de conversas" },
  { href: "/inteligencia-comercial/resultados", nome: "Resultados & Qualidade" },
  { href: "/inteligencia-comercial/aprendizados", nome: "Aprendizados pendentes" },
  { href: "/inteligencia-comercial/versoes", nome: "Histórico de versões" },
];

export default function LayoutInteligenciaComercial({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="vez-page space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-jade">
            Sales Intelligence · Missão 04.2
          </span>
          <h1 className="font-display text-[22px] font-semibold text-texto">
            Inteligência Comercial
          </h1>
          <p className="text-[13px] text-texto2">
            Estratégia adaptativa, experiências anonimizadas e Vez Academy separados dos resultados reais.
          </p>
        </div>
      </div>

      <nav
        aria-label="Seções de Inteligência Comercial"
        className="flex flex-wrap gap-1.5 border-b border-fio pb-2"
      >
        {ABAS.map((aba) => {
          const ativo = aba.exato ? pathname === aba.href : pathname.startsWith(aba.href);
          return (
            <Link
              key={aba.href}
              href={aba.href}
              className={cn(
                "rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors",
                ativo
                  ? "bg-jade/15 text-jade border border-jade/40"
                  : "text-texto2 hover:bg-sup2 hover:text-texto border border-transparent"
              )}
            >
              {aba.nome}
            </Link>
          );
        })}
      </nav>

      <div>{children}</div>
    </div>
  );
}
