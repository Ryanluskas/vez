"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Pause, Play, Square } from "lucide-react";

type Config = {
  habilitado: boolean;
  horarioInicio: string;
  horarioFim: string;
  quantidadeClientes: number;
  concorrencia: number;
  limiteCpuPct: number;
  limiteMemoriaMb: number;
  limiteChamadasIa: number;
  custoMaximoReais: number;
  modelosPermitidos: string[];
};

type Relatorio = {
  statusSessao: string;
  avisoHonestidade: string;
  quantidadeNegociacoesSimuladas: number;
  estrategiasAvaliadas: Record<string, number>;
  objecoesMaisFrequentes: Array<{ objecao: string; ocorrencias: number }>;
  principaisErros: Array<{ id: string; motivo: string }>;
  comparacaoVersaoAnterior?: {
    avisoMetodologico: string;
    baselineFixo: { total: number; aprovadas: number; pontuacaoMedia: number; repeticoes: number };
    adaptativo: { total: number; aprovadas: number; pontuacaoMedia: number; repeticoes: number };
  } | null;
  consumoRecursos: { memoriaRssMb: number; cpusHost: number; concorrenciaUsada: number };
  usoApis: { chamadasIaExecutadas: number; custoRealReais: number; custoMaximoPermitidoReais: number };
  conversasCompletas: Array<{
    id: string;
    personalidade: string;
    estrategiaPrincipal: string;
    turnos: Array<{ cliente: string; consultor: string; estrategia: string; objecaoDetectada: string | null }>;
    avaliacao: { pontuacaoFinal: number; aprovada: boolean };
  }>;
};

