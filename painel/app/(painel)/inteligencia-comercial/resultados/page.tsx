"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ClipboardCheck } from "lucide-react";

const RESULTADOS = [
  ["venda_concluida", "Venda concluída"],
  ["em_andamento", "Em andamento"],
  ["cliente_desistiu", "Cliente desistiu"],
  ["cliente_nao_respondeu", "Cliente não respondeu"],
  ["banco_recusou", "Banco recusou"],
  ["politica_credito", "Política de crédito"],
  ["documentacao_insuficiente", "Documentação insuficiente"],
  ["fechou_concorrente", "Cliente fechou com concorrente"],
  ["problema_operacional", "Problema operacional"],
  ["condicoes_inadequadas", "Condições financeiras inadequadas"],
  ["erro_atendimento_vez", "Erro de atendimento do VEZ"],
  ["motivo_desconhecido", "Motivo desconhecido"],
  ["outro_personalizado", "Outro motivo personalizado"],
];

const QUALIDADES = [
  ["excelente", "Atendimento excelente"],
  ["adequado", "Atendimento adequado"],
  ["melhoravel", "Atendimento melhorável"],
  ["incorreto", "Atendimento incorreto"],
  ["sem_avaliacao", "Sem avaliação"],
];

const RESPONSABILIDADES = [
  ["vez", "VEZ"],
  ["cliente", "Cliente"],
  ["banco_politica", "Banco / Política"],
  ["concorrencia", "Concorrência"],
  ["operacional", "Operacional"],
  ["indefinida", "Indefinida"],
];

type Registro = {
  id: string;
  idConversa: string;
  resultado: string;
  qualidade: string;
  responsabilidade: string;
  observacaoLivre?: string;
  aprendizadoGerado?: boolean;
  criadoEm: string;
};

export default function PaginaResultadosComerciais() {
  const [lista, setLista] = useState<Registro[]>([]);
  const [idConversa, setIdConversa] = useState("");
  const [resultado, setResultado] = useState("em_andamento");
  const [qualidade, setQualidade] = useState("sem_avaliacao");
  const [responsabilidade, setResponsabilidade] = useState("indefinida");
  const [motivoPersonalizado, setMotivoPersonalizado] = useState("");
  const [observacaoLivre, setObservacaoLivre] = useState("");
  const [respostaAlternativaRyan, setRespostaAlternativaRyan] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);

  const carregar = () => {
    fetch("/api/inteligencia-comercial/resultados")
      .then((r) => r.json())
      .then((d) => setLista(d.resultados || []))
      .catch(() => {});
  };

  useEffect(carregar, []);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    const resp = await fetch("/api/inteligencia-comercial/resultados", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idConversa: idConversa.trim() || "registro_manual",
        resultado,
        qualidade,
        responsabilidade,
        motivoPersonalizado,
        observacaoLivre,
        respostaAlternativaRyan,
      }),
    });
    if (!resp.ok) {
      setAviso("Erro ao registrar resultado.");
      return;
    }
    const data = await resp.json();
    setIdConversa("");
    setObservacaoLivre("");
    setRespostaAlternativaRyan("");
    setMotivoPersonalizado("");
    setAviso(
      data.sugestao
        ? "Resultado salvo e sugestão enviada para Aprendizados Pendentes (sem alterar produção automaticamente)."
        : "Resultado salvo! Nenhum aprendizado negativo gerado para o VEZ."
    );
    carregar();
  }

  return (
    <div className="space-y-5">
      <form onSubmit={salvar} className="rounded-2xl border border-fio bg-sup p-4 space-y-3">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-jade" />
          <h2 className="text-[14px] font-semibold text-texto">
            Registrar Resultado Comercial (3 Dimensões Independentes)
          </h2>
        </div>
        <p className="text-[12px] text-texto2">
          Venda perdida não gera penalidade automática ao VEZ, e venda concluída não dispensa revisão se a qualidade foi ruim.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="space-y-1 text-[12px] text-texto2">
            <span>ID da conversa</span>
            <input
              value={idConversa}
              onChange={(e) => setIdConversa(e.target.value)}
              placeholder="ex.: conv_maria_01"
              className="w-full rounded-lg border border-fio bg-sup2 px-3 py-1.5 text-[12px] text-texto"
            />
          </label>
          <label className="space-y-1 text-[12px] text-texto2">
            <span>1. Resultado comercial</span>
            <select value={resultado} onChange={(e) => setResultado(e.target.value)} className="w-full rounded-lg border border-fio bg-sup2 px-3 py-1.5 text-[12px] text-texto">
              {RESULTADOS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-[12px] text-texto2">
            <span>2. Qualidade do atendimento</span>
            <select value={qualidade} onChange={(e) => setQualidade(e.target.value)} className="w-full rounded-lg border border-fio bg-sup2 px-3 py-1.5 text-[12px] text-texto">
              {QUALIDADES.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-[12px] text-texto2">
            <span>3. Responsabilidade</span>
            <select value={responsabilidade} onChange={(e) => setResponsabilidade(e.target.value)} className="w-full rounded-lg border border-fio bg-sup2 px-3 py-1.5 text-[12px] text-texto">
              {RESPONSABILIDADES.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
            </select>
          </label>
        </div>

        {resultado === "outro_personalizado" && (
          <input
            value={motivoPersonalizado}
            onChange={(e) => setMotivoPersonalizado(e.target.value)}
            placeholder="Descreva o motivo personalizado..."
            className="w-full rounded-lg border border-fio bg-sup2 px-3 py-1.5 text-[12px] text-texto"
          />
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea
            value={observacaoLivre}
            onChange={(e) => setObservacaoLivre(e.target.value)}
            placeholder="Observação livre do Ryan (sem CPF/telefone)..."
            rows={2}
            className="w-full rounded-lg border border-fio bg-sup2 px-3 py-2 text-[12px] text-texto"
          />
          <textarea
            value={respostaAlternativaRyan}
            onChange={(e) => setRespostaAlternativaRyan(e.target.value)}
            placeholder="Alternativa de resposta sugerida pelo Ryan (opcional)..."
            rows={2}
            className="w-full rounded-lg border border-fio bg-sup2 px-3 py-2 text-[12px] text-texto"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="rounded-lg bg-jade px-4 py-1.5 text-[12px] font-semibold text-fundo hover:opacity-90">
            Salvar avaliação
          </button>
          {aviso && (
            <span className="flex items-center gap-1.5 text-[12px] text-jade">
              <CheckCircle2 className="h-3.5 w-3.5" /> {aviso}
            </span>
          )}
        </div>
      </form>

      <section className="rounded-2xl border border-fio bg-sup p-4 space-y-2">
        <h3 className="text-[13px] font-semibold text-texto">Histórico registrado ({lista.length})</h3>
        {lista.length === 0 ? (
          <p className="text-[12px] text-texto3">Nenhum resultado comercial registrado manualmente ainda.</p>
        ) : (
          <div className="space-y-2">
            {lista.slice(0, 20).map((item) => (
              <div key={item.id} className="rounded-xl border border-fio bg-sup2/50 p-3 text-[12px] flex flex-wrap justify-between gap-2">
                <div>
                  <strong className="text-texto">{item.idConversa}</strong> · <span className="text-jade">{item.resultado}</span> · {item.qualidade} · resp: {item.responsabilidade}
                  {item.observacaoLivre && <div className="text-texto2 mt-0.5">{item.observacaoLivre}</div>}
                </div>
                <div className="text-[11px] font-mono text-texto3">
                  {item.aprendizadoGerado ? "gerou sugestão" : "sem penalidade"}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
