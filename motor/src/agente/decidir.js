import { montarPedido, prontoPara, PARA_FECHAR } from "../requisitos.js";
import { primeiroNome } from "../abordagem.js";
import { valorConfiavel } from "../valores.js";

/*
  ============================================================================
  A DECISÃO

  Função pura: recebe um retrato da situação, devolve uma decisão. Não lê
  banco, não chama IA, não envia nada. Por isso dá pra testar cada caminho
  em milissegundos, e por isso ela é confiável.

  POR QUE A DECISÃO NÃO É DO MODELO

  O brief pedia um agente devolvendo {action, confidence, ...} em JSON. Eu
  medi o llama3.2:3b nesta operação: ele mistura "R$" com "%", copia número
  de exemplo e responde "Não sei" pro cliente. Pedir a ele que escolha entre
  seis ações e calibre uma confiança seria construir a parte mais crítica do
  produto sobre a parte menos confiável dele.

  Então: a decisão é código, e o modelo faz o que ele faz bem — entender
  linguagem (classificar, extrair) e escrever. É o item 27 do próprio brief.

  SOBRE `confianca`

  Não é o modelo se auto-avaliando — isso seria número decorativo. É quão
  determinística foi a decisão: 1.0 quando saiu de regra rígida, menor
  quando dependeu do classificador. É isso que o modo ASSISTIDO usa de
  corte, e é uma medida honesta.
  ============================================================================
*/

export const ACOES = {
  RESPONDER: "responder",
  PERGUNTAR_CLIENTE: "perguntar_cliente",
  PEDIR_AO_CONSULTOR: "pedir_ao_consultor",
  AGUARDAR: "aguardar",
  SILENCIAR: "silenciar",
};

/* Quantas mensagens seguidas o bot pode mandar sem o cliente responder. */
const MONOLOGO_MAXIMO = 3;

/*
  Quantas vezes a mesma conversa pode ir parar na mão do consultor antes de
  o bot admitir que não vai resolver aquilo. Na quarta, o caso não é de
  informação faltando — ou o cliente quer algo que a operação não faz, ou
  tem ruído que só gente desfaz. Insistir vira ping-pong entre bot e humano.
*/
const ESCALONAMENTOS_MAXIMOS = 3;

/*
  Quão determinística foi a decisão.
    1.00 regra rígida — não passou por modelo nenhum
    0.90 estado da conversa — congelada, silenciada, pendência aberta
    0.80 classificador acertou uma categoria conhecida
    0.50 categoria "outro": o modelo não soube encaixar
*/
const CONFIANCA = {
  REGRA: 1.0,
  ESTADO: 0.9,
  CLASSIFICADOR: 0.8,
  INCERTO: 0.5,
};

function contarMonologo(ultimasMensagens = []) {
  let seguidas = 0;
  for (let i = ultimasMensagens.length - 1; i >= 0; i--) {
    if (ultimasMensagens[i].direcao !== "enviada") break;
    seguidas++;
  }
  return seguidas;
}

