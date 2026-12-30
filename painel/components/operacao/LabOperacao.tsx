"use client";

import { useState } from "react";
import { CabecalhoPagina } from "@/components/premium/Primitivos";
import { DetalheOperacao } from "./DetalheOperacao";
import { interpretarAllana } from "@/lib/operacao/allana.mjs";
import { montarTextoCorrentista } from "@/lib/operacao/dossie.mjs";
import { ETAPAS, ROTULOS_DOCUMENTOS, type DocumentoCrm, type EventoCrm, type MensagemCrm, type Operacao } from "@/lib/operacao/dados";
import { dinheiroCentavos } from "@/lib/operacao/financeiro.mjs";

const retorno = interpretarAllana([
  "Nome do cliente: CLIENTE DE TESTE", "Margem: R$ 276,96", "Banco: Santander",
  "Contratos vantajosos:", "• Santander — Contrato 6****07", "Parcela: R$ 151,51", "Saldo: R$ 1.013,23",
  "• Santander — Contrato 2****34", "Parcela: R$ 320,00",
  "Simulação em 120x", "Liberação total: R$ 7.403,99", "Líquido cliente: R$ 4.590,47",
  "Simulação em 144x", "Liberação total: R$ 8.169,19", "Líquido cliente: R$ 4.084,60", "REQ012179",
].join("\n"));
const inicio = "2026-12-28T12:00:00Z";
const base: Operacao = {
  request_id: "lab-1", cliente_id: "5562000000001", conversa_id: "lab-conversa", instancia_origem: "lab-1", telefone_origem: "5562000000101",
  nome: "Cliente de Teste", cpf: "012.345.678-90", cidade: "Araguaína", convenio: "Prefeitura de Araguaína",
  status: "aguardando_envio", versao: 0, data_solicitacao: inicio, data_resposta: null, expira_em: null, crm_em: null,
  req_allana: null, texto_pedido: "CLIENTE DE TESTE\n012.345.678-90\nAraguaína", versao_regra_financeira: null,
  resultado_original: null, resultado_recalculado: null, proposta: null, dossie: null,
};
const dois: Operacao = { ...base, request_id: "lab-2", nome: "Cliente sem oferta", cliente_id: "5562000000002", req_allana: "REQ012180",
  telefone_origem: "5562000000102", status: "negativa", versao: 1, resultado_original: interpretarAllana("NEGADO PELA POLÍTICA DE CRÉDITO\nREQ012180") };
const tres: Operacao = { ...base, request_id: "lab-3", nome: "Cliente aguardando retorno", cliente_id: "5562000000003",
  telefone_origem: "5562000000103", status: "aguardando_allana" };
const dados = { banco: "Santander", cidade: "Araguaína", nome: "Cliente de Teste", cpf: "012.345.678-90", rg: "0080040",
  telefone: "5562000000001", nascimento: "12/01/1980", matricula: "000091", endereco: "Rua de Teste, 1, Araguaína – TO", agencia: "0003", conta: "000012-1" };
const fontes = Object.fromEntries([...Object.keys(dados), "ps", "margemAtual", "contratos"].map((k) => [k, "Evidência sintética conferida"]));
const documentos: DocumentoCrm[] = Object.keys(ROTULOS_DOCUMENTOS).map((tipo) => ({ id: tipo, tipo, nome: `${tipo}.pdf`, status: "validado" }));
const mensagens: MensagemCrm[] = [
  { id: "lab-m1", direcao: "enviada", texto: "Apresentação conferida neste laboratório.", criado_em: inicio },
  { id: "lab-m2", direcao: "recebida", texto: "Confirmo a alternativa escolhida para conferência.", criado_em: inicio },
];

