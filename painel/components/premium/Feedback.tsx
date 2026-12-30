"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

type Nivel = "sucesso" | "erro" | "aviso";
type Notificacao = { id: number; nivel: Nivel; texto: string };
type Notificar = (nivel: Nivel, texto: string) => void;

const ContextoFeedback = createContext<Notificar>(() => {});
const icones = { sucesso: CheckCircle2, erro: AlertCircle, aviso: Info };

export function useFeedback() {
  return useContext(ContextoFeedback);
}

function Toast({ item, dispensar }: { item: Notificacao; dispensar: (id: number) => void }) {
  useEffect(() => {
    const tempo = window.setTimeout(() => dispensar(item.id), item.nivel === "erro" ? 9000 : 5500);
    return () => window.clearTimeout(tempo);
  }, [dispensar, item.id, item.nivel]);

  const Icone = icones[item.nivel];
  return (
    <div className="vez-toast" data-nivel={item.nivel}>
      <Icone size={17} aria-hidden="true" />
      <span role={item.nivel === "erro" ? "alert" : "status"}>{item.texto}</span>
      <button type="button" className="vez-icon-button" aria-label="Dispensar notificação" onClick={() => dispensar(item.id)}>
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

export function Feedback({ children }: { children: ReactNode }) {
  const proximoId = useRef(0);
  const [itens, setItens] = useState<Notificacao[]>([]);
  const notificar = useCallback<Notificar>((nivel, texto) => {
    const item = { id: ++proximoId.current, nivel, texto };
    setItens((anteriores) => [...anteriores.slice(-2), item]);
  }, []);
  const dispensar = useCallback((id: number) => {
    setItens((anteriores) => anteriores.filter((item) => item.id !== id));
  }, []);

  return (
    <ContextoFeedback.Provider value={notificar}>
      {children}
      <div className="vez-notificacoes">
        {itens.map((item) => <Toast key={item.id} item={item} dispensar={dispensar} />)}
      </div>
    </ContextoFeedback.Provider>
  );
}
