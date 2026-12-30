"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  MessageSquare,
  Flame,
  Calculator,
  FolderOpen,
  Users,
  RotateCcw,
  FileSpreadsheet,
  BarChart3,
  Target,
  Bot,
  FlaskConical,
  Brain,
  AudioLines,
  BookOpen,
  ShieldAlert,
  Smartphone,
  HeartPulse,
  Activity,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/cn";

type ItemNav = {
  href: string;
  nome: string;
  icone: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  contagem?: number;
  exato?: boolean;
};

export function Rail({
  abertas,
  followups = 0,
  motorLigado,
}: {
  abertas: number;
  rascunhos?: number;
  followups?: number;
  motorLigado: boolean;
  laboratorioLocal?: boolean;
}) {
  const operacao: ItemNav[] = [
    { href: "/visao-geral", nome: "Visão geral", icone: LayoutDashboard },
    { href: "/conversas", nome: "Atendimento", icone: MessageSquare },
    { href: "/oportunidades", nome: "Oportunidades", icone: Flame, contagem: abertas },
    { href: "/simulacoes", nome: "Simulações", icone: Calculator },
    { href: "/documentacao", nome: "Documentação", icone: FolderOpen },
    { href: "/clientes-para-crm", nome: "Clientes para o CRM", icone: Users },
    { href: "/followups", nome: "Follow-ups", icone: RotateCcw, contagem: followups },
  ];

  const comercial: ItemNav[] = [
    { href: "/listas", nome: "Listas e campanhas", icone: FileSpreadsheet },
    { href: "/desempenho", nome: "Desempenho", icone: BarChart3 },
    { href: "/metas", nome: "Metas", icone: Target },
    { href: "/copiloto", nome: "Copiloto", icone: Bot },
  ];

  const inteligencia: ItemNav[] = [
    { href: "/inteligencia-comercial", nome: "Inteligência Comercial", icone: Brain },
    { href: "/laboratorio", nome: "Laboratório", icone: FlaskConical, exato: true },
    { href: "/voz", nome: "Voz e áudios", icone: AudioLines },
    { href: "/conhecimento", nome: "Conhecimento", icone: BookOpen },
    { href: "/qualidade", nome: "Qualidade", icone: ShieldAlert },
  ];

  const sistema: ItemNav[] = [
    { href: "/conexao", nome: "WhatsApp", icone: Smartphone },
    { href: "/saude", nome: "Saúde do sistema", icone: HeartPulse },
    { href: "/atividade", nome: "Auditoria", icone: Activity },
    { href: "/configuracoes", nome: "Configurações", icone: Settings },
  ];

  const grupos = [
    { titulo: "Operação", itens: operacao },
    { titulo: "Comercial", itens: comercial },
    { titulo: "Inteligência", itens: inteligencia },
    { titulo: "Sistema", itens: sistema },
  ];

  return (
    <nav
      aria-label="Menu principal"
      className="hidden w-[220px] shrink-0 flex-col justify-between border-r border-fio bg-sup p-3 md:flex select-none overflow-y-auto"
    >
      <div className="flex flex-col gap-4">
        {grupos.map((g) => (
          <div key={g.titulo}>
            <span className="px-2.5 text-[10px] font-mono uppercase tracking-wider text-texto3 font-medium">
              {g.titulo}
            </span>
            <div className="mt-1 flex flex-col gap-0.5">
              {g.itens.map((item) => (
                <LinkDoRail key={item.href} item={item} />
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 pt-3 border-t border-fio">
        <Link
          href="/saude"
          className="flex items-center justify-between p-2 rounded-[6px] hover:bg-sup2 transition-colors"
        >
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full shrink-0",
                motorLigado ? "bg-jade" : "bg-erro"
              )}
            />
            <div className="flex flex-col">
              <span className="text-[12px] font-medium text-texto leading-none">Sistema</span>
              <span className="text-[11px] text-texto2 mt-0.5 leading-none">
                {motorLigado ? "Operacional" : "Offline"}
              </span>
            </div>
          </div>
          <span className="text-[11px] font-mono text-texto3">v0.3</span>
        </Link>
      </div>
    </nav>
  );
}

function LinkDoRail({ item }: { item: ItemNav }) {
  const caminho = usePathname();
  const ativo =
    caminho === item.href ||
    (!item.exato && item.href !== "/visao-geral" && caminho.startsWith(item.href + "/"));
  const Icone = item.icone;

  return (
    <Link
      href={item.href}
      aria-current={ativo ? "page" : undefined}
      className={cn(
        "group flex h-8 items-center justify-between px-2.5 text-[13px] font-medium transition-colors cursor-pointer rounded-[4px]",
        ativo
          ? "bg-sup2 text-texto font-semibold border-l-2 border-jade rounded-l-none pl-2"
          : "text-texto2 hover:bg-sup2 hover:text-texto"
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Icone
          className={cn(
            "h-3.5 w-3.5 shrink-0 transition-colors",
            ativo ? "text-texto" : "text-texto3 group-hover:text-texto2"
          )}
          strokeWidth={1.75}
        />
        <span className="tracking-tight truncate">{item.nome}</span>
      </div>

      {item.contagem !== undefined && item.contagem > 0 && (
        <span className="font-mono text-[11px] font-semibold text-texto2">
          {item.contagem}
        </span>
      )}
    </Link>
  );
}
