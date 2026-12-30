"use client";

import type { ReactNode } from "react";
import { usePreferencia } from "@/components/premium/usePreferencia";
import { nomeDaCategoria } from "./categorias";

type Registro = { id: string; categoria: string; conteudo: ReactNode };

export function FiltrosDaFila({ registros }: { registros: Registro[] }) {
  const categorias = ["todas", ...new Set(registros.map((registro) => registro.categoria))];
  const [filtro, gravar] = usePreferencia("vez:filtro-fila", "todas", categorias);
  const lista = filtro === "todas" ? registros : registros.filter((registro) => registro.categoria === filtro);

  return (
    <div className="vez-fila-lista">
      <div className="vez-filter-bar">
        <div className="vez-filters" role="group" aria-label="Filtrar pendências por categoria">
          {categorias.map((categoria) => (
            <button type="button" aria-pressed={filtro === categoria} key={categoria} onClick={() => gravar(categoria)}>
              {categoria === "todas" ? "Todas" : nomeDaCategoria(categoria)}
            </button>
          ))}
        </div>
        <span className="vez-list-count" role="status">{lista.length} de {registros.length} · mais antigas primeiro</span>
      </div>
      <div className="vez-fila-registros">
        {lista.map(({ id, conteudo }) => <div key={id}>{conteudo}</div>)}
      </div>
    </div>
  );
}
