"use client";

import { useEffect, useState } from "react";
import { Activity, RefreshCw, Power, Cpu } from "lucide-react";

type Saude = {
  coletadoEm: string;
  hardware: { cpuModelo: string; cpuNucleos: number; ramTotalMB: number; ramLivreMB: number; ramUsoPct: number; uptimeHoras: number };
  pausaGlobal: { ativa: boolean; motivo: string | null };
  servicos: Array<{ id: string; nome: string; online: boolean | null; ms: number | null; critico: boolean; nota?: string }>;
  incidentes: Array<{ id: string; servico: string; mensagem: string; em: string }>;
};

export default function PaginaSaude() {
  const [dados, setDados] = useState<Saude | null>(null);
  const [autostart, setAutostart] = useState<{ suportado: boolean; ativo: boolean } | null>(null);

  async function carregar() {
    const [s, a] = await Promise.all([
      fetch("/api/sistema/saude").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/sistema/autostart").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    if (s) setDados(s);
    if (a) setAutostart(a);
  }

  useEffect(() => {
    carregar();
  }, []);

  async function alternarAutostart() {
    if (!autostart?.suportado) return;
    const res = await fetch("/api/sistema/autostart", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ativar: !autostart.ativo }),
    });
    if (res.ok) setAutostart(await res.json());
  }

  return (
    <div className="vez-page space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-jade">Monitoramento Local</span>
          <h1 className="font-display text-[22px] font-semibold text-texto">Saúde do Sistema</h1>
        </div>
        <button type="button" onClick={carregar} className="h-9 rounded-lg border border-fio bg-sup px-3 text-[12px] text-texto hover:border-jade flex items-center gap-1.5 cursor-pointer">
          <RefreshCw className="h-3.5 w-3.5" />
          Atualizar
        </button>
      </div>

      {dados && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-fio bg-sup p-4">
              <div className="flex items-center gap-1.5 text-[11px] text-texto3"><Cpu className="h-3.5 w-3.5" /> CPU</div>
              <p className="mt-1 text-[13px] font-semibold text-texto truncate">{dados.hardware.cpuModelo}</p>
              <span className="text-[11px] text-texto3">{dados.hardware.cpuNucleos} threads</span>
            </div>
            <div className="rounded-xl border border-fio bg-sup p-4">
              <span className="text-[11px] text-texto3">RAM</span>
              <p className="mt-1 num text-[18px] font-semibold text-texto">{dados.hardware.ramUsoPct}%</p>
              <span className="text-[11px] text-texto3">{dados.hardware.ramLivreMB} MB livre / {dados.hardware.ramTotalMB} MB</span>
            </div>
            <div className="rounded-xl border border-fio bg-sup p-4">
              <span className="text-[11px] text-texto3">Automação Global</span>
              <p className={`mt-1 text-[15px] font-semibold ${dados.pausaGlobal.ativa ? "text-erro" : "text-jade"}`}>
                {dados.pausaGlobal.ativa ? "PAUSADA" : "Operacional"}
              </p>
              <span className="text-[11px] text-texto3">{dados.pausaGlobal.motivo || "Sem pausa manual"}</span>
            </div>
            <div className="rounded-xl border border-fio bg-sup p-4">
              <span className="text-[11px] text-texto3">Iniciar Vez com o Windows</span>
              <button
                type="button"
                onClick={alternarAutostart}
                disabled={!autostart?.suportado}
                className={`mt-2 h-8 w-full rounded-lg border text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                  autostart?.ativo ? "border-jade bg-jade/15 text-jade" : "border-fio bg-sup2 text-texto2"
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {autostart?.suportado ? (autostart.ativo ? "Ativado" : "Desativado") : "Indisponível"}
              </button>
            </div>
          </div>

          <section className="rounded-2xl border border-fio bg-sup p-4">
            <h2 className="text-[14px] font-semibold text-texto mb-3 flex items-center gap-2">
              <Activity className="h-4 w-4 text-jade" /> Serviços e Dependências
            </h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {dados.servicos.map((s) => (
                <div key={s.id} className="rounded-xl border border-fio bg-sup2/70 p-3 flex items-center justify-between">
                  <div>
                    <span className="block text-[12px] font-medium text-texto">{s.nome}</span>
                    {s.nota && <span className="text-[10px] text-texto3">{s.nota}</span>}
                  </div>
                  <span className={`font-mono text-[11px] font-semibold ${s.online === true ? "text-jade" : s.online === false ? "text-erro" : "text-texto3"}`}>
                    {s.online === true ? `ON · ${s.ms}ms` : s.online === false ? "OFF" : "PASSIVO"}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
