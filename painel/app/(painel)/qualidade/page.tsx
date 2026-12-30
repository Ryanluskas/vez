"use client";

import { useEffect, useState } from "react";
import { ShieldAlert, FlaskConical } from "lucide-react";

const ACHADOS_DEMO = [
  {
    id: "qa-1",
    categoria: "linguagem_inadequada",
    gravidade: "alta",
    mensagemOrigem: "Oi",
    respostaEnviada: "Oi Cliente, tudo bem?",
    motivo: "Uso de vocativo genérico proibido ('Cliente').",
    sugestaoMelhoria: "Omitir vocativo quando o nome não estiver confirmado.",
  },
  {
    id: "qa-2",
    categoria: "documento_repetido",
    gravidade: "alta",
    mensagemOrigem: "Já mandei meu extrato ontem.",
    respostaEnviada: "Me manda seu extrato de empréstimos.",
    motivo: "Documento solicitado novamente mesmo já recebido.",
    sugestaoMelhoria: "Checar checklist dinâmica antes de pedir novamente.",
  },
];

export default function PaginaQualidade() {
  const [regressoes, setRegressoes] = useState<Array<{ id: string; categoria: string; entradaCliente: string }>>([]);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/qualidade")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.regressoes) setRegressoes(d.regressoes); })
      .catch(() => {});
  }, []);

  async function criarTeste(item: (typeof ACHADOS_DEMO)[number]) {
    const res = await fetch("/api/qualidade", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        categoria: item.categoria,
        entradaCliente: item.mensagemOrigem,
        evitarPadrao: item.motivo,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setRegressoes((r) => [data.regressao, ...r]);
      setMsg("Teste de regressão criado (aguardando validação no Laboratório).");
    }
  }

  return (
    <div className="vez-page space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-jade">Controle Independente</span>
          <h1 className="font-display text-[22px] font-semibold text-texto">Auditoria de Qualidade</h1>
          <p className="text-[13px] text-texto2">
            Monitora 12 categorias de falha sem alterar regras críticas em produção automaticamente.
          </p>
        </div>
        <span className="rounded-full border border-morno/40 bg-morno/10 px-3 py-1 text-[11px] text-morno">
          Exemplos fictícios + regressões salvas localmente
        </span>
      </div>

      {msg && <p className="text-[12px] text-jade">{msg}</p>}

      <div className="space-y-3">
        {ACHADOS_DEMO.map((a) => (
          <article key={a.id} className="rounded-2xl border border-fio bg-sup p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-morno" />
                <strong className="text-[13px] text-texto">{a.categoria}</strong>
                <span className="rounded-md bg-erro/15 px-2 py-0.5 font-mono text-[10px] text-erro">{a.gravidade}</span>
              </div>
              <button
                type="button"
                onClick={() => criarTeste(a)}
                className="h-8 rounded-lg border border-fio bg-sup2 px-3 text-[11px] text-texto hover:border-jade flex items-center gap-1.5 cursor-pointer"
              >
                <FlaskConical className="h-3.5 w-3.5 text-jade" />
                Gerar teste de regressão
              </button>
            </div>
            <p className="text-[12px] text-texto2"><strong>Entrada:</strong> “{a.mensagemOrigem}”</p>
            <p className="text-[12px] text-texto2"><strong>Resposta:</strong> “{a.respostaEnviada}”</p>
            <p className="text-[12px] text-texto3"><strong>Motivo:</strong> {a.motivo} · <strong>Sugestão:</strong> {a.sugestaoMelhoria}</p>
          </article>
        ))}
      </div>

      {regressoes.length > 0 && (
        <section className="rounded-2xl border border-fio bg-sup p-4 space-y-2">
          <h2 className="text-[14px] font-semibold text-texto">Regressões enviadas para o Laboratório ({regressoes.length})</h2>
          <ul className="divide-y divide-fio text-[12px]">
            {regressoes.map((r) => (
              <li key={r.id} className="py-2 text-texto2">
                <strong className="text-texto">{r.categoria}</strong> — “{r.entradaCliente}”
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
