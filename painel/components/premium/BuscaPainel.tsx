"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Search, X } from "lucide-react";

export const destinos = [
  { href: "/visao-geral", titulo: "Visão geral", grupo: "Operação", busca: "dashboard início métricas resumo manhã" },
  { href: "/conversas", titulo: "Atendimento", grupo: "Operação", busca: "conversas mensagens WhatsApp chat" },
  { href: "/oportunidades", titulo: "Oportunidades", grupo: "Operação", busca: "P0 P1 P2 P3 prioridade fila urgente" },
  { href: "/fila", titulo: "Fila", grupo: "Operação", busca: "triagem pendências consultor" },
  { href: "/simulacoes", titulo: "Simulações", grupo: "Operação", busca: "Allana refinanciamento" },
  { href: "/documentacao", titulo: "Documentação", grupo: "Operação", busca: "documentos conferência checklist" },
  { href: "/clientes-para-crm", titulo: "Clientes para o CRM", grupo: "Operação", busca: "CoreSys dossiê correntista" },
  { href: "/followups", titulo: "Follow-ups", grupo: "Operação", busca: "retorno acompanhamento recuperação" },
  { href: "/listas", titulo: "Listas e campanhas", grupo: "Comercial", busca: "importar planilha csv xlsx txt cidades" },
  { href: "/desempenho", titulo: "Desempenho", grupo: "Comercial", busca: "ranking cidades estados convênios conversão" },
  { href: "/metas", titulo: "Metas", grupo: "Comercial", busca: "simulador comissão 37% 50000 projeções" },
  { href: "/copiloto", titulo: "Copiloto", grupo: "Comercial", busca: "assistente interno perguntas ryan" },
  { href: "/laboratorio", titulo: "Laboratório", grupo: "Inteligência", busca: "Vez Lab simulações testes cenários" },
  { href: "/voz", titulo: "Voz e áudios", grupo: "Inteligência", busca: "voice studio ptt áudio" },
  { href: "/conhecimento", titulo: "Conhecimento", grupo: "Inteligência", busca: "aprendizado exemplos anonimizados versões" },
  { href: "/qualidade", titulo: "Qualidade", grupo: "Inteligência", busca: "auditoria erros regressão" },
  { href: "/conexao", titulo: "WhatsApp", grupo: "Sistema", busca: "gateway Evolution WAHA QR instâncias" },
  { href: "/saude", titulo: "Saúde do sistema", grupo: "Sistema", busca: "monitoramento RAM CPU docker recuperação autostart" },
  { href: "/atividade", titulo: "Auditoria", grupo: "Sistema", busca: "logs eventos monitoramento" },
  { href: "/configuracoes", titulo: "Configurações", grupo: "Sistema", busca: "ajustes tema preferências modo escola" },
];

function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function BuscaPainel() {
  const dialogo = useRef<HTMLDialogElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const termo = normalizar(busca).trim();
  const resultados = destinos.filter((item) => normalizar([item.titulo, item.href, item.busca].join(" ")).includes(termo));

  useEffect(() => {
    function atalho(evento: KeyboardEvent) {
      if ((evento.ctrlKey || evento.metaKey) && !evento.altKey && !evento.isComposing && evento.key.toLowerCase() === "k") {
        evento.preventDefault();
        if (!dialogo.current?.open) {
          dialogo.current?.setAttribute("data-imediato", "");
          dialogo.current?.showModal();
        }
        campo.current?.focus();
      }
    }
    window.addEventListener("keydown", atalho);
    return () => window.removeEventListener("keydown", atalho);
  }, []);

  return (
    <>
      <button type="button" className="vez-search-trigger" aria-label="Buscar no painel" aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        onClick={() => {
          dialogo.current?.removeAttribute("data-imediato");
          dialogo.current?.showModal();
          campo.current?.focus();
        }}
      >
        <Search size={16} aria-hidden="true" />
        <span>Buscar no painel</span>
        <kbd aria-hidden="true">Ctrl K</kbd>
      </button>
      <dialog ref={dialogo} className="vez-dialog vez-command" aria-labelledby="vez-busca-titulo"
        onClose={() => setBusca("")}
        onClick={(evento) => { if (evento.target === evento.currentTarget) dialogo.current?.close(); }}
      >
        <div className="vez-command-inner">
          <h2 id="vez-busca-titulo" className="sr-only">Ir para uma página</h2>
          <div className="vez-command-field">
            <Search size={19} aria-hidden="true" />
            <input ref={campo} type="search" aria-label="Buscar páginas"
              placeholder="Buscar uma página…" value={busca} onChange={(evento) => setBusca(evento.target.value)}
              onKeyDown={(evento) => {
                if (evento.nativeEvent.isComposing) return;
                if (evento.key === "ArrowDown") {
                  evento.preventDefault();
                  lista.current?.querySelector("a")?.focus();
                }
                if (evento.key === "Enter" && resultados[0]) {
                  evento.preventDefault();
                  dialogo.current?.close();
                  router.push(resultados[0].href);
                }
              }} />
            <button type="button" className="vez-icon-button" aria-label="Fechar busca" onClick={() => dialogo.current?.close()}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <ul ref={lista} className="vez-command-results" onKeyDown={(evento) => {
            if (evento.key !== "ArrowUp" && evento.key !== "ArrowDown") return;
            const links = Array.from(evento.currentTarget.querySelectorAll("a"));
            const atual = links.findIndex((link) => link === evento.target);
            const proximo = atual + (evento.key === "ArrowUp" ? -1 : 1);
            evento.preventDefault();
            (links[proximo] ?? campo.current)?.focus();
          }}>
            {resultados.map((item) => (
              <li key={item.href}>
                <Link href={item.href} onClick={() => dialogo.current?.close()}>
                  <span>{item.titulo}</span><small>{item.grupo}</small><ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </li>
            ))}
            {resultados.length === 0 && <li className="vez-command-empty" role="status">Nenhuma página encontrada.</li>}
          </ul>
        </div>
      </dialog>
    </>
  );
}
