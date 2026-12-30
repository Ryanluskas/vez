"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MessageSquareHeart } from "lucide-react";

const CLASSES_RYAN = [
  ["excelente", "Excelente"],
  ["boa", "Boa"],
  ["fraca", "Fraca"],
  ["robotica", "Robótica"],
  ["incorreta", "Incorreta"],
  ["perdeu_oportunidade", "Perdeu oportunidade"],
  ["precisou_intervencao", "Precisou de intervenção"],
] as const;

type Avaliacao = {
  id: string;
  idConversa: string;
  classificacao: string;
  exemploPositivo: boolean;
  contextoAnonimizado: string;
  respostaVezAnonimizada: string;
  respostaRyanAnonimizada: string;
  criadoEm: string;
};

function ConteudoAvaliacao() {
  const params = useSearchParams();
  const [lista, setLista] = useState<Avaliacao[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState({
    idConversa: params.get("conversa") || "",
    classificacao: "robotica",
    exemploPositivo: true,
    mensagemCliente: "",
    respostaVez: "",
    respostaRyan: "",
    observacao: "",
  });

  function carregar() {
    fetch("/api/inteligencia-comercial/avaliacoes")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.avaliacoes) setLista(d.avaliacoes); })
      .catch(() => {});
  }

  useEffect(() => { carregar(); }, []);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const r = await fetch("/api/inteligencia-comercial/avaliacoes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(form),
    });
    const d = await r.json().catch(() => ({}));
    if (r.ok) {
      setMsg(
        d.sugestao
          ? "Avaliação salva e sugestão anonimizada enviada para Aprendizados Pendentes (sem alterar produção)."
          : "Avaliação salva."
      );
      setForm({ ...form, mensagemCliente: "", respostaVez: "", respostaRyan: "", observacao: "" });
      carregar();
    } else {
      setMsg(d?.erro || "Erro ao registrar avaliação.");
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={enviar} className="rounded-2xl border border-fio bg-sup p-4 space-y-3">
        <div className="flex items-center gap-2">
          <MessageSquareHeart className="h-4 w-4 text-jade" />
          <h2 className="text-[14px] font-semibold text-texto">Avaliar resposta do Vez após intervenção</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[12px]">
          <input value={form.idConversa} onChange={(e) => setForm({ ...form, idConversa: e.target.value })} placeholder="ID da conversa (opcional)" className="h-9 rounded-lg border border-fio bg-sup2 px-2.5 text-texto" />
          <select value={form.classificacao} onChange={(e) => setForm({ ...form, classificacao: e.target.value })} className="h-9 rounded-lg border border-fio bg-sup2 px-2 text-texto">
            {CLASSES_RYAN.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          </select>
        </div>

        <textarea required value={form.mensagemCliente} onChange={(e) => setForm({ ...form, mensagemCliente: e.target.value })} rows={2} placeholder="Mensagem do cliente (será anonimizada automaticamente)..." className="w-full rounded-lg border border-fio bg-sup2 p-2.5 text-[12px] text-texto" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <textarea value={form.respostaVez} onChange={(e) => setForm({ ...form, respostaVez: e.target.value })} rows={2} placeholder="Resposta anterior do Vez..." className="rounded-lg border border-fio bg-sup2 p-2.5 text-[12px] text-texto" />
          <textarea value={form.respostaRyan} onChange={(e) => setForm({ ...form, respostaRyan: e.target.value })} rows={2} placeholder="Sua resposta manual (Ryan)..." className="rounded-lg border border-fio bg-sup2 p-2.5 text-[12px] text-texto" />
        </div>
        <label className="flex items-center gap-2 text-[12px] text-texto cursor-pointer">
          <input type="checkbox" checked={form.exemploPositivo} onChange={(e) => setForm({ ...form, exemploPositivo: e.target.checked })} />
          Marcar minha resposta manual como exemplo positivo
        </label>
        <button type="submit" className="h-9 rounded-lg bg-jade px-4 text-[12px] font-medium text-white cursor-pointer">
          Salvar avaliação e gerar sugestão
        </button>
        {msg && <p className="text-[12px] text-jade">{msg}</p>}
      </form>

      <div className="space-y-2.5">
        {lista.map((a) => (
          <article key={a.id} className="rounded-2xl border border-fio bg-sup p-4 text-[12px] space-y-1">
            <div className="flex justify-between">
              <strong className="text-texto">{a.classificacao}</strong>
              {a.exemploPositivo && <span className="text-[10px] font-mono text-jade">exemplo positivo</span>}
            </div>
            <p className="text-texto2"><strong>Cliente:</strong> {a.contextoAnonimizado}</p>
            <p className="text-texto3"><strong>Vez:</strong> {a.respostaVezAnonimizada}</p>
            {a.respostaRyanAnonimizada && <p className="text-jade"><strong>Ryan:</strong> {a.respostaRyanAnonimizada}</p>}
          </article>
        ))}
      </div>
    </div>
  );
}

export default function PaginaAvaliacao() {
  return (
    <Suspense fallback={<p className="text-[12px] text-texto3">Carregando...</p>}>
      <ConteudoAvaliacao />
    </Suspense>
  );
}
