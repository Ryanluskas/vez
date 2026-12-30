"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock, UserCheck, MessageSquare } from "lucide-react";

type Prioridade = "P0" | "P1" | "P2" | "P3";
type Oportunidade = {
  id: string;
  nome: string | null;
  cidade: string;
  convenio: string;
  numeroOrigem: string;
  etapaComercial: string;
  tempoEsperaMin: number;
  ultimaMensagem: string;
  prioridade: Prioridade;
  motivoPrioridade: string;
  proximaAcao: string;
  conversaId?: string;
  simulado?: boolean;
};

const DEMO_OPORTUNIDADES: Oportunidade[] = [
  {
    id: "demo-1",
    nome: "Maria Exemplo",
    cidade: "Araguaína",
    convenio: "Servidor Estadual",
    numeroOrigem: "5562900001001",
    etapaComercial: "ATENDIMENTO_HUMANO",
    tempoEsperaMin: 18,
    ultimaMensagem: "Prefiro falar direto com o Ryan pra tirar uma dúvida.",
    prioridade: "P0",
    motivoPrioridade: "Cliente solicitou atendimento humano.",
    proximaAcao: "Assumir conversa e responder diretamente.",
    simulado: true,
  },
  {
    id: "demo-2",
    nome: "João Teste",
    cidade: "Itumbiara",
    convenio: "Servidor Municipal",
    numeroOrigem: "5562900001002",
    etapaComercial: "PROPOSTA_EM_REVISAO",
    tempoEsperaMin: 42,
    ultimaMensagem: "Pode conferir os dois prazos pra mim?",
    prioridade: "P1",
    motivoPrioridade: "Proposta aguardando conferência do consultor.",
    proximaAcao: "Conferir condições 60/40 e aprovar apresentação.",
    simulado: true,
  },
  {
    id: "demo-3",
    nome: "Ana Fictícia",
    cidade: "Goiânia",
    convenio: "INSS",
    numeroOrigem: "5562900001003",
    etapaComercial: "DOCUMENTACAO_PARCIAL",
    tempoEsperaMin: 110,
    ultimaMensagem: "Amanhã mando o comprovante de endereço.",
    prioridade: "P2",
    motivoPrioridade: "Documento pendente de envio pelo cliente.",
    proximaAcao: "Aguardar ou enviar orientação cordial de onde encontrar o arquivo.",
    simulado: true,
  },
  {
    id: "demo-4",
    nome: "Carlos Amostra",
    cidade: "Palmas",
    convenio: "Servidor Estadual",
    numeroOrigem: "5562900001004",
    etapaComercial: "RESPONDEU",
    tempoEsperaMin: 240,
    ultimaMensagem: "Tudo bem, obrigado.",
    prioridade: "P3",
    motivoPrioridade: "Conversa em acompanhamento de rotina.",
    proximaAcao: "Monitorar próxima interação sem pressionar.",
    simulado: true,
  },
];

const BADGE_COR: Record<Prioridade, string> = {
  P0: "bg-erro/15 text-erro border-erro/30",
  P1: "bg-morno/15 text-morno border-morno/30",
  P2: "bg-jade/15 text-jade border-jade/30",
  P3: "bg-sup2 text-texto2 border-fio",
};

export default function PaginaOportunidades() {
  const [filtro, setFiltro] = useState<"TODAS" | Prioridade>("TODAS");
  const [assumidas, setAssumidas] = useState<string[]>([]);

  const visiveis = useMemo(
    () => (filtro === "TODAS" ? DEMO_OPORTUNIDADES : DEMO_OPORTUNIDADES.filter((o) => o.prioridade === filtro)),
    [filtro]
  );

  return (
    <div className="vez-page space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-jade">Prioridade explicável</span>
          <h1 className="font-display text-[22px] font-semibold text-texto">Central de Oportunidades</h1>
          <p className="text-[13px] text-texto2">
            Fila ordenada exclusivamente por ações, pendências e tempo de espera — nunca por vulnerabilidade emocional.
          </p>
        </div>
        <span className="rounded-full border border-morno/40 bg-morno/10 px-3 py-1 text-[11px] text-morno">
          Modo demonstração fictícia (conecte dados reais após Migration 30/31)
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {(["TODAS", "P0", "P1", "P2", "P3"] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setFiltro(p)}
            className={`h-8 rounded-lg border px-3 text-[12px] font-medium cursor-pointer transition-colors ${
              filtro === p
                ? "border-jade bg-jade/15 text-jade"
                : "border-fio bg-sup text-texto2 hover:text-texto"
            }`}
          >
            {p === "TODAS" ? "Todas" : p}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {visiveis.map((item) => {
          const assumida = assumidas.includes(item.id);
          return (
            <article key={item.id} className="rounded-2xl border border-fio bg-sup p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${BADGE_COR[item.prioridade]}`}>
                    {item.prioridade}
                  </span>
                  <strong className="text-[14px] text-texto">{item.nome || "Sem nome confirmado"}</strong>
                  <span className="text-[12px] text-texto3">
                    {item.cidade} · {item.convenio} · {item.numeroOrigem}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-texto3">
                  <Clock className="h-3.5 w-3.5" />
                  {item.tempoEsperaMin} min de espera
                </div>
              </div>

              <p className="text-[13px] text-texto2 italic">“{item.ultimaMensagem}”</p>

              <div className="grid gap-2 sm:grid-cols-2 rounded-xl bg-sup2/70 p-3 text-[12px]">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 text-morno shrink-0 mt-0.5" />
                  <span><strong className="text-texto">Motivo:</strong> <span className="text-texto2">{item.motivoPrioridade}</span></span>
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-jade shrink-0 mt-0.5" />
                  <span><strong className="text-texto">Próxima ação:</strong> <span className="text-texto2">{item.proximaAcao}</span></span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAssumidas((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]))}
                  className="h-8 rounded-lg bg-jade px-3 text-[12px] font-medium text-jade-texto hover:bg-jade-forte flex items-center gap-1.5 cursor-pointer"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  {assumida ? "Conversa assumida (demo)" : "Assumir conversa"}
                </button>
                <Link
                  href="/conversas"
                  className="h-8 rounded-lg border border-fio bg-sup2 px-3 text-[12px] text-texto hover:border-jade flex items-center gap-1.5"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Abrir Atendimento
                </Link>
                <span className="ml-auto font-mono text-[11px] text-texto3">{item.etapaComercial}</span>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
