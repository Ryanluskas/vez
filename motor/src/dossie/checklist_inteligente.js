import { primeiroNome } from "../abordagem.js";

/**
 * ============================================================================
 * DOCUMENTAÇÃO INTELIGENTE — CHECKLIST DINÂMICA POR CONVÊNIO E OPERAÇÃO
 *
 * Regras de segurança:
 * - Nunca envia documentos ou dados bancários reais para provedores externos de IA.
 * - Nunca solicita novamente um documento já recebido ou validado.
 * - Orienta passo a passo com tutoriais aprovados quando o cliente pergunta
 *   onde encontrar o documento ou envia print incorreto.
 * - Encaminha ao consultor quando não consegue validar o arquivo.
 * ============================================================================
 */

export const STATUS_DOCUMENTO = {
  PENDENTE: "pendente",
  RECEBIDO_AGUARDANDO_VALIDACAO: "recebido_aguardando_validacao",
  VALIDADO: "validado",
  INCORRETO_REENVIAR: "incorreto_reenviar",
  RECUSADO: "recusado",
};

export const TUTORIAIS_APROVADOS = {
  extrato_margem: {
    rotulo: "extrato de margem / empréstimos",
    convenios: {
      inss: "Abra o aplicativo Meu INSS (ou site gov.br/meuinss), entre com seu gov.br, toque em 'Extrato de Empréstimo', escolha 'Ativos' e clique em 'Baixar PDF'. Se tiver dificuldade, me chama que te ajudo!",
      servidor: "Acesse o aplicativo SouGov.br, toque em 'Consignações' ou 'Extrato de Margem' e baixe o arquivo completo em PDF. Se preferir, pode me chamar que te guio passo a passo!",
      militar: "Acesse o portal do seu órgão pagador (eConsig ou portal de consignações) e baixe o extrato de margem atualizado em PDF.",
      padrao: "Baixe o extrato de empréstimos/margem em PDF pelo aplicativo oficial do seu convênio (Meu INSS ou SouGov.br), mostrando todos os contratos ativos sem cortes.",
    },
    erroPrintInicial:
      "Esse print veio da tela inicial e não mostra os dados do contrato. Quando puder, abre a opção 'Extrato de Empréstimo' (ou 'Consignações') e manda o PDF ou foto da tela com os contratos aparecendo direitinho, tá bom?",
  },
  contracheque: {
    rotulo: "contracheque / histórico de créditos",
    convenios: {
      inss: "No Meu INSS, toque em 'Extrato de Pagamento de Benefício' (ou 'Histórico de Créditos'), selecione o mês mais recente e baixe em PDF.",
      servidor: "No aplicativo SouGov.br, toque em 'Contracheque', selecione o último mês fechado e clique em 'Baixar PDF'.",
      militar: "Baixe o contracheque (BP) mais recente diretamente no portal oficial do seu órgão pagador.",
      padrao: "Baixe o último contracheque ou extrato de pagamento completo em PDF pelo app oficial do seu convênio.",
    },
    erroPrintInicial:
      "Esse arquivo não parece ser o contracheque completo do último mês. Preciso da página onde aparecem os descontos e o líquido do mês mais recente, pode ser em PDF ou foto bem nítida.",
  },
  documento_foto: {
    rotulo: "documento oficial com foto (RG ou CNH)",
    convenios: {
      padrao: "Mande uma foto nítida e sem reflexo da frente e do verso do seu RG ou CNH (ou a CNH Digital em PDF). Pode enviar pelo nosso canal seguro sem cortar as bordas.",
    },
    erroPrintInicial:
      "A imagem do documento ficou cortada ou difícil de ler. Quando puder, tira uma foto em local claro pegando frente e verso inteiros, tá bom?",
  },
  comprovante_endereco: {
    rotulo: "comprovante de endereço atualizado",
    convenios: {
      padrao: "Serve conta de luz, água, gás ou telefone recente (em PDF ou foto nítida mostrando seu nome e endereço completo).",
    },
    erroPrintInicial:
      "Não consegui ver o endereço completo nesse arquivo. Manda uma foto ou PDF inteiro da conta mostrando seu nome, endereço e data recente, por favor.",
  },
  contratos: {
    rotulo: "contrato(s) / detalhamento dos contratos ativos",
    convenios: {
      padrao: "No próprio extrato de empréstimos em PDF (Meu INSS ou SouGov) já aparecem os números dos contratos ativos que precisamos conferir.",
    },
    erroPrintInicial:
      "Esse arquivo não mostrou os números dos contratos ativos. Se puder, baixa o extrato completo em PDF pra gente conferir sem erro.",
  },
};

const MATRIZ_EXIGENCIAS = {
  inss: {
    refinanciamento: ["extrato_margem", "contracheque", "documento_foto", "comprovante_endereco"],
    portabilidade: ["extrato_margem", "contracheque", "documento_foto", "comprovante_endereco", "contratos"],
    reducao: ["extrato_margem", "contracheque", "documento_foto", "comprovante_endereco"],
    padrao: ["extrato_margem", "contracheque", "documento_foto", "comprovante_endereco"],
  },
  servidor: {
    refinanciamento: ["contracheque", "extrato_margem", "documento_foto", "comprovante_endereco"],
    portabilidade: ["contracheque", "extrato_margem", "documento_foto", "comprovante_endereco", "contratos"],
    reducao: ["contracheque", "extrato_margem", "documento_foto", "comprovante_endereco"],
    padrao: ["contracheque", "extrato_margem", "documento_foto", "comprovante_endereco"],
  },
  militar: {
    padrao: ["contracheque", "extrato_margem", "documento_foto", "comprovante_endereco"],
  },
  padrao: {
    padrao: ["extrato_margem", "contracheque", "documento_foto", "comprovante_endereco"],
  },
};

