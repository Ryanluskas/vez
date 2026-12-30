import type { Metadata } from "next";
import Link from "next/link";
import { Activity, ArrowUpRight, ClipboardList, Inbox, MessageSquare, RotateCcw, Users, type LucideIcon } from "lucide-react";
import { conexoesDoUsuario, obterConfigIA, saudeDoMotor } from "@/lib/dados";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { sinaisDoMotor, semTelemetria } from "@/components/painel/SaudeDoMotor";
import { GraficoTrafego } from "@/components/painel/GraficoTrafego";
import { CabecalhoPagina, LinkDiscreto } from "@/components/premium/Primitivos";
import { NumeroAnimado } from "@/components/premium/NumeroAnimado";
import { dinheiroCentavos } from "@/lib/operacao/financeiro.mjs";

export const metadata: Metadata = {
  title: "Visão geral",
  description: "Conversas, fila e sinais da operação do Vez",
};

function Indicador({ href, icone: Icone, titulo, valor, detalhe, alerta = false }: {
  href: string; icone: LucideIcon; titulo: string; valor: number | null; detalhe: string; alerta?: boolean;
}) {
  return (
    <Link href={href} className="vez-kpi" data-alerta={alerta ? "" : undefined}>
      <span className="vez-kpi-label"><Icone size={17} strokeWidth={1.7} aria-hidden="true" />{titulo}</span>
      {valor === null ? <span className="vez-number" aria-label="Indisponível">—</span> : <NumeroAnimado valor={valor} />}
      <small>{valor === null ? "Leitura indisponível" : detalhe}</small>
      <ArrowUpRight className="vez-kpi-link" size={15} aria-hidden="true" />
    </Link>
  );
}

const nomesProvedores: Record<string, string> = {
  openrouter: "OpenRouter", openai: "OpenAI", gemini: "Gemini",
  claude: "Claude", groq: "Groq", ollama: "Ollama",
};

