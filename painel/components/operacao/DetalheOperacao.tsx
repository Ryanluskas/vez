"use client";

import { useActionState, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Clipboard, Download, FileCheck2 } from "lucide-react";
import { compararAlternativas } from "@/lib/operacao/allana.mjs";
import { CAMPOS_CORRENTISTA, checklistCrm } from "@/lib/operacao/dossie.mjs";
import { dinheiroCentavos } from "@/lib/operacao/financeiro.mjs";
import { ETAPAS, ROTULOS_DOCUMENTOS, STATUS_DOCUMENTOS, type AcaoCrm, type DocumentoCrm, type EventoCrm, type MensagemCrm, type Operacao } from "@/lib/operacao/dados";

const dinheiro = (n: number | null | undefined) => dinheiroCentavos(n) ?? "Pendente";
const data = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

export function FormOperacao({ executar, acao, operacao, children, botao }: {
  executar: AcaoCrm; acao: string; operacao?: Operacao; children?: ReactNode; botao: string;
}) {
  const [estado, action, pendente] = useActionState((_: Awaited<ReturnType<AcaoCrm>>, form: FormData) => executar(form), {});
  return <form action={action} className="allana-form" aria-busy={pendente}>
    <input type="hidden" name="acao" value={acao} />
    {operacao && <><input type="hidden" name="id" value={operacao.request_id} />
      <input type="hidden" name="versao" value={operacao.versao} /><input type="hidden" name="estado" value={operacao.status} /></>}
    {children}
    <button className="vez-button" data-variant="primario" type="submit" disabled={pendente}>{pendente ? "Salvando…" : botao}</button>
    {estado.erro && <p role="alert" className="allana-erro">{estado.erro}</p>}
    {estado.sucesso && <p role="status">{estado.sucesso}</p>}
  </form>;
}

function Copiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [status, setStatus] = useState("");
  return <div><button className="vez-button" type="button" onClick={async () => {
    try { await navigator.clipboard.writeText(texto); setStatus("Copiado."); }
    catch { setStatus("Selecione e copie o texto exibido."); }
  }}><Clipboard size={15} aria-hidden="true" />{rotulo}</button>{status && <p role="status">{status}</p>}</div>;
}

function EscolherMensagem({ nome = "mensagem", direcao, mensagens, rotulo }: {
  nome?: string; direcao: string; mensagens: MensagemCrm[]; rotulo: string;
}) {
  return <label>{rotulo}<select name={nome} required defaultValue=""><option value="" disabled>Selecione uma mensagem</option>
    {mensagens.filter((m) => m.direcao === direcao).map((m) => <option key={m.id} value={m.id}>{data(m.criado_em)} · {m.texto.slice(0, 112)}</option>)}
  </select></label>;
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <section className="vez-surface allana-secao"><h2>{titulo}</h2>{children}</section>;
}

