"use client";

import { useEffect, useId, useState } from "react";
import { ChevronDown, Clock, ShieldAlert } from "lucide-react";
import type { Atalho } from "@/lib/tipos";
import { LinkDiscreto } from "@/components/premium/Primitivos";
import { Responder } from "./Responder";
import { nomeDaCategoria } from "./categorias";
import { formatarEspera, temperaturaDaEspera, NOME_DA_TEMPERATURA } from "./espera";

export type ItemDaFilaProps = {
  id: string;
  conversaId?: string | null;
  criadoEm: string;
  agoraServidor: string;
  nome: string;
  telefone: string;
  pergunta: string;
  contexto: string | null;
  motivo: string | null;
  categoria: string | null;
  atalhos: Atalho[];
};

export function ItemDaFila({
  id, conversaId, criadoEm, agoraServidor, nome, telefone, pergunta, contexto, motivo, categoria, atalhos,
}: ItemDaFilaProps) {
  const inicio = new Date(criadoEm).getTime();
  const [esperaMs, setEsperaMs] = useState(() => new Date(agoraServidor).getTime() - inicio);
  const [expandido, setExpandido] = useState(false);
  const contextoId = useId();

  useEffect(() => {
    const marcar = () => setEsperaMs(Date.now() - inicio);
    marcar();
    const relogio = window.setInterval(marcar, 1000);
    return () => window.clearInterval(relogio);
  }, [inicio]);

  const temperatura = temperaturaDaEspera(esperaMs);
  const iniciais = nome.trim().split(/\s+/).slice(0, 2).map((parte) => parte[0]).join("").toUpperCase();
  return (
    <article className="vez-surface vez-fila-card">
      <header className="vez-fila-card-head">
        <div className="vez-fila-person">
          <span className="vez-avatar" aria-hidden="true">{iniciais || "?"}</span>
          <div><h2>{nome}</h2>{telefone && <p className="num">{telefone}</p>}</div>
        </div>
        <div className="vez-fila-card-meta">
          {categoria && <span className="vez-count-chip">{nomeDaCategoria(categoria)}</span>}
          <span className="vez-count-chip vez-fila-espera num" data-temperatura={temperatura}>
            <Clock size={14} aria-hidden="true" /> {formatarEspera(esperaMs)} · {NOME_DA_TEMPERATURA[temperatura]}
          </span>
        </div>
      </header>
      <blockquote className="vez-fila-question">{pergunta}</blockquote>
      {motivo && <div className="vez-inline-notice"><ShieldAlert size={15} aria-hidden="true" /><span>{motivo}</span></div>}

      {(contexto || conversaId) && (
        <div className="vez-fila-quick">
          {contexto && (
            <button type="button" className="vez-link-discreto" aria-expanded={expandido} aria-controls={contextoId}
              onClick={() => setExpandido(!expandido)}>
              <ChevronDown size={16} aria-hidden="true" /> {expandido ? "Ocultar histórico" : "Ver histórico"}
            </button>
          )}
          {conversaId && <LinkDiscreto href={"/conversas?id=" + encodeURIComponent(conversaId)}>Abrir conversa</LinkDiscreto>}
        </div>
      )}
      {contexto && <pre id={contextoId} className="vez-fila-contexto" hidden={!expandido}>{contexto}</pre>}
      <div className="vez-fila-responder">
        <Responder idPendencia={id} atalhos={atalhos} categoria={categoria} nomeCliente={nome} perguntaCliente={pergunta} />
      </div>
    </article>
  );
}
