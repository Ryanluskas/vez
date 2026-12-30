"use client";

import { useEffect, useRef } from "react";
import { animate } from "motion";

const numeros = new Intl.NumberFormat("pt-BR");

export function NumeroAnimado({ valor }: { valor: number }) {
  const visivel = useRef<HTMLSpanElement>(null);
  const anterior = useRef<number | null>(null);

  useEffect(() => {
    const elemento = visivel.current;
    if (!elemento) return;
    const inicio = anterior.current ?? Math.max(0, valor - Math.ceil(valor * 0.2));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || inicio === valor) {
      anterior.current = valor;
      elemento.textContent = numeros.format(valor);
      return;
    }
    const controle = animate(inicio, valor, {
      duration: 0.28,
      ease: [0.23, 1, 0.32, 1],
      onUpdate: (quadro) => {
        anterior.current = quadro;
        elemento.textContent = numeros.format(Math.round(quadro));
      },
    });
    return () => controle.stop();
  }, [valor]);

  return (
    <span className="vez-number">
      <span className="sr-only">{numeros.format(valor)}</span>
      <span aria-hidden="true" ref={visivel}>{numeros.format(valor)}</span>
    </span>
  );
}