/*
  A ordem importa. Cada regra é uma porta: se fecha, as de baixo nem são
  consultadas. As primeiras são de estado (baratas e certas), as últimas
  dependem do classificador.
*/
export function decidir(retrato) {
  const {
    conversa = {},
    memoria = null,
    classificacao = null,
    ultimasMensagens = [],
    objecao = null,
    estrategiaComercial = null,
  } = retrato ?? {};

  /* ---- 1. Opt-out LGPD ou Contato Silenciado ---- */
  if (conversa.opt_out === true || conversa.atender === false) {
    return {
      acao: ACOES.SILENCIAR,
      confianca: CONFIANCA.ESTADO,
      motivo: conversa.opt_out ? "contato em opt-out (LGPD)" : "contato silenciado por você",
    };
  }

  /*
    ---- 1b. Conversa que você assumiu ----
    O freio de loop pegou aqui antes (ou você assumiu na mão). O bot grava
    e não decide mais nada nesta conversa até você devolver no painel.
  */
  if (conversa.soVoce || conversa.so_voce) {
    return {
      acao: ACOES.AGUARDAR,
      confianca: CONFIANCA.ESTADO,
      motivo: "esta conversa está com você; só gravei",
    };
  }

  /*
    ---- 1c. Reclamação Grave, Acusação de Golpe ou Ameaça de Denúncia ----
    Prioridade máxima de segurança: nunca responder acusação de golpe ou ameaça
    com texto institucional longo ou tentativa de venda. Escala imediatamente
    para o consultor humano e trava a conversa em modo manual.
  */
  if (
    objecao &&
    (objecao.exigeHandoffHumano ||
      objecao.tipo === "reclamacao_grave" ||
      objecao.tipo === "ameaca_denuncia" ||
      objecao.tipo === "insatisfeito_atendimento")
  ) {
    return {
      acao: ACOES.PEDIR_AO_CONSULTOR,
      confianca: CONFIANCA.REGRA,
      motivo: `reclamação grave ou insatisfação (${objecao.tipo}) — escalonamento imediato`,
      categoria: "seguranca",
      escalonamento: "seguranca",
      assumirManual: true,
      objecao,
    };
  }

  /* ---- 2. Pedido explícito de atendimento humano tem prioridade máxima ---- */
  if (
    classificacao?.motivo === "pediu atendimento humano" ||
    estrategiaComercial?.motivoEncaminhamento === "cliente_pediu_humano"
  ) {
    return {
      acao: ACOES.PEDIR_AO_CONSULTOR,
      confianca: CONFIANCA.REGRA,
      motivo: "cliente pediu atendimento humano",
      categoria: "humano",
      escalonamento: "humano",
      assumirManual: true,
    };
  }

  /*
    ---- 2b. A bola já está com o consultor ----
    Prioridade sobre objeções comerciais e fechamento: se o consultor já está
    cuidando do cliente ou há pendência humana aberta, o bot NUNCA responde
    com objeções automáticas ou pedidos de documentos. Ele fica quieto e aguarda.
  */
  if (
    conversa.estagio === "aguardando_voce" ||
    conversa.estagio === "aguardando_consultor" ||
    conversa.temPendenciaAberta
  ) {
    return {
      acao: ACOES.AGUARDAR,
      confianca: CONFIANCA.ESTADO,
      motivo: "já existe pergunta esperando você nesta conversa",
    };
  }

  /* ---- 3. Tratamento Consultivo de Objeções e Aceite ---- */
  if (objecao) {
    if (objecao.tipo === "acordo_fechamento") {
      // Verifica se há simulação registrada porém expirada/desatualizada ou inconsistente antes de avançar para fechamento
      const sim = memoria?.simulacao;
      const checagemSim = valorConfiavel(memoria);
      const simulacaoExpirada =
        checagemSim.expirada ||
        Boolean(
          sim &&
            (sim.valida === false ||
              sim.desatualizada === true ||
              (sim.expiraEm &&
                Number.isFinite(new Date(sim.expiraEm).getTime()) &&
                Date.now() > new Date(sim.expiraEm).getTime()))
        );

      if (simulacaoExpirada) {
        return {
          acao: ACOES.PEDIR_AO_CONSULTOR,
          confianca: CONFIANCA.REGRA,
          motivo: "simulação desatualizada ou expirada; revalidar com consultor antes do fechamento",
          categoria: "valor",
          escalonamento: "simulacao_desatualizada",
          objecao,
        };
      }

      if (checagemSim.inconsistente) {
        return {
          acao: ACOES.PEDIR_AO_CONSULTOR,
          confianca: CONFIANCA.REGRA,
          motivo: `simulação inconsistente (${checagemSim.porque}); revisar com consultor antes do fechamento`,
          categoria: "valor",
          escalonamento: "simulacao_inconsistente",
          objecao,
        };
      }

      if (!checagemSim.tem) {
        return {
          acao: ACOES.PEDIR_AO_CONSULTOR,
          confianca: CONFIANCA.REGRA,
          motivo: `cliente aceitou ou quer fechar, mas não há simulação válida registrada (${checagemSim.porque}); consultar atendente antes de pedir documentos`,
          categoria: "valor",
          escalonamento: "fechamento_sem_simulacao",
          objecao,
        };
      }

      const pedidoFechamento = montarPedido(memoria, { para: "fechar" });
      if (pedidoFechamento) {
        return {
          acao: ACOES.PERGUNTAR_CLIENTE,
          confianca: CONFIANCA.REGRA,
          motivo: `cliente aceitou proposta; solicitar próximo requisito (${pedidoFechamento.chaves.join(", ")})`,
          pedido: pedidoFechamento,
          categoria: "documentos",
        };
      }

      return {
        acao: ACOES.PEDIR_AO_CONSULTOR,
        confianca: CONFIANCA.REGRA,
        motivo: "cliente aceitou proposta e requisitos iniciais já foram solicitados/coletados",
        categoria: "documentos",
        escalonamento: "fechamento",
        tudoColetado: prontoPara(memoria, { para: "fechar" }),
      };
    }

    if (objecao.tipo === "confirmacao_documentos") {
      return {
        acao: ACOES.RESPONDER,
        confianca: CONFIANCA.REGRA,
        motivo: "cliente confirmou checklist de documentos ('Só isso mesmo?')",
        categoria: "documentos",
        objecao,
      };
    }

    if (
      [
        "recusa_oferta",
        "vou_pensar",
        "conversar_familia",
        "golpe_seguranca",
        "duvida_seguranca",
        "nao_confia_whatsapp",
        "nao_envia_documentos",
        "ja_tem_consultor",
        "nao_entendeu",
        "nao_tem_interesse",
        "duvida_refinanciamento",
        "nao_quero_aumentar_divida",
        "questiona_120_meses",
        "questiona_ps",
        "ta_caro",
        "me_chama_depois",
        "comparando_propostas",
        "custo_total",
        "aponta_erro",
        "encerrar_conversa",
        "identidade_assistente",
        "duvida_boleto_antecipado",
        "duvida_origem_contato",
        "duvida_cnpj",
        "duvida_assinatura",
        "duvida_como_funciona",
        "duvida_prazo_liberacao",
        "duvida_onde_encontrar_doc",
        "duvida_desconto_adicional",
        "duvida_parcela_diminuir",
        "confirmacao_identidade",
        "motivo_contato",
        "retomada_pos_pausa",
        "acompanhamento_operacao",
        "induz_aprovacao_garantida",
        "valor_declarado_cliente",
      ].includes(objecao.tipo)
    ) {
      return {
        acao: ACOES.RESPONDER,
        confianca: CONFIANCA.REGRA,
        motivo: `tratamento consultivo de objeção: ${objecao.tipo}`,
        categoria: "objecao",
        objecao,
        encaminharParaConsultor: Boolean(objecao.exigeValidacaoHumana),
      };
    }
  }

  /*
    ---- 4. Anti-loop ----
    O bot falou três vezes seguidas e o cliente não respondeu. Falar uma
    quarta não convence ninguém — ou a conversa morreu, ou o bot está
    perguntando algo que o cliente não sabe responder. Nos dois casos quem
    resolve é gente.
  */
  const monologo = contarMonologo(ultimasMensagens);
  if (monologo >= MONOLOGO_MAXIMO) {
    return {
      acao: ACOES.PEDIR_AO_CONSULTOR,
      confianca: CONFIANCA.ESTADO,
      motivo: `mandei ${monologo} mensagens seguidas sem resposta`,
      escalonamento: "sem_resposta",
    };
  }

  /*
    ---- 4b. Freio do ping-pong ----
    Já foi pra sua mão três vezes e voltou. O bot para de tentar e entrega
    a conversa: continua gravando tudo, mas não decide mais nada sozinho
    ali. É diferente de silenciar — silenciado é quem não é cliente; este
    é cliente demais.
  */
  if ((conversa.escalonamentos ?? 0) >= ESCALONAMENTOS_MAXIMOS) {
    return {
      acao: ACOES.PEDIR_AO_CONSULTOR,
      confianca: CONFIANCA.ESTADO,
      motivo: `já passou ${conversa.escalonamentos}x por você sem resolver — assuma esta`,
      escalonamento: "loop",
      assumirManual: true,
    };
  }

  if (!classificacao) {
    return {
      acao: ACOES.PEDIR_AO_CONSULTOR,
      confianca: CONFIANCA.ESTADO,
      motivo: "não consegui classificar a mensagem",
      escalonamento: "erro",
    };
  }

  const { categoria, precisaDoRyan, motivo, decidiuNaRegra } = classificacao;

  /* ---- 5. Assunto de dinheiro ou atendimento humano ---- */
  if (precisaDoRyan) {
    if (motivo === "pediu atendimento humano") {
      return {
        acao: ACOES.PEDIR_AO_CONSULTOR,
        confianca: CONFIANCA.REGRA,
        motivo: "cliente pediu atendimento humano",
        categoria: "humano",
        escalonamento: "humano",
        assumirManual: true,
      };
    }

    /*
      Na CapitalCred (Santander):
      NUNCA faz questionário de convênio/banco (já sabemos que é Santander).
      Em caso de pergunta de valor na prospecção/atendimento, escala para simulação na lista ou consultor.
      Documentos só são pedidos na etapa de fechamento.
    */
    const etapasSemQuestionario = [
      "prospeccao",
      "interesse",
      "simulacao",
      "primeiro_atendimento",
      "em_atendimento",
      "em_qualificacao",
      "qualificado",
      "novo_contato",
      "novo",
    ];

    // Pergunta sobre taxas ou juros é sempre escalonada para o consultor
    if (motivo === "falou em juros ou taxa") {
      return {
        acao: ACOES.PEDIR_AO_CONSULTOR,
        confianca: decidiuNaRegra ? CONFIANCA.REGRA : CONFIANCA.CLASSIFICADOR,
        motivo: "falou em juros ou taxa",
        categoria,
        escalonamento: "valor",
        tudoColetado: prontoPara(memoria),
      };
    }

    const checagemSim = valorConfiavel(memoria);
    const ehOperacaoCapitalCred =
      conversa.operacao === "capitalcred" ||
      conversa.origem === "prospeccao" ||
      conversa.origem_contato === "prospeccao" ||
      etapasSemQuestionario.includes(conversa.etapa);

    let pedido = null;
    if (ehOperacaoCapitalCred) {
      if (["fechamento", "documentos"].includes(conversa.etapa) && checagemSim.tem) {
        pedido = montarPedido(memoria, { para: "fechar" });
      }
    } else {
      pedido = montarPedido(memoria);
      // Guarda: nunca solicita documentos (contracheque, extrato, etc.) antes de ter simulação confiável
      if (
        pedido &&
        pedido.chaves.some((k) =>
          ["contracheque", "margem", "documento_foto", "comprovante_endereco"].includes(k)
        )
      ) {
        if (!checagemSim.tem) {
          pedido = null;
        }
      }
    }
    if (pedido) {
      return {
        acao: ACOES.PERGUNTAR_CLIENTE,
        confianca: decidiuNaRegra ? CONFIANCA.REGRA : CONFIANCA.CLASSIFICADOR,
        motivo: `falta ${pedido.chaves.join(" e ")} pra poder responder`,
        pedido,
        categoria: "documentos",
      };
    }

    return {
      acao: ACOES.PEDIR_AO_CONSULTOR,
      confianca: decidiuNaRegra ? CONFIANCA.REGRA : CONFIANCA.CLASSIFICADOR,
      motivo: motivo ?? "depende de um dado seu",
      categoria,
      escalonamento: decidiuNaRegra ? "valor" : "informacao_desconhecida",
      // Já temos tudo do cliente: o que falta é a simulação, que é sua.
      tudoColetado: prontoPara(memoria),
    };
  }

  /* ---- 6. O bot dá conta ---- */
  return {
    acao: ACOES.RESPONDER,
    confianca: categoria === "outro" ? CONFIANCA.INCERTO : CONFIANCA.CLASSIFICADOR,
    motivo: `pergunta de ${categoria}`,
    categoria,
  };
}

/*
  A decisão vira envio automático, ou vira rascunho esperando você?

  Isto é separado de `decidir` de propósito: a decisão é sobre O QUE fazer,
  esta é sobre QUEM confere antes. Trocar de modo não muda o que o bot
  pensa, só quanto ele pode agir sozinho.
*/
export const LIMIAR_ASSISTIDO = 0.8;

export function podeAgirSozinho(decisao, { modo, categoriasLiberadas = [] }) {
  // As categorias valor e seguranca nunca saem sozinhas, em modo nenhum.
  if (decisao.categoria === "valor" || decisao.categoria === "seguranca") return false;

  if (modo === "manual") return false;

  const liberada = categoriasLiberadas.includes(decisao.categoria);
  if (!liberada) return false;

  if (modo === "assistido") return decisao.confianca >= LIMIAR_ASSISTIDO;
  if (modo === "autonomo") return true;

  return false;
}