export default async function PaginaVisaoGeral() {
  const supabase = await criarClienteServidor();
  const contarConversas = () => supabase.from("conversas").select("id", { count: "exact", head: true });
  const contarMensagens = () => supabase.from("mensagens").select("id", { count: "exact", head: true });
  const [
    { count: conversas }, { count: emAndamento }, { count: assumidas },
    { count: quentes }, { count: mornas }, { count: frias },
    { count: pendencias }, { count: followups }, { count: recebidas }, { count: enviadas },
    motor, conexoes, configIA, { data: operacao },
  ] = await Promise.all([
    contarConversas(),
    contarConversas().eq("estagio", "aguardando_bot"),
    contarConversas().eq("so_voce", true),
    contarConversas().eq("qualificacao", "quente"),
    contarConversas().eq("qualificacao", "morna"),
    contarConversas().eq("qualificacao", "fria"),
    supabase.from("pendencias").select("id", { count: "exact", head: true }).eq("status", "aberta"),
    supabase.from("solicitacoes_followup").select("id", { count: "exact", head: true }).eq("status", "pendente"),
    contarMensagens().eq("direcao", "recebida"),
    contarMensagens().eq("direcao", "enviada"),
    saudeDoMotor(),
    conexoesDoUsuario(),
    obterConfigIA(),
    supabase.rpc("allana_indicadores"),
  ]);

  const qualificados = quentes !== null && mornas !== null ? quentes + mornas : null;
  const filaComPendencias = pendencias !== null && pendencias > 0;
  const sinais = sinaisDoMotor(motor);
  const router = sinais.servicos.find((servico) => servico.id === "openrouter");
  const ativas = conexoes.conexoes.filter((conexao) => conexao.ligado).length;
  const total = conexoes.conexoes.length;
  const leituras = [
    { nome: "Motor", ...sinais.motor },
    { nome: "WhatsApp", ...(conexoes.tabelaPronta ? {
      rotulo: total > 0 ? `${ativas} de ${total} ${total === 1 ? "conectada" : "conectadas"}` : "Sem conexões cadastradas", tom: ativas > 0 ? "ok" : "neutro",
    } : semTelemetria) },
    { ...(router ?? semTelemetria), nome: "OpenRouter" },
    { nome: "Fila do consultor", ...(pendencias === null ? semTelemetria : {
      rotulo: filaComPendencias ? `${pendencias} em aberto` : "Sem pendências", tom: filaComPendencias ? "atencao" : "neutro",
    }) },
  ];
  const classificacoes = [
    { nome: "Quentes", tom: "quente", total: quentes },
    { nome: "Mornos", tom: "morno", total: mornas },
    { nome: "Frios", tom: "frio", total: frias },
  ];
  const totalClassificados = quentes !== null && mornas !== null && frias !== null ? quentes + mornas + frias : 0;
  const provedor = configIA.provedor_primario;
  const modelo = configIA.modelo_primario;

  return (
    <div className="vez-page">
      <CabecalhoPagina titulo="Visão geral" descricao="Veja o que precisa de atenção e acompanhe o ritmo dos atendimentos."
        acoes={<Link href="/conversas" className="vez-button" data-variant="primario"><MessageSquare size={16} aria-hidden="true" /> Abrir conversas</Link>} />
      <section className="vez-surface vez-kpis" aria-label="Indicadores da operação">
        <Indicador href="/conversas" icone={MessageSquare} titulo="Conversas" valor={conversas}
          detalhe={emAndamento === null ? "Contatos registrados" : `${emAndamento} aguardam o Vez`} />
        <Indicador href="/clientes" icone={Users} titulo="Contatos qualificados" valor={qualificados} detalhe={`${quentes} quentes · ${mornas} mornos`} />
        <Indicador href="/fila" icone={Inbox} titulo="Fila do consultor" valor={pendencias}
          detalhe={assumidas === null ? "Pendências em aberto" : `${assumidas} ${assumidas === 1 ? "conversa" : "conversas"} com você`} alerta={filaComPendencias} />
        <Indicador href="/followups" icone={RotateCcw} titulo="Follow-ups" valor={followups}
          detalhe={followups ? "Sugestões para revisar" : "Sem sugestões pendentes"} />
      </section>

      {operacao && <section className="vez-surface vez-overview-panel">
        <header className="vez-surface-head"><div><h2>Simulações e CRM</h2><p>Registros da fila operacional.</p></div>
          <LinkDiscreto href="/simulacoes">Ver simulações</LinkDiscreto></header>
        <div className="vez-kpis">
          <Indicador href="/simulacoes" icone={ClipboardList} titulo="Solicitadas" valor={operacao.solicitadas} detalhe="Pedidos vinculados ao grupo" />
          <Indicador href="/simulacoes" icone={Inbox} titulo="Recebidas" valor={operacao.recebidas} detalhe={`${operacao.revisoes} em revisão`} />
          <Indicador href="/simulacoes" icone={MessageSquare} titulo="Apresentadas" valor={operacao.apresentadas} detalhe={`${operacao.confirmadas} confirmadas`} />
          <Indicador href="/documentacao" icone={Activity} titulo="Documentação pendente" valor={operacao.documentosPendentes} detalhe="Operações com etapa documental aberta" />
          <Indicador href="/clientes-para-crm" icone={Users} titulo="Prontas para CRM" valor={operacao.prontasCrm} detalhe="Dossiês conferidos" />
        </div>
        <p className="px-4 py-2 text-sm">PS potencial {dinheiroCentavos(operacao.psPotencial)} · PS confirmada {dinheiroCentavos(operacao.psConfirmada)} · Comissão confirmada {dinheiroCentavos(operacao.comissaoConfirmada) ?? "Pendente"}</p>
        {Array.isArray(operacao.porNumero) && operacao.porNumero.length > 0 && <details className="px-4 pb-4 text-sm">
          <summary>Simulações por número</summary><ul>{operacao.porNumero.map((n: { telefone: string; solicitadas: number; recebidas: number }) =>
            <li key={n.telefone}>{n.telefone} · {n.solicitadas} solicitadas · {n.recebidas} recebidas</li>)}</ul>
        </details>}
      </section>}

      <div className="vez-overview-grid">
        <section className="vez-surface vez-overview-panel vez-traffic">
          <header className="vez-surface-head">
            <div><h2>Tráfego de mensagens</h2><p>Totais registrados no painel, por direção.</p></div>
            <LinkDiscreto href="/conversas">Ver conversas</LinkDiscreto>
          </header>
          <GraficoTrafego totalRecebidas={recebidas} totalEnviadas={enviadas} />
        </section>

        <section className="vez-surface vez-overview-panel vez-monitor">
          <header className="vez-surface-head">
            <div><h2><Activity size={16} aria-hidden="true" /> Monitoramento</h2><p>Últimos sinais disponíveis.</p></div>
            <LinkDiscreto href="/atividade">Ver atividade</LinkDiscreto>
          </header>
          <dl>
            {leituras.map((item) => (
              <div key={item.nome}>
                <dt>{item.nome}</dt>
                <dd><i className="vez-dot" data-tom={item.tom} aria-hidden="true" />{item.rotulo}</dd>
              </div>
            ))}
          </dl>
          {sinais.detalhe && <p className="vez-monitor-note">{sinais.detalhe}</p>}
          <footer className="vez-monitor-footer">
            <LinkDiscreto href="/conexao">Conexões</LinkDiscreto>
            <LinkDiscreto href="/ia">Modelos de IA</LinkDiscreto>
          </footer>
        </section>
      </div>

      <section className="vez-surface vez-overview-panel vez-qualificacao">
        <header className="vez-surface-head">
          <div><h2>Termômetro comercial</h2><p>Classificação registrada nos contatos.</p></div>
          <LinkDiscreto href="/clientes">Base de contatos</LinkDiscreto>
        </header>
        {totalClassificados > 0 && (
          <div className="vez-qualificacao-bar" aria-hidden="true">
            {classificacoes.map(({ tom, total }) => total ? (
              <span key={tom} className="vez-class-dot" data-tom={tom} style={{ flexGrow: total }} />
            ) : null)}
          </div>
        )}
        <table>
          <thead><tr><th scope="col">Classificação</th><th scope="col">Contatos</th></tr></thead>
          <tbody>
            {classificacoes.map(({ nome, tom, total }) => (
              <tr key={tom}>
                <th scope="row"><span><i className="vez-class-dot" data-tom={tom} aria-hidden="true" />{nome}</span></th>
                <td className="num">{total ?? <span aria-label="Indisponível">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <div className="vez-modelo">
        <span>{configIA.id ? "Modelo configurado" : "Modelo padrão do painel"}</span>
        <Link href="/ia">{nomesProvedores[provedor] ?? provedor} · {modelo}</Link>
      </div>
    </div>
  );
}
