"use server";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { formatarCpf, interpretarAllana, montarPedidoAllana, normalizarRotulo } from "./allana.mjs";
import { CAMPOS_CORRENTISTA, montarTextoCorrentista, validarMargem } from "./dossie.mjs";
import { dinheiroCentavos, paraCentavos } from "./financeiro.mjs";
import type { Operacao } from "./dados";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const texto = (form: FormData, campo: string) => String(form.get(campo) ?? "").trim();

export async function operarCrm(form: FormData): Promise<{ erro?: string; sucesso?: string }> {
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { erro: "Entre novamente para continuar." };
  const acao = texto(form, "acao");
  const id = texto(form, "id");
  if (acao === "criar") {
    const nome = texto(form, "nome");
    const cidade = texto(form, "cidade");
    const convenio = texto(form, "convenio");
    const cpf = formatarCpf(texto(form, "cpf"));
    const conversa = texto(form, "conversa");
    const autorizacao = texto(form, "mensagem");
    if (!cpf || !convenio || !uuid.test(conversa) || !uuid.test(autorizacao) || !form.has("checado") || !montarPedidoAllana({ nome, cpf, cidade })) {
      return { erro: "Confirme a identidade, o CPF, a cidade, o convênio e a mensagem de autorização." };
    }
    const { error } = await supabase.rpc("allana_criar", {
      p_conversa: conversa, p_autorizacao: autorizacao, p_nome: nome, p_cpf: cpf, p_cidade: cidade, p_convenio: convenio,
    });
    if (error) return { erro: error.code === "23505" ? "Já existe uma simulação ativa para esse cliente." : erroOperacional(error) };
    revalidatePath("/simulacoes");
    revalidatePath("/clientes-para-crm");
    return { sucesso: "Solicitação registrada na fila." };
  }

  if (!uuid.test(id)) return { erro: "Operação inválida." };
  const { data } = await supabase.from("allana_solicitacoes").select("*").eq("request_id", id).eq("user_id", user.id).maybeSingle();
  if (!data) return { erro: "Operação indisponível." };
  const pedido = data as Operacao;
  if (texto(form, "versao") !== String(pedido.versao) || texto(form, "estado") !== pedido.status) {
    return { erro: "A operação mudou. Atualize a página e confira a versão atual." };
  }
  let dados: Record<string, unknown> = { checado: form.has("checado"), mensagem: texto(form, "mensagem") || null };
  if (acao === "transcrever") {
    const transcricao = texto(form, "transcricao");
    if (!form.has("checado") || !transcricao || transcricao.length > 16_000 || !pedido.req_allana) return { erro: "Confira a transcrição da imagem original." };
    const interpretado = interpretarAllana(`${transcricao}\n${pedido.req_allana}`);
    if (interpretado.pendencias.length || !interpretado.recalculadas.length || interpretado.negativas.length) return { erro: "A transcrição ainda tem campos inconsistentes ou incompletos." };
    dados = { ...interpretado, textoTranscrito: transcricao };
  } else if (acao === "aprovar") {
    const alternativas = pedido.resultado_recalculado ?? [];
    const escolhida = alternativas.find((a) => String(a.prazo) === texto(form, "prazo"));
    if (!escolhida || !form.has("checado")) return { erro: "Escolha uma alternativa e confirme a conferência." };
    const origem = pedido.resultado_original?.transcricao?.original ?? pedido.resultado_original?.original;
    const nomeInformado = origem?.nomeInformado;
    if (nomeInformado && normalizarRotulo(nomeInformado).replace(/\s+/g, " ") !== normalizarRotulo(pedido.nome).replace(/\s+/g, " ")) {
      return { erro: "O nome informado pela Allana diverge da identidade confirmada." };
    }
    const dataValidade = texto(form, "validade");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataValidade)) return { erro: "Informe a data de validade da proposta." };
    const margemInformada = origem?.margemCentavos ?? paraCentavos(texto(form, "margemDisponivel"));
    const solicitada = paraCentavos(texto(form, "margemSolicitada") || "0");
    const confirmada = paraCentavos(texto(form, "margemConfirmada") || "0");
    const evidencias = { solicitacao: texto(form, "solicitacao"), impacto: texto(form, "impacto"), confirmacao: texto(form, "confirmacao") };
    if (solicitada === null || confirmada === null) return { erro: "Confira o valor da margem solicitada e confirmada." };
    const margem = validarMargem({ disponivel: margemInformada, solicitada, confirmada, simulada: escolhida.margemUtilizadaCentavos ?? 0,
      solicitacaoId: evidencias.solicitacao, impactoId: evidencias.impacto, confirmacaoId: evidencias.confirmacao, revisada: true });
    if (!margem.valido) return { erro: "Confira a margem disponível e as evidências de autorização específica." };
    const elegiveis = alternativas.filter((a) => (a.margemUtilizadaCentavos ?? 0) === margem.utilizada);
    const condicoes = elegiveis.map((a) => [
      `${a.prazo} parcelas`, `Bruto ${dinheiroCentavos(a.brutoCentavos)}`, `Líquido ${dinheiroCentavos(a.liquidoCentavos)}`,
      `Prestação de serviço ${dinheiroCentavos(a.psCentavos)}`,
      a.parcelaCentavos == null ? "Valor da parcela a confirmar" : `Parcela ${dinheiroCentavos(a.parcelaCentavos)}`,
      a.taxaProposta ? `Taxa informada ${a.taxaProposta.replace(".", ",")}%` : "Taxa a confirmar",
      a.cet ? `CET informado ${a.cet.replace(".", ",")}%` : "CET a confirmar",
      a.custoTotalCentavos == null ? "Custo total a confirmar" : `Custo total ${dinheiroCentavos(a.custoTotalCentavos)}`,
    ].join("\n"));
    dados = { ...dados, prazo: escolhida.prazo, validade: `${dataValidade}T23:59:59-03:00`, margemDisponivel: margemInformada,
      margemUtilizada: margem.utilizada, margemSolicitada: solicitada, margemConfirmada: confirmada, evidencias,
      texto: ["Oi! Sou o assistente virtual da CapitalCred. Esta é a simulação de refinanciamento conferida pelo consultor.",
        `Margem utilizada ${dinheiroCentavos(margem.utilizada)}`, ...condicoes,
        "Se quiser seguir com a conferência, me diga qual prazo prefere. A escolha do prazo não fecha a contratação."].join("\n\n"),
    };
  } else if (acao === "dossie") {
    const proposta = pedido.proposta;
    if (!proposta) return { erro: "Confira a proposta antes de preparar o dossiê." };
    const dadosPessoais = Object.fromEntries(Object.keys(CAMPOS_CORRENTISTA).map((chave) => [chave, texto(form, chave).slice(0, 600)]));
    Object.assign(dadosPessoais, { nome: pedido.nome, cpf: pedido.cpf, cidade: pedido.cidade, telefone: pedido.cliente_id });
    const fontes: Record<string, string> = { nome: "Cadastro confirmado", cpf: "Cadastro confirmado", cidade: "Cadastro confirmado",
      telefone: "Conversa de origem", margemAtual: "Simulação conferida", ps: "Proposta aprovada" };
    for (const campo of ["banco", "rg", "nascimento", "matricula", "endereco", "agencia", "conta"]) {
      if (dadosPessoais[campo] && form.has(`fonte_${campo}`)) fontes[campo] = campo === "agencia" || campo === "conta"
        ? "Dados bancários conferidos" : "Documento conferido pelo consultor";
    }
    const contratosTexto = texto(form, "contratos").slice(0, 4000);
    const contratos = contratosTexto.split(/\r?\n/).filter(Boolean).map((linha) => {
      const [numero, parcela] = linha.split("|");
      return { numero: numero.trim(), parcelaCentavos: paraCentavos(parcela?.trim()) ?? 0 };
    });
    if (form.has("fonte_contratos")) fontes.contratos = "Demonstrativo de crédito conferido";
    const totalDigitado = texto(form, "totalDeclarado");
    const totalDeclarado = paraCentavos(totalDigitado);
    const divergencias = [texto(form, "divergencia"), totalDigitado && totalDeclarado === null ? "Total das parcelas inválido" : ""].filter(Boolean);
    dados = { ...montarTextoCorrentista({ dados: dadosPessoais, fontes, contratos, financeiro: proposta,
      margemDisponivel: proposta.margemDisponivelCentavos, margemUtilizada: proposta.margemUtilizadaCentavos, totalDeclarado, divergencias }),
      dados: dadosPessoais, fontes, contratosTexto, observacoes: texto(form, "observacoes").slice(0, 1000) };
  } else if (acao === "finalizar") {
    const valor = texto(form, "comissao");
    const centavos = valor ? paraCentavos(valor) : null;
    if (valor && (centavos === null || centavos < 0)) return { erro: "Informe uma comissão válida em reais." };
    dados.comissaoCentavos = centavos;
  } else if (acao === "documento") {
    const arquivo = form.get("arquivo");
    const anexo = arquivo instanceof File && arquivo.size > 0 ? arquivo : null;
    if (anexo && anexo.size > 2_000_000) return { erro: "O limite por documento é de 2 MB." };
    const { error } = await supabase.rpc("allana_documento", { p_id: id, p_tipo: texto(form, "tipo"),
      p_status: anexo ? "recebido" : texto(form, "statusDocumento"), p_nome: anexo?.name ?? null, p_mime: anexo?.type ?? null,
      p_bytes: anexo ? Buffer.from(await anexo.arrayBuffer()).toString("base64") : null });
    if (error) return { erro: erroOperacional(error) };
    revalidatePath("/clientes-para-crm");
    revalidatePath("/documentacao");
    return { sucesso: "Documento atualizado." };
  }
  const { error } = await supabase.rpc("allana_operar", { p_id: id, p_versao: pedido.versao, p_estado: pedido.status, p_acao: acao, p_dados: dados });
  if (error) return { erro: erroOperacional(error) };
  for (const rota of ["/simulacoes", "/clientes-para-crm", "/documentacao", "/visao-geral"]) revalidatePath(rota);
  return { sucesso: "Operação atualizada." };
}

function erroOperacional(erro: { code: string; message: string }) {
  return erro.code === "P0001" ? erro.message : "O painel não conseguiu salvar a operação. Confira os dados e tente novamente.";
}
