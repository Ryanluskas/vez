import { Building2, Cpu, ShieldCheck, Smartphone, UserRound } from "lucide-react";
import { SeletorTema } from "@/components/premium/Tema";
import { LinkDiscreto } from "@/components/premium/Primitivos";
import type { ConfigIAPainel } from "@/lib/dados";

export function PainelAjustesApple({ usuarioEmail, configIA }: {
  usuarioEmail: string;
  configIA: ConfigIAPainel;
}) {
  return (
    <div className="vez-settings-layout">
      <nav className="vez-settings-index" aria-label="Seções de ajustes">
        <a href="#aparencia">Aparência</a>
        <a href="#conta-equipe">Conta e organização</a>
        <a href="#operacao">Operação</a>
      </nav>

      <div className="vez-settings-groups">
        <section id="aparencia" className="vez-surface vez-settings-group" aria-labelledby="titulo-aparencia">
          <header><h2 id="titulo-aparencia">Aparência</h2><p>Preferências deste navegador.</p></header>
          <div className="vez-settings-row">
            <div><h3>Tema do painel</h3><p>Alterne entre superfícies claras e escuras.</p></div>
            <SeletorTema />
          </div>
        </section>

        <section id="conta-equipe" className="vez-surface vez-settings-group" aria-labelledby="titulo-conta-equipe">
          <header><h2 id="titulo-conta-equipe">Conta e organização</h2><p>Informações usadas nesta sessão.</p></header>
          <div className="vez-settings-row">
            <Building2 size={19} aria-hidden="true" />
            <div><h3>Organização</h3><p>CapitalCred Consultoria Financeira</p></div>
          </div>
          <div className="vez-settings-row">
            <UserRound size={19} aria-hidden="true" />
            <div><h3>Conta conectada</h3><p>{usuarioEmail || "E-mail indisponível"}</p></div>
            <LinkDiscreto href="/conta">Abrir conta</LinkDiscreto>
          </div>
        </section>

        <section id="operacao" className="vez-surface vez-settings-group" aria-labelledby="titulo-operacao">
          <header><h2 id="titulo-operacao">Operação</h2><p>Acessos aos controles e à configuração do atendimento.</p></header>
          <div className="vez-settings-row">
            <Cpu size={19} aria-hidden="true" />
            <div><h3>{configIA.id ? "Modelo principal configurado" : "Modelo padrão exibido no painel"}</h3><p>{configIA.provedor_primario} · {configIA.modelo_primario}</p></div>
            <LinkDiscreto href="/ia">Modelos de IA</LinkDiscreto>
          </div>
          <div className="vez-settings-row">
            <Smartphone size={19} aria-hidden="true" />
            <div><h3>WhatsApp</h3><p>Gerencie os números e os gateways de atendimento.</p></div>
            <LinkDiscreto href="/conexao">Abrir conexões</LinkDiscreto>
          </div>
          <div className="vez-settings-row">
            <ShieldCheck size={19} aria-hidden="true" />
            <div><h3>Follow-ups</h3><p>Revise as sugestões de retorno na fila de aprovação.</p></div>
            <LinkDiscreto href="/followups">Revisar sugestões</LinkDiscreto>
          </div>
        </section>
      </div>
    </div>
  );
}