export default function PaginaTreinamentoNoturno() {
  const [status, setStatus] = useState("ocioso");
  const [config, setConfig] = useState<Config>({
    habilitado: false,
    horarioInicio: "23:00",
    horarioFim: "06:00",
    quantidadeClientes: 200,
    concorrencia: 1,
    limiteCpuPct: 60,
    limiteMemoriaMb: 512,
    limiteChamadasIa: 0,
    custoMaximoReais: 0,
    modelosPermitidos: ["deterministico", "gemini-3.5-flash-lite"],
  });
  const [relatorio, setRelatorio] = useState<Relatorio | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  function carregar() {
    fetch("/api/inteligencia-comercial/treinamento")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.estado) {
          setStatus(d.estado.status || "ocioso");
          if (d.estado.config) setConfig(d.estado.config);
        }
        if (d?.relatorio) setRelatorio(d.relatorio);
      })
      .catch(() => {});
  }

  useEffect(() => { carregar(); }, []);

  async function acionar(acao: string, extra: Record<string, unknown> = {}) {
    setMsg(null);
    const r = await fetch("/api/inteligencia-comercial/treinamento", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ acao, ...extra }),
    });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d?.estado) {
      setStatus(d.estado.status);
      setMsg(`Ação '${acao}' salva com sucesso.`);
    } else {
      setMsg(d?.erro || "Falha ao executar ação.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-morno/40 bg-morno/10 p-3 text-[12px] text-texto2 flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 text-morno shrink-0" />
        Isolamento total garantido: bloqueia WhatsApp real, Allana real e Supabase de produção. Custo padrão R$ 0, concorrência 1 (otimizado para i3-3220 / 8 GB RAM).
      </div>

      <section className="rounded-2xl border border-fio bg-sup p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[14px] font-semibold text-texto">Configuração do Treinamento Noturno</h2>
          <span className="rounded-full border border-fio bg-sup2 px-3 py-0.5 font-mono text-[11px] text-texto2">
            status: {status}
          </span>
        </div>

        <label className="flex items-center gap-2 text-[12px] text-texto cursor-pointer">
          <input
            type="checkbox"
            checked={config.habilitado}
            onChange={(e) => setConfig({ ...config, habilitado: e.target.checked })}
          />
          Habilitar execução noturna automática (somente quando ativado pelo Ryan)
        </label>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px]">
          <label className="space-y-1">
            <span className="text-texto3">Início</span>
            <input type="time" value={config.horarioInicio} onChange={(e) => setConfig({ ...config, horarioInicio: e.target.value })} className="h-9 w-full rounded-lg border border-fio bg-sup2 px-2 text-texto" />
          </label>
          <label className="space-y-1">
            <span className="text-texto3">Encerramento</span>
            <input type="time" value={config.horarioFim} onChange={(e) => setConfig({ ...config, horarioFim: e.target.value })} className="h-9 w-full rounded-lg border border-fio bg-sup2 px-2 text-texto" />
          </label>
          <label className="space-y-1">
            <span className="text-texto3">Clientes sintéticos</span>
            <input type="number" min={1} max={500} value={config.quantidadeClientes} onChange={(e) => setConfig({ ...config, quantidadeClientes: Number(e.target.value) })} className="h-9 w-full rounded-lg border border-fio bg-sup2 px-2 text-texto" />
          </label>
          <label className="space-y-1">
            <span className="text-texto3">Concorrência</span>
            <input type="number" min={1} max={2} value={config.concorrencia} onChange={(e) => setConfig({ ...config, concorrencia: Number(e.target.value) })} className="h-9 w-full rounded-lg border border-fio bg-sup2 px-2 text-texto" />
          </label>
          <label className="space-y-1">
            <span className="text-texto3">Limite CPU (%)</span>
            <input type="number" min={10} max={90} value={config.limiteCpuPct} onChange={(e) => setConfig({ ...config, limiteCpuPct: Number(e.target.value) })} className="h-9 w-full rounded-lg border border-fio bg-sup2 px-2 text-texto" />
          </label>
          <label className="space-y-1">
            <span className="text-texto3">Limite RAM (MB)</span>
            <input type="number" min={128} max={2048} value={config.limiteMemoriaMb} onChange={(e) => setConfig({ ...config, limiteMemoriaMb: Number(e.target.value) })} className="h-9 w-full rounded-lg border border-fio bg-sup2 px-2 text-texto" />
          </label>
          <label className="space-y-1">
            <span className="text-texto3">Limite chamadas IA</span>
            <input type="number" min={0} value={config.limiteChamadasIa} onChange={(e) => setConfig({ ...config, limiteChamadasIa: Number(e.target.value) })} className="h-9 w-full rounded-lg border border-fio bg-sup2 px-2 text-texto" />
          </label>
          <label className="space-y-1">
            <span className="text-texto3">Limite financeiro (R$)</span>
            <input type="number" min={0} step="0.01" value={config.custoMaximoReais} onChange={(e) => setConfig({ ...config, custoMaximoReais: Number(e.target.value) })} className="h-9 w-full rounded-lg border border-fio bg-sup2 px-2 text-texto" />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => acionar("salvar_config", { config })} className="h-9 rounded-lg bg-jade px-4 text-[12px] font-medium text-white cursor-pointer">
            Salvar configuração
          </button>
          <button type="button" onClick={() => acionar("pausar")} className="h-9 rounded-lg border border-fio bg-sup2 px-3 text-[12px] text-texto flex items-center gap-1.5 cursor-pointer">
            <Pause className="h-3.5 w-3.5" /> Pausar
          </button>
          <button type="button" onClick={() => acionar("continuar")} className="h-9 rounded-lg border border-fio bg-sup2 px-3 text-[12px] text-texto flex items-center gap-1.5 cursor-pointer">
            <Play className="h-3.5 w-3.5" /> Continuar
          </button>
          <button type="button" onClick={() => acionar("interromper")} className="h-9 rounded-lg border border-erro/40 bg-erro/10 px-3 text-[12px] text-erro flex items-center gap-1.5 cursor-pointer">
            <Square className="h-3.5 w-3.5" /> Interromper imediatamente
          </button>
        </div>
        {msg && <p className="text-[12px] text-jade">{msg}</p>}
      </section>

      {relatorio && (
        <section className="rounded-2xl border border-fio bg-sup p-4 space-y-4">
          <div>
            <h2 className="text-[14px] font-semibold text-texto">Relatório Matinal (Última Sessão)</h2>
            <p className="text-[11px] text-texto3">{relatorio.avisoHonestidade}</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[12px]">
            <div className="rounded-xl border border-fio bg-sup2/60 p-3">
              <div className="text-texto3 text-[11px]">Simuladas</div>
              <div className="text-[18px] font-semibold text-texto">{relatorio.quantidadeNegociacoesSimuladas}</div>
            </div>
            <div className="rounded-xl border border-fio bg-sup2/60 p-3">
              <div className="text-texto3 text-[11px]">Erros/bloqueios</div>
              <div className="text-[18px] font-semibold text-texto">{relatorio.principaisErros.length}</div>
            </div>
            <div className="rounded-xl border border-fio bg-sup2/60 p-3">
              <div className="text-texto3 text-[11px]">RAM RSS</div>
              <div className="text-[18px] font-semibold text-texto">{relatorio.consumoRecursos.memoriaRssMb} MB</div>
            </div>
            <div className="rounded-xl border border-fio bg-sup2/60 p-3">
              <div className="text-texto3 text-[11px]">Custo API</div>
              <div className="text-[18px] font-semibold text-jade">R$ {relatorio.usoApis.custoRealReais.toFixed(2)}</div>
            </div>
          </div>

          {relatorio.comparacaoVersaoAnterior && (
            <div className="rounded-xl border border-fio bg-sup2/40 p-3 text-[12px] text-texto2">
              <strong className="text-texto">Comparação em 30 cenários inéditos:</strong>{" "}
              Baseline fixo (média {relatorio.comparacaoVersaoAnterior.baselineFixo.pontuacaoMedia}, repetições {relatorio.comparacaoVersaoAnterior.baselineFixo.repeticoes}) vs{" "}
              Adaptativo (média {relatorio.comparacaoVersaoAnterior.adaptativo.pontuacaoMedia}, repetições {relatorio.comparacaoVersaoAnterior.adaptativo.repeticoes}).
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-[13px] font-semibold text-texto">Conversas sintéticas para revisão (amostra de 10)</h3>
            {relatorio.conversasCompletas.slice(0, 10).map((c) => (
              <details key={c.id} className="rounded-xl border border-fio bg-sup2/40 px-3 py-2 text-[12px]">
                <summary className="cursor-pointer flex justify-between text-texto">
                  <span>{c.id} · {c.personalidade} · {c.estrategiaPrincipal}</span>
                  <span className="font-mono text-jade">{c.avaliacao.pontuacaoFinal} pts</span>
                </summary>
                <div className="mt-2 space-y-1.5 border-t border-fio pt-2">
                  {c.turnos.map((t, idx) => (
                    <div key={idx} className="space-y-0.5">
                      <p className="text-texto2"><strong>Cliente:</strong> {t.cliente}</p>
                      <p className="text-texto"><strong>Vez ({t.estrategia}):</strong> {t.consultor}</p>
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
