"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, CloudOff, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { usePathname } from "next/navigation";
import { Marca, Wordmark } from "@/components/marca/Wordmark";
import { BuscaPainel, destinos } from "./BuscaPainel";
import { ControlesTopoOperacao } from "./ControlesTopoOperacao";
import { Feedback } from "./Feedback";
import { BotaoTema } from "./Tema";
import { usePreferencia } from "./usePreferencia";

const modos = ["expandida", "compacta"] as const;

function observarRede(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function PainelShell({
  navegacao, navegacaoMovel, monitor, children,
}: {
  navegacao: ReactNode;
  navegacaoMovel: ReactNode;
  monitor: { abertas: number; bancoPronto: boolean | null; whatsapp: boolean | null };
  children: ReactNode;
}) {
  const [modo, gravarModo] = usePreferencia("vez:navegacao", "expandida", modos);
  const compacto = modo === "compacta";
  const caminho = usePathname();
  const destino = destinos.find((item) => caminho === item.href || caminho.startsWith(item.href + "/"));
  const online = useSyncExternalStore(observarRede, () => navigator.onLine, () => true);
  const Icone = compacto ? PanelLeftOpen : PanelLeftClose;

  return (
    <div className="vez-shell" data-navegacao={modo}>
      <Feedback>
        <a className="vez-skip" href="#vez-conteudo">Ir para o conteúdo</a>
        <aside className="vez-sidebar">
          <div className="vez-brand-bar">
            <Link href="/visao-geral" className="vez-brand" aria-label="Vez — visão geral">
              <Marca tamanho={32} /><Wordmark tamanho={25} />
            </Link>
            <button className="vez-icon-button vez-sidebar-toggle" type="button" aria-controls="vez-links"
              aria-expanded={!compacto} aria-label={compacto ? "Expandir menu" : "Recolher menu"}
              title={compacto ? "Expandir menu" : "Recolher menu"}
              onClick={() => gravarModo(compacto ? "expandida" : "compacta")}
            >
              <Icone size={17} aria-hidden="true" />
            </button>
          </div>
          <div className="vez-rail" id="vez-links">{navegacao}</div>
          <Link href="/conexao" className="vez-sidebar-status" title="Ver conexões do WhatsApp">
            <i className="vez-dot" data-tom={monitor.whatsapp === null ? "neutro" : monitor.whatsapp ? "ok" : "atencao"} aria-hidden="true" />
            <span><strong>WhatsApp</strong><small>{monitor.whatsapp === null ? "Estado indisponível" : monitor.whatsapp ? "Conectado" : "Sem conexão ativa"}</small></span>
          </Link>
        </aside>

        <div className="vez-workspace">
          <header className="vez-topbar">
            <Link href="/visao-geral" className="vez-mobile-brand" aria-label="Vez — visão geral">
              <Marca tamanho={30} /><Wordmark tamanho={23} />
            </Link>
            <div className="vez-breadcrumb" aria-hidden="true">
              <span>{destino?.grupo ?? "CapitalCred"}</span>
              <ChevronRight size={13} />
              <strong>{destino?.titulo ?? "Painel"}</strong>
            </div>
            <div className="vez-top-actions">
              <ControlesTopoOperacao />
              <BuscaPainel />
              {monitor.bancoPronto && monitor.abertas > 0 && (
                <Link href="/fila" className="vez-queue-shortcut">
                  <i className="vez-dot" data-tom="atencao" aria-hidden="true" />
                  <span>{monitor.abertas} na fila</span>
                </Link>
              )}
              <BotaoTema />
            </div>
          </header>
          {!online && <div className="vez-offline" role="status"><CloudOff size={16} aria-hidden="true" /> Sem internet. Os dados exibidos podem estar desatualizados.</div>}
          {monitor.whatsapp === false && (
            <div className="vez-offline" role="status">
              <CloudOff size={16} aria-hidden="true" /> Motor/WhatsApp offline. Nenhuma mensagem automática será enviada até reconectar.
            </div>
          )}
          <main id="vez-conteudo" className="vez-main" tabIndex={-1}>
            {monitor.bancoPronto === false && (
              <div className="vez-partial" role="status">
                <strong>Contadores da operação indisponíveis</strong>
                <p>As tabelas da fila ou dos rascunhos não responderam. Recarregue o painel depois de conferir o Supabase.</p>
              </div>
            )}
            {children}
          </main>
        </div>
        <div className="vez-mobile-nav">{navegacaoMovel}</div>
      </Feedback>
    </div>
  );
}

