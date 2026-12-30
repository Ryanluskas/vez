"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { useFeedback } from "./Feedback";

const temas = [{ valor: "claro", nome: "Claro", icone: Sun }, { valor: "escuro", nome: "Escuro", icone: Moon }] as const;

function observarTema(callback: () => void) {
  const observador = new MutationObserver(callback);
  observador.observe(document.documentElement, { attributes: true, attributeFilter: ["data-tema"] });
  return () => observador.disconnect();
}

function useTema() {
  const tema = useSyncExternalStore(observarTema, () => document.documentElement.dataset.tema === "escuro" ? "escuro" : "claro", () => "claro");
  const feedback = useFeedback();
  function escolher(proximo: "claro" | "escuro") {
    if (proximo === tema) return;
    document.documentElement.dataset.tema = proximo;
    try {
      window.localStorage.setItem("vez:tema", proximo);
      feedback("sucesso", proximo === "escuro" ? "Tema escuro ativado." : "Tema claro ativado.");
    } catch {
      feedback("aviso", "O tema mudou nesta sessão. O navegador bloqueou o armazenamento da preferência.");
    }
  }
  return { tema, escolher };
}

export function BotaoTema() {
  const { tema, escolher } = useTema();
  const proximo = tema === "escuro" ? temas[0] : temas[1];
  const Icone = proximo.icone;
  const rotulo = "Ativar tema " + proximo.valor;
  return (
    <button type="button" className="vez-icon-button vez-theme" title={rotulo} aria-label={rotulo} onClick={() => escolher(proximo.valor)}>
      <Icone size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

export function SeletorTema() {
  const { tema, escolher } = useTema();
  return (
    <div className="vez-filters vez-theme-options" role="group" aria-label="Tema do painel">
      {temas.map(({ valor, nome, icone: Icone }) => (
        <button key={valor} type="button" aria-pressed={tema === valor} onClick={() => escolher(valor)}>
          <Icone size={15} aria-hidden="true" /> {nome}
        </button>
      ))}
    </div>
  );
}