export function DetalheOperacao({ operacao: o, executar, mensagens = [], documentos = [], historico = [], demo = false }: {
  operacao: Operacao; executar: AcaoCrm; mensagens?: MensagemCrm[]; documentos?: DocumentoCrm[]; historico?: EventoCrm[]; demo?: boolean;
}) {
  const retorno = o.resultado_original?.transcricao ?? o.resultado_original;
  const original = retorno?.original;
  const alternativas = o.resultado_recalculado ?? [];
  const comparacao = compararAlternativas(alternativas);
  const proposta = o.proposta;
  const dossie = o.dossie;
  const emDocumentacao = ["aguardando_documentos", "documentacao_incompleta", "aguardando_conferencia"].includes(o.status);
  const podeAprovar = alternativas.length > 0 && !retorno?.pendencias.length && ["simulacao_recebida", "divergencia_comercial", "revisao"].includes(o.status);
  const mostraDocumentos = emDocumentacao || ["pronto_crm", "encaminhado_crm", "finalizado"].includes(o.status);
  const novo = (acao: string, botao: string, children?: ReactNode) => <FormOperacao key={`${o.request_id}-${o.status}-${acao}`} executar={executar} acao={acao} operacao={o} botao={botao}>{children}</FormOperacao>;
  return <div className="allana-detalhe">
    <Secao titulo={o.nome}>
      <div className="allana-identidade"><span className="allana-etapa" data-etapa={o.status}>{ETAPAS[o.status]}</span><span>{o.convenio} · {o.cidade}</span></div>
      <dl className="allana-metadados"><div><dt>Cliente</dt><dd>{o.cliente_id}</dd></div><div><dt>Número de origem</dt><dd>{o.telefone_origem}</dd></div>
        <div><dt>Allana</dt><dd>{o.req_allana ?? "Aguardando REQ"}</dd></div><div><dt>Solicitada em</dt><dd>{data(o.data_solicitacao)}</dd></div>
        {o.data_resposta && <div><dt>Resposta recebida em</dt><dd>{data(o.data_resposta)}</dd></div>}
        {o.expira_em && <div><dt>Validade</dt><dd>{data(o.expira_em)}</dd></div>}
        {o.crm_em && <div><dt>Encaminhada em</dt><dd>{data(o.crm_em)}</dd></div>}
      </dl>
      {!demo && <Link href={`/conversas?id=${o.conversa_id}`} className="vez-button">Abrir atendimento <ArrowUpRight size={15} aria-hidden="true" /></Link>}
    </Secao>

    {o.status === "aguardando_envio" && <Secao titulo="Pedido preparado"><pre className="allana-texto">{o.texto_pedido}</pre>
      <Copiar texto={o.texto_pedido} rotulo="Copiar solicitação" />
      <p>O painel vincula o pedido ao reconhecer o envio pela conexão de origem no grupo autorizado.</p>
    </Secao>}

    {retorno && <Secao titulo="Resultado da Allana">
      <p>Margem disponível {dinheiro(original?.margemCentavos)} · Margem padrão utilizada R$ 0,00</p>
      {retorno.negativas.length > 0 && <ul>{retorno.negativas.map((n) => <li key={n.texto}>{n.texto}{n.revisaoTecnica ? " · Revisão técnica disponível" : ""}</li>)}</ul>}
      {retorno.pendencias.length > 0 && <ul>{retorno.pendencias.map((p) => <li key={p}>{ROTULOS_PENDENCIAS[p] ?? p.replaceAll("_", " ")}</li>)}</ul>}
      {original?.contratos.length ? <details><summary>{original.contratos.length} contratos informados</summary><ul>{original.contratos.map((c, i) => <li key={i}>
        {[c.banco, c.numeroMascarado ?? c.numeroCompleto, `Parcela ${dinheiro(c.parcelaCentavos)}`, `Saldo ${dinheiro(c.saldoCentavos)}`].filter(Boolean).join(" · ")}
      </li>)}</ul></details> : null}
      {original?.emprestimoNovo.length ? <details><summary>Empréstimo novo</summary><pre className="allana-texto">{original.emprestimoNovo.join("\n")}</pre></details> : null}
      {comparacao && <>
        <div className="allana-tabela-wrap"><table className="allana-tabela"><thead><tr><th>Prazo</th><th>Bruto</th><th>Líquido Allana</th><th>Líquido vigente</th><th>PS vigente</th><th>Parcela</th><th>Custo total</th></tr></thead>
          <tbody>{alternativas.map((a) => <tr key={a.prazo} data-escolhida={proposta?.prazo === a.prazo || undefined}>
            <th scope="row">{a.prazo}x</th><td>{dinheiro(a.brutoCentavos)}</td><td>{dinheiro(a.liquidoOriginalCentavos)}</td>
            <td><strong>{dinheiro(a.liquidoCentavos)}</strong></td><td>{dinheiro(a.psCentavos)}</td><td>{dinheiro(a.parcelaCentavos)}</td><td>{dinheiro(a.custoTotalCentavos)}</td>
          </tr>)}</tbody></table></div>
        <p>Maior líquido {dinheiro(comparacao.maiorLiquido)} · Menor prazo {comparacao.menorPrazo}x
          {alternativas.length > 1 && ` · Diferença de líquido ${dinheiro(comparacao.diferencaLiquido)}`}</p>
        {alternativas.map((a) => <p key={a.prazo}>{a.prazo}x · Taxa {a.taxaProposta ? `${a.taxaProposta.replace(".", ",")}%` : "pendente"} · CET {a.cet ? `${a.cet.replace(".", ",")}%` : "pendente"}</p>)}
        {alternativas.some((a) => a.divergente) && <p className="allana-erro">Os valores recebidos divergem da regra de refinanciamento vigente. Confira os valores recalculados antes de aprovar.</p>}
      </>}
      {o.status === "revisao" && retorno.pendencias.includes("imagem_requer_transcricao_conferida") && o.req_allana && novo("transcrever", "Salvar transcrição", <>
        <label>Transcrição a partir da imagem original<textarea name="transcricao" rows={6} required maxLength={16000} /></label>
        <label className="allana-check"><input type="checkbox" name="checado" required />Conferi a imagem citada pelo REQ deste pedido</label>
      </>)}
    </Secao>}

    {podeAprovar && <Secao titulo="Conferência da proposta">{novo("aprovar", "Aprovar proposta", <>
      <div className="allana-campos"><label>Prazo para o dossiê<select name="prazo" required defaultValue=""><option value="" disabled>Escolha um prazo</option>{alternativas.map((a) => <option key={a.prazo} value={a.prazo}>{a.prazo}x · {dinheiro(a.liquidoCentavos)}</option>)}</select></label>
        <label>Válida até<input name="validade" type="date" required /></label>
        {original?.margemCentavos == null && <label>Margem disponível conferida<input name="margemDisponivel" inputMode="decimal" required /></label>}</div>
      <details><summary>Autorização específica de margem</summary><div className="allana-campos">
        <label>Valor solicitado<input name="margemSolicitada" inputMode="decimal" placeholder="0,00" /></label>
        <label>Valor confirmado<input name="margemConfirmada" inputMode="decimal" placeholder="0,00" /></label>
        {[ ["solicitacao", "recebida", "Pedido específico"], ["impacto", "enviada", "Explicação do impacto mensal"], ["confirmacao", "recebida", "Confirmação específica"] ].map(([nome, direcao, rotulo]) =>
          <label key={nome}>{rotulo}<select name={nome} defaultValue=""><option value="">Selecione se houver uso de margem</option>{mensagens.filter((m) => m.direcao === direcao).map((m) => <option key={m.id} value={m.id}>{m.texto.slice(0, 112)}</option>)}</select></label>)}
      </div></details>
      <label className="allana-check"><input type="checkbox" name="checado" required />Conferi valores, elegibilidade e uso de margem nesta simulação</label>
    </>)}</Secao>}

    {proposta && <Secao titulo={`Proposta · versão ${o.versao}`}>
      <p>Prazo escolhido {proposta.prazo}x · Margem utilizada {dinheiro(proposta.margemUtilizadaCentavos)}</p>
      <details open={o.status === "proposta_aprovada"}><summary>Ver apresentação aprovada</summary><pre className="allana-texto">{proposta.texto}</pre></details>
      {o.status === "proposta_aprovada" && (o.expira_em && Date.parse(o.expira_em) > Date.now()) && <>
        <Copiar texto={proposta.texto} rotulo="Copiar proposta" />{novo("apresentada", "Registrar apresentação", <EscolherMensagem mensagens={mensagens} direcao="enviada" rotulo="Mensagem da apresentação" />)}
      </>}
      {o.status === "proposta_apresentada" && novo("confirmar", "Registrar confirmação", <>
        <EscolherMensagem mensagens={mensagens} direcao="recebida" rotulo={`Confirmação específica de ${proposta.prazo}x`} />
        <label className="allana-check"><input type="checkbox" name="checado" required />Conferi a confirmação desta alternativa</label>
      </>)}
    </Secao>}

    {mostraDocumentos && <Secao titulo="Documentos">
      {checklistCrm({ convenio: o.convenio, banco: dossie?.dados.banco ?? "Santander" }).map((tipo) => {
        const doc = documentos.find((item) => item.tipo === tipo);
        return <details className="allana-documento" key={tipo}><summary><span>{ROTULOS_DOCUMENTOS[tipo]}</span><span>{STATUS_DOCUMENTOS[doc?.status ?? "pendente"]}</span></summary>
          {doc?.nome && !demo && <Link className="vez-button" href={`/api/operacao/documentos/${doc.id}`} target="_blank">Visualizar {doc.nome}</Link>}
          {emDocumentacao && <FormOperacao executar={executar} acao="documento" operacao={o} botao="Salvar documento">
            <input type="hidden" name="tipo" value={tipo} />
            <div className="allana-campos"><label>Arquivo PDF, JPEG ou PNG até 2 MB<input type="file" name="arquivo" accept="application/pdf,image/jpeg,image/png" /></label>
              <label>Situação<select name="statusDocumento" defaultValue={doc?.status ?? "pendente"}>{Object.entries(STATUS_DOCUMENTOS).filter(([k]) => k !== "recebido").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label></div>
          </FormOperacao>}
        </details>;
      })}
      {!demo && <Link className="vez-button" href={`/conversas?id=${o.conversa_id}`}><ArrowUpRight size={15} />Solicitar informação no atendimento</Link>}
    </Secao>}

    {emDocumentacao && <Secao titulo="Dados do texto correntista"><details open={!dossie}><summary>Editar dados da operação</summary>
      {novo("dossie", "Salvar prévia", <>
        <div className="allana-campos">{Object.entries(CAMPOS_CORRENTISTA).filter(([campo]) => !["nome", "cpf", "cidade", "telefone"].includes(campo)).map(([campo, rotulo]) => <div key={campo}>
          <label>{rotulo}<input name={campo} defaultValue={dossie?.dados[campo] ?? (campo === "banco" ? original?.banco ?? "" : "")} placeholder={campo === "nascimento" ? "DD/MM/AAAA" : undefined} /></label>
          <label className="allana-check"><input type="checkbox" name={`fonte_${campo}`} defaultChecked={Boolean(dossie?.fontes[campo])} />Fonte conferida</label>
        </div>)}</div>
        <label>Contratos selecionados<textarea name="contratos" placeholder="Número completo | Valor da parcela" defaultValue={dossie?.contratosTexto} rows={4} /></label>
        <label className="allana-check"><input type="checkbox" name="fonte_contratos" defaultChecked={Boolean(dossie?.fontes.contratos)} />Contratos conferidos no demonstrativo de crédito</label>
        <div className="allana-campos"><label>Total das parcelas no documento<input name="totalDeclarado" inputMode="decimal" /></label><label>Divergência entre fontes<input name="divergencia" /></label></div>
        <label>Observações<textarea name="observacoes" defaultValue={dossie?.observacoes} rows={2} /></label>
      </>)}
    </details></Secao>}

    {dossie && <Secao titulo="Texto correntista"><pre className="allana-texto">{dossie.final ?? dossie.previa}</pre>
      {dossie.observacoes && <p>{dossie.observacoes}</p>}
      {dossie.pendencias.length > 0 && <p className="allana-erro">Pendências · {dossie.pendencias.join(", ")}</p>}
      {Object.keys(dossie.fontes).length > 0 && <details><summary>Fontes dos dados</summary><ul>{Object.entries(dossie.fontes).map(([campo, fonte]) => <li key={campo}>{CAMPOS_CORRENTISTA[campo as keyof typeof CAMPOS_CORRENTISTA] ?? campo} · {fonte}</li>)}</ul></details>}
      {dossie.final && <div className="allana-acoes"><Copiar texto={dossie.final} rotulo="Copiar textinho" />
        {!demo && <Link className="vez-button" href={`/api/operacao/dossies/${o.request_id}`}><Download size={15} />Baixar dossiê</Link>}</div>}
      {o.status === "aguardando_conferencia" && novo("conferir", "Validar dossiê", <label className="allana-check"><input type="checkbox" name="checado" required />Conferi documentos, fontes e valores</label>)}
    </Secao>}

    {o.status === "pronto_crm" && <Secao titulo="CoreSys"><div className="allana-acoes">{novo("encaminhar", "Marcar como encaminhado ao CRM")}{novo("devolver", "Devolver para conferência")}</div></Secao>}
    {o.status === "encaminhado_crm" && <Secao titulo="CoreSys">{novo("finalizar", "Marcar como finalizado",
      <label>Comissão confirmada (opcional)<input name="comissao" inputMode="decimal" placeholder="R$ 0,00" /></label>)}</Secao>}
    {!["validando", "encaminhado_crm", "finalizado", "cancelada"].includes(o.status) && (o.status !== "pronto_crm" || Boolean(o.expira_em && Date.parse(o.expira_em) <= Date.now())) &&
      <details className="vez-surface allana-secao"><summary>Encerrar operação</summary>{novo("cancelar", "Confirmar encerramento")}</details>}
    {historico.length > 0 && <Secao titulo="Histórico"><ol className="allana-historico">{historico.map((ev) => <li key={ev.id}><FileCheck2 size={16} aria-hidden="true" />
      <span>{ev.motivo || ETAPAS[ev.atual]} <small>{data(ev.em)} · versão {ev.versao}</small></span></li>)}</ol></Secao>}
  </div>;
}

const ROTULOS_PENDENCIAS: Record<string, string> = {
  imagem_requer_transcricao_conferida: "Conferir os valores no card da Allana e transcrevê-los.",
  resultado_sem_valores_legiveis: "O retorno textual não trouxe valores suficientes.",
  req_nao_confirmado: "O REQ falta, diverge ou já pertence a outra solicitação.",
  identificador_req_ausente_ou_ambiguo: "O retorno não tem um REQ inequívoco.",
};
