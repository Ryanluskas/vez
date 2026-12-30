"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { OctagonX, Play, Bell, Check, Clock } from "lucide-react";

type Notif = {
  id: string;
  prioridade: string;
  titulo: string;
  mensagem: string;
  link: string;
  resolvida: boolean;
};

export function ControlesTopoOperacao() {
  const [pausaAtiva, setPausaAtiva] = useState(false);
  const [pausaMotivo, setPausaMotivo] = useState<string | null>(null);
  const [carregandoPausa, setCarregandoPausa] = useState(false);

  const [menuNotif, setMenuNotif] = useState(false);
  const [notificacoes, setNotificacoes] = useState<Notif[]>([]);
  const [abertas, setAbertas] = useState(0);

  async function atualizar() {
    const [p, n] = await Promise.all([
      fetch("/api/sistema/pausa").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/operacao/notificacoes").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    if (p?.global) {
      setPausaAtiva(Boolean(p.global.ativa));
      setPausaMotivo(p.global.motivo || null);
    }
    if (n) {
      setAbertas(Number(n.totalAbertas || 0));
      setNotificacoes(Array.isArray(n.notificacoes) ? n.notificacoes : []);
    }
  }

  useEffect(() => {
    atualizar();
  }, []);

  async function alternarPausaGlobal() {
    setCarregandoPausa(true);
    try {
      const acao = pausaAtiva ? "retomar" : "pausar";
      const motivo = pausaAtiva ? "Retomada manual pelo Ryan" : "Pausa de emergência acionada no topo do painel";
      const res = await fetch("/api/sistema/pausa", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ acao, escopo: "global", motivo }),
      });
      if (res.ok) {
        const d = await res.json();
        setPausaAtiva(Boolean(d?.estado?.global?.ativa));
        setPausaMotivo(d?.estado?.global?.motivo || null);
      }
    } finally {
      setCarregandoPausa(false);
    }
  }

  async function acaoNotif(id: string, acao: "resolver" | "adiar") {
    await fetch("/api/operacao/notificacoes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ acao, id }),
    });
    atualizar();
  }

  return (
    <div className="relative flex items-center gap-2">
      <button
        type="button"
        onClick={alternarPausaGlobal}
        disabled={carregandoPausa}
        title={pausaAtiva ? `Automações pausadas: ${pausaMotivo ?? "manual"}` : "Pausar todas as automações imediatamente"}
        className={`h-8 rounded-lg border px-2.5 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
          pausaAtiva
            ? "border-erro bg-erro text-white"
            : "border-erro/40 bg-erro/10 text-erro hover:bg-erro/20"
        }`}
      >
        {pausaAtiva ? <Play className="h-3.5 w-3.5" /> : <OctagonX className="h-3.5 w-3.5" />}
        <span className="hidden sm:inline">
          {pausaAtiva ? "AUTOMAÇÕES PAUSADAS" : "PAUSAR TODAS"}
        </span>
      </button>

      <button
        type="button"
        onClick={() => setMenuNotif((v) => !v)}
        aria-label="Central de notificações"
        className="relative h-8 w-8 rounded-lg border border-fio bg-sup2 flex items-center justify-center text-texto2 hover:text-texto cursor-pointer"
      >
        <Bell className="h-4 w-4" />
        {abertas > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-erro px-1 text-[10px] font-bold text-white">
            {abertas > 9 ? "9+" : abertas}
          </span>
        )}
      </button>

      {menuNotif && (
        <div className="fixed sm:absolute right-3 sm:right-0 top-14 sm:top-10 z-50 w-[min(92vw,340px)] rounded-2xl border border-fio bg-sup p-3 shadow-xl space-y-2">
          <div className="flex items-center justify-between border-b border-fio pb-2">
            <strong className="text-[12px] text-texto">Notificações ({abertas} aberta{abertas === 1 ? "" : "s"})</strong>
            <button type="button" onClick={() => setMenuNotif(false)} className="text-[11px] text-texto3 hover:text-texto cursor-pointer">
              Fechar
            </button>
          </div>
          {notificacoes.length === 0 ? (
            <p className="py-4 text-center text-[12px] text-texto3">Nenhuma notificação pendente.</p>
          ) : (
            <ul className="max-h-72 overflow-y-auto space-y-2">
              {notificacoes.slice(0, 12).map((n) => (
                <li key={n.id} className={`rounded-xl border border-fio p-2.5 text-[11px] ${n.resolvida ? "opacity-50" : "bg-sup2/70"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <Link href={n.link || "/oportunidades"} onClick={() => setMenuNotif(false)} className="font-semibold text-texto hover:text-jade truncate">
                      {n.titulo}
                    </Link>
                    <span className="font-mono text-[10px] text-morno shrink-0">{n.prioridade}</span>
                  </div>
                  <p className="mt-0.5 text-texto2">{n.mensagem}</p>
                  {!n.resolvida && (
                    <div className="mt-1.5 flex gap-2">
                      <button type="button" onClick={() => acaoNotif(n.id, "resolver")} className="text-jade hover:underline flex items-center gap-0.5 cursor-pointer">
                        <Check className="h-3 w-3" /> Resolver
                      </button>
                      <button type="button" onClick={() => acaoNotif(n.id, "adiar")} className="text-texto3 hover:text-texto flex items-center gap-0.5 cursor-pointer">
                        <Clock className="h-3 w-3" /> Adiar 1h
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