export function LabOperacao() {
  const [principal, setPrincipal] = useState(base);
  const [ativa, setAtiva] = useState(base.request_id);
  const [historico, setHistorico] = useState<EventoCrm[]>([{ id: 1, atual: base.status, em: inicio, versao: 0, motivo: null }]);
  const [arquivos, setArquivos] = useState<DocumentoCrm[]>([]);
  const lista = [principal, dois, tres];
  const atual = lista.find((o) => o.request_id === ativa) ?? principal;

  function avancar(patch: Partial<Operacao>) {
    setPrincipal((o) => ({ ...o, ...patch }));
    setHistorico((eventos) => [{ id: eventos.length + 1, atual: patch.status ?? principal.status,
      em: new Date().toISOString(), versao: patch.versao ?? principal.versao, motivo: null }, ...eventos]);
  }

  async function executar(form: FormData) {
    if (ativa !== base.request_id) return { erro: "Este caso é uma amostra para consulta." };
    const acao = form.get("acao");
    switch (acao) {
      case "aprovar": {
        const a = retorno.recalculadas.find((item) => String(item.prazo) === String(form.get("prazo")));
        if (!a || !form.has("checado")) return { erro: "Selecione e confira uma alternativa." };
        avancar({ status: "proposta_aprovada", expira_em: new Date(Date.now() + 86_400_000).toISOString(),
          proposta: { ...a, margemDisponivelCentavos: 27696, margemUtilizadaCentavos: 0,
            texto: `Simulação conferida · ${a.prazo}x\nBruto ${dinheiroCentavos(a.brutoCentavos)}\nLíquido ${dinheiroCentavos(a.liquidoCentavos)}\nPS ${dinheiroCentavos(a.psCentavos)}` } });
        break;
      }
      case "apresentada": avancar({ status: "proposta_apresentada" }); break;
      case "confirmar": avancar({ status: "aguardando_documentos" }); break;
      case "conferir": {
        if (!principal.dossie?.completo || arquivos.length !== documentos.length) return { erro: "Carregue o dossiê sintético completo." };
        avancar({ status: "pronto_crm", dossie: { ...principal.dossie, final: principal.dossie.previa } });
        break;
      }
      case "encaminhar": avancar({ status: "encaminhado_crm", crm_em: new Date().toISOString() }); break;
      case "finalizar": avancar({ status: "finalizado" }); break;
      case "devolver": avancar({ status: "aguardando_conferencia", dossie: principal.dossie ? { ...principal.dossie, final: null } : null }); break;
      case "cancelar": avancar({ status: "cancelada" }); break;
      case "dossie": {
        return { erro: "Para o cenário de demonstração, use Carregar dossiê sintético." };
      }
      default: return { erro: "Use os documentos sintéticos da demonstração." };
    }
    return { sucesso: "Etapa atualizada no laboratório." };
  }

  return <main className="vez-page allana-pagina mx-auto max-w-[1350px] px-4 py-8">
    <CabecalhoPagina titulo="Clientes para o CRM" descricao="Laboratório local com clientes e documentos fictícios." acoes={<div className="allana-acoes">
      {principal.status === "aguardando_envio" && <button className="vez-button" data-variant="primario" onClick={() => avancar({ status: "aguardando_allana" })}>Simular envio do pedido</button>}
      {principal.status === "aguardando_allana" && <button className="vez-button" data-variant="primario" onClick={() => avancar({ status: retorno.estado,
        req_allana: retorno.req, versao: 1, resultado_original: retorno, resultado_recalculado: retorno.recalculadas, data_resposta: new Date().toISOString(),
        versao_regra_financeira: "refinanciamento-60-40-v1" })}>Receber retorno sintético</button>}
      {principal.status === "aguardando_documentos" && principal.proposta && <button className="vez-button" data-variant="primario" onClick={() => {
        const dossie = montarTextoCorrentista({ dados, fontes, contratos: [{ numero: "00600007", parcelaCentavos: 15151 }, { numero: "00200034", parcelaCentavos: 32000 }],
          financeiro: principal.proposta, margemDisponivel: 27696, margemUtilizada: 0 });
        setArquivos(documentos);
        avancar({ status: "aguardando_conferencia", dossie: { ...dossie, final: null, dados, fontes, contratosTexto: "00600007 | 151,51\n00200034 | 320,00" } });
      }}>Carregar dossiê sintético</button>}
    </div>} />
    <div className="allana-layout">
      <section className="vez-surface allana-secao allana-lista"><h2>Operações</h2><ul>{lista.map((o) => <li key={o.request_id}>
        <button type="button" className="vez-button w-full" aria-pressed={o.request_id === ativa} onClick={() => setAtiva(o.request_id)}>{o.nome}</button>
        <span className="allana-etapa" data-etapa={o.status}>{ETAPAS[o.status]}</span>
      </li>)}</ul></section>
      <DetalheOperacao key={atual.request_id} operacao={atual} executar={executar} demo mensagens={ativa === base.request_id ? mensagens : []}
        documentos={ativa === base.request_id ? arquivos : []} historico={ativa === base.request_id ? historico : []} />
    </div>
  </main>;
}
