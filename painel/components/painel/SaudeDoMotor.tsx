import { Activity } from "lucide-react";
import type { SaudeDoMotor as Estado } from "@/lib/dados";

const aparencias = {
  ligado: { rotulo: "Sinal recente", tom: "ok" },
  reconectando: { rotulo: "Reconectando", tom: "atencao" },
  erro: { rotulo: "Com erro", tom: "erro" },
  offline: { rotulo: "Sem sinal recente", tom: "atencao" },
};
const servicosConhecidos: Record<string, string> = {
  ollama: "Ollama", groq: "Groq", supabase: "Supabase", openrouter: "OpenRouter",
};
const situacoes: Record<string, { rotulo: string; tom: string }> = {
  ok: { rotulo: "Respondendo", tom: "ok" },
  instavel: { rotulo: "Instável", tom: "atencao" },
  aberto: { rotulo: "Circuito aberto", tom: "erro" },
};
export const semTelemetria = { rotulo: "Sem telemetria", tom: "neutro" };

export function sinaisDoMotor(estado: Estado) {
  const segundos = estado.desdeMs === null ? null : Math.max(0, Math.round(estado.desdeMs / 1000));
  const temSinal = estado.tabelaPronta && segundos !== null && Number.isFinite(segundos);
  const atual = temSinal && estado.estado !== "offline";
  const motor = atual || (estado.tabelaPronta && estado.estado === "offline")
    ? aparencias[estado.estado] ?? semTelemetria
    : semTelemetria;
  const servicos = atual ? Object.entries(estado.servicos).map(([id, situacao]) => ({
    id,
    nome: servicosConhecidos[id] ?? id,
    ...(situacoes[situacao] ?? semTelemetria),
  })) : [];
  return { motor, servicos, desde: atual ? segundos : null, detalhe: atual ? estado.detalhe : null };
}

export function SaudeDoMotor({ estado }: { estado: Estado }) {
  const { motor, servicos, desde, detalhe } = sinaisDoMotor(estado);

  return (
    <section className="vez-surface vez-overview-panel vez-monitor" aria-label="Saúde do motor">
      <header className="vez-surface-head">
        <div>
          <h2><Activity size={16} aria-hidden="true" /> Saúde do motor</h2>
          <p>{desde !== null ? `Sinal registrado há ${desde} s.` : "Sem batimento atual para verificar as dependências."}</p>
        </div>
      </header>
      <dl>
        {[{ nome: "Motor", ...motor }, ...servicos].map(({ nome, tom, rotulo }) => (
          <div key={nome}><dt>{nome}</dt><dd><i className="vez-dot" data-tom={tom} aria-hidden="true" />{rotulo}</dd></div>
        ))}
      </dl>
      {detalhe && <p className="vez-monitor-note">{detalhe}</p>}
    </section>
  );
}
