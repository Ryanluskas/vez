"use client";

import { useCallback, useSyncExternalStore } from "react";

const alteracao = "vez:preferencia-alterada";
const preferenciasDaSessao = new Map<string, string>();

function observar(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(alteracao, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(alteracao, callback);
  };
}

export function usePreferencia<T extends string>(
  chave: string,
  padrao: T,
  valores: readonly T[],
) {
  const ler = useCallback(() => {
    let valor = preferenciasDaSessao.get(chave);
    if (valor === undefined) {
      try { valor = window.localStorage.getItem(chave) ?? undefined; } catch {}
    }
    return valores.find((opcao) => opcao === valor) ?? padrao;
  }, [chave, padrao, valores]);

  const valor = useSyncExternalStore(observar, ler, () => padrao);
  const gravar = useCallback((proximo: T) => {
    try {
      window.localStorage.setItem(chave, proximo);
      preferenciasDaSessao.delete(chave);
    } catch {
      preferenciasDaSessao.set(chave, proximo);
    }
    window.dispatchEvent(new Event(alteracao));
  }, [chave]);
  return [valor, gravar] as const;
}

