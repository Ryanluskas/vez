import Link from "next/link";
import { ArrowRight, ClipboardList } from "lucide-react";
import { CabecalhoPagina, EstadoVazio } from "@/components/premium/Primitivos";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { operarCrm } from "@/lib/operacao/acoes";
import { ETAPAS, type DocumentoCrm, type EventoCrm, type MensagemCrm, type Operacao } from "@/lib/operacao/dados";
import { DetalheOperacao, FormOperacao } from "./DetalheOperacao";
import "./operacao.css";

const rotas = {
  simulacoes: { href: "/simulacoes", titulo: "Simulações", descricao: "Acompanhe os pedidos, confira o retorno da Allana e valide as propostas." },
  documentos: { href: "/documentacao", titulo: "Documentação", descricao: "Receba e confira os documentos por operação." },
  crm: { href: "/clientes-para-crm", titulo: "Clientes para o CRM", descricao: "Prepare e confira os dossiês para cadastramento no CoreSys." },
};

const etapasDocumento = ["aguardando_documentos", "documentacao_incompleta", "aguardando_conferencia", "pronto_crm", "encaminhado_crm", "finalizado"];
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function PainelOperacao({ area, parametros }: {
  area: keyof typeof rotas; parametros: Promise<{ pedido?: string; conversa?: string }>;
}) {
  const { pedido, conversa } = await parametros;
  const rota = rotas[area];
  const supabase = await criarClienteServidor();
  let consulta = supabase.from("allana_solicitacoes").select("request_id,nome,cliente_id,convenio,status,req_allana,data_solicitacao");
  if (area === "documentos") consulta = consulta.in("status", etapasDocumento);
  const { data: lista, error } = await consulta.order("data_solicitacao", { ascending: false }).limit(100);
  const selecionado = pedido && uuid.test(pedido) ? pedido : lista?.[0]?.request_id;
  const { data: registro } = selecionado ? await supabase.from("allana_solicitacoes").select("*").eq("request_id", selecionado).maybeSingle() : { data: null };
  const operacao = registro as Operacao | null;
  const [mensagens, docs, historico] = operacao ? await Promise.all([
    supabase.from("mensagens").select("id,direcao,texto,criado_em").eq("id_conversa", operacao.conversa_id).order("criado_em", { ascending: false }).limit(150),
    supabase.from("allana_documentos").select("id,tipo,nome,status").eq("request_id", operacao.request_id),
    supabase.from("allana_historico").select("id,atual,em,versao,motivo").eq("request_id", operacao.request_id).order("id", { ascending: false }).limit(60),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];
  const { data: conversaCadastro } = area === "simulacoes" && conversa && uuid.test(conversa)
    ? await supabase.from("conversas").select("id,nome,telefone").eq("id", conversa).maybeSingle() : { data: null };
  const { data: autorizacoes } = conversaCadastro ? await supabase.from("mensagens").select("id,texto").eq("id_conversa", conversaCadastro.id)
    .eq("direcao", "recebida").order("criado_em", { ascending: false }).limit(80) : { data: [] };

  const prontasParaConferencia = (lista ?? []).filter(
    (item) => item.status === "aguardando_conferencia" || item.status === "pronto_crm"
  );

  return <div className="vez-page allana-pagina">
    <CabecalhoPagina titulo={rota.titulo} descricao={rota.descricao} acoes={<nav className="allana-acoes" aria-label="Centrais da operação">
      {Object.values(rotas).filter((item) => item !== rota).map((item) => <Link className="vez-button" href={item.href} key={item.href}>{item.titulo}</Link>)}
    </nav>} />
    {prontasParaConferencia.length > 0 && (
      <div className="rounded-xl border border-jade/40 bg-jade/10 px-4 py-3 text-[13px] text-texto flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="font-semibold text-jade">Nova proposta pronta para conferência.</strong>{" "}
          {prontasParaConferencia.length} operaç{prontasParaConferencia.length === 1 ? "ão aguarda" : "ões aguardam"} revisão antes do envio ao CoreSys CRM.
        </span>
        <Link className="vez-button" href={`/clientes-para-crm?pedido=${prontasParaConferencia[0].request_id}`}>
          Abrir conferência <ArrowRight size={14} />
        </Link>
      </div>
    )}
    {error && <EstadoVazio icone={ClipboardList} titulo="Central indisponível" descricao="Confira a configuração da fila de simulações." />}
    {!error && area === "simulacoes" && <section className="vez-surface allana-secao">
      <h2>Nova solicitação</h2>
      {conversaCadastro ? <FormOperacao executar={operarCrm} acao="criar" botao="Preparar solicitação">
        <input type="hidden" name="conversa" value={conversaCadastro.id} />
        <div className="allana-campos">
          <label>Nome completo<input name="nome" defaultValue={conversaCadastro.nome ?? ""} required maxLength={160} /></label>
          <label>CPF<input name="cpf" inputMode="numeric" required maxLength={14} /></label>
          <label>Cidade<input name="cidade" required maxLength={100} /></label>
          <label>Convênio<input name="convenio" required maxLength={100} /></label>
          <label>Mensagem de autorização<select name="mensagem" required defaultValue=""><option value="" disabled>Selecione uma resposta</option>
            {(autorizacoes ?? []).map((m) => <option value={m.id} key={m.id}>{m.texto.slice(0, 120)}</option>)}</select></label>
        </div>
        <label className="allana-check"><input type="checkbox" name="checado" required />Conferi identidade e autorização para simular</label>
      </FormOperacao> : <Link className="vez-button" href="/conversas">Selecionar atendimento <ArrowRight size={15} /></Link>}
    </section>}
    {!error && <div className="allana-layout">
      <section className="vez-surface allana-secao allana-lista"><h2>Operações</h2>
        {lista?.length ? <ul>{lista.map((item) => <li key={item.request_id}><Link href={`${rota.href}?pedido=${item.request_id}`} aria-current={item.request_id === selecionado ? "true" : undefined}>
          <strong>{item.nome}</strong><small>{item.convenio} · {item.req_allana ?? item.cliente_id}</small><span className="allana-etapa" data-etapa={item.status}>{ETAPAS[item.status]}</span>
        </Link></li>)}</ul> : <p>Nenhuma operação nesta central.</p>}
      </section>
      {operacao && <DetalheOperacao operacao={operacao} executar={operarCrm}
        mensagens={(mensagens.data ?? []) as MensagemCrm[]} documentos={(docs.data ?? []) as DocumentoCrm[]} historico={(historico.data ?? []) as EventoCrm[]} />}
    </div>}
  </div>;
}