/**
 * Monta checklist dinâmica por convênio e tipo de operação a partir da memória.
 */
export function criarChecklistDinamica({
  convenio = "padrao",
  operacao = "padrao",
  memoria = null,
} = {}) {
  const convKey = MATRIZ_EXIGENCIAS[convenio] ? convenio : "padrao";
  const opKey = MATRIZ_EXIGENCIAS[convKey][operacao] ? operacao : "padrao";
  const chaves = MATRIZ_EXIGENCIAS[convKey][opKey];

  const salvo = memoria?.coletado ?? {};
  const itens = chaves.map((chave) => {
    const info = salvo[chave];
    let status = STATUS_DOCUMENTO.PENDENTE;
    if (info?.confirmado === true) status = STATUS_DOCUMENTO.VALIDADO;
    else if (info?.status && Object.values(STATUS_DOCUMENTO).includes(info.status)) status = info.status;
    else if (info?.recebido === true) status = STATUS_DOCUMENTO.RECEBIDO_AGUARDANDO_VALIDACAO;

    return {
      chave,
      rotulo: TUTORIAIS_APROVADOS[chave]?.rotulo ?? chave,
      status,
      motivo: info?.motivo ?? null,
    };
  });

  return {
    convenio: convKey,
    operacao: opKey,
    canalSeguro: true,
    enviarParaIaExterna: false,
    itens,
  };
}

/**
 * Atualiza um item da checklist de forma imutável.
 */
export function registrarRecebimentoDocumento(checklist, { chave, status, motivo = null }) {
  const itens = (checklist?.itens ?? []).map((item) =>
    item.chave === chave ? { ...item, status, motivo } : item
  );
  return { ...checklist, itens };
}

/**
 * Retorna apenas documentos ainda pendentes ou que precisam de reenvio (nunca pede validados/recebidos).
 */
export function documentosPendentes(checklist) {
  return (checklist?.itens ?? []).filter((item) =>
    [STATUS_DOCUMENTO.PENDENTE, STATUS_DOCUMENTO.INCORRETO_REENVIAR].includes(item.status)
  );
}

/**
 * Retorna documentos já recebidos ou validados.
 */
export function documentosRecebidosOuValidados(checklist) {
  return (checklist?.itens ?? []).filter((item) =>
    [STATUS_DOCUMENTO.RECEBIDO_AGUARDANDO_VALIDACAO, STATUS_DOCUMENTO.VALIDADO].includes(item.status)
  );
}

/**
 * Busca tutorial aprovado para o documento e convênio.
 */
export function obterTutorialDocumento(chave, convenio = "padrao", nomeCliente = null) {
  const def = TUTORIAIS_APROVADOS[chave] ?? TUTORIAIS_APROVADOS.extrato_margem;
  const texto = def.convenios[convenio] ?? def.convenios.padrao;
  const nome = primeiroNome(nomeCliente);
  return nome ? `${nome}, ${texto.charAt(0).toLowerCase()}${texto.slice(1)}` : texto;
}

/**
 * Avalia deterministicamente um arquivo recebido SEM enviá-lo para IA externa.
 */
export function avaliarDocumentoRecebido({
  chave = "extrato_margem",
  convenio = "padrao",
  nomeCliente = null,
  legivel = true,
  correspondeAoSolicitado = true,
  contemPrintTelaInicial = false,
} = {}) {
  const def = TUTORIAIS_APROVADOS[chave] ?? TUTORIAIS_APROVADOS.extrato_margem;
  const nome = primeiroNome(nomeCliente);
  const voc = nome ? `${nome}, ` : "";

  if (contemPrintTelaInicial || correspondeAoSolicitado === false) {
    return {
      status: STATUS_DOCUMENTO.INCORRETO_REENVIAR,
      precisaConsultor: false,
      enviarParaIaExterna: false,
      mensagem: `${voc}${def.erroPrintInicial.charAt(0).toLowerCase()}${def.erroPrintInicial.slice(1)}`,
      motivo: contemPrintTelaInicial ? "print_tela_inicial" : "documento_nao_corresponde",
    };
  }

  if (legivel === false) {
    return {
      status: STATUS_DOCUMENTO.INCORRETO_REENVIAR,
      precisaConsultor: true,
      enviarParaIaExterna: false,
      mensagem: `${voc}recebi o arquivo, mas não consegui validar os dados com clareza. Já encaminhei pro Ryan dar uma olhada com você e, se precisar reenviar mais nítido, te aviso. Tá bom?`,
      motivo: "arquivo_ilegivel_encaminhado_consultor",
    };
  }

  return {
    status: STATUS_DOCUMENTO.VALIDADO,
    precisaConsultor: false,
    enviarParaIaExterna: false,
    mensagem: `${voc}recebi seu ${def.rotulo} certinho aqui :) Vou deixar salvo no canal seguro pra conferência.`,
    motivo: "documento_recebido_ok",
  };
}
