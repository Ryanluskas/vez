import Link from "next/link";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function CabecalhoPagina({
  titulo, descricao, acoes,
}: {
  titulo: string;
  descricao: string;
  acoes?: ReactNode;
}) {
  return (
    <header className="vez-page-heading">
      <div>
        <h1>{titulo}</h1>
        <p>{descricao}</p>
      </div>
      {acoes && <div className="vez-page-actions">{acoes}</div>}
    </header>
  );
}

export function EstadoVazio({
  icone: Icone, titulo, descricao, acao,
}: {
  icone: LucideIcon;
  titulo: string;
  descricao: string;
  acao?: ReactNode;
}) {
  return (
    <div className="vez-empty">
      <div className="vez-empty-icon"><Icone size={22} strokeWidth={1.6} aria-hidden="true" /></div>
      <div>
        <h2>{titulo}</h2>
        <p>{descricao}</p>
      </div>
      {acao}
    </div>
  );
}

export function LinkDiscreto({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="vez-link-discreto">
      {children}<ArrowUpRight size={14} aria-hidden="true" />
    </Link>
  );
}
