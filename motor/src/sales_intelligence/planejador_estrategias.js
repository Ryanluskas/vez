/*
  ============================================================================
  PLANEJADOR DE ESTRATÉGIAS + REDAÇÃO ADAPTATIVA (MISSÃO 04.3)

  Correções arquiteturais desta versão:
    1. Removido Pix/senha de `responder_duvida_direta` (só aparece em
       `medo_golpe` / segurança explícita!).
    2. Diferenciação semântica das 10 aberturas comerciais (Seção 3).
    3. Resolução de múltiplas perguntas pendentes no mesmo turno (Seção 5).
    4. Hierarquia determinística de prioridade de ações (Seção 4):
       - Penalidade de repetição NUNCA rebaixa etapa prioritária nem provoca
         transição errada.
       - Autorização já concedida (`autorizacoesExistentes.includes("simulacao")`)
         PROÍBE re-pedir autorização!
       - Fluxo completo de 7 passos em `processar_autorizacao_simulacao`.
    5. Tratamento honesto das 8 objeções inéditas / improvisação (Seção 11).
    6. Preparação de proposta (40%/60%), documentação, texto correntista e
       dossiê CRM sem jamais marcar venda como concluída.
  ============================================================================
*/

import {
  obterConhecimentoPorTopicos,
  obterManualInstitucionalCompacto,
  validarProdutoEAfirmacaoInstitucional,
} from "../comercial/base_conhecimento.js";
import { calcularReducaoCapitalCred } from "../comercial/calculadora.js";
import { detectarFraseProibida } from "../comercial/playbook.js";
import {
  validarTexto,
  detectarAfirmacaoOuGarantiaSemSimulacao,
  ehRespostaTruncada as ehRespostaTruncadaCentral,
} from "../agente/validar.js";
import { escolherRespostaSemRepetirIntraConversa } from "../conversacional/antirepeticao.js";
import { classificarAberturaComercial, extrairPerguntasPendentes } from "./compreensao_semantica.js";
import { prepararPlanoFechamento } from "./motor_fechamento.js";

export const ESTRATEGIAS_COMERCIAIS = Object.freeze([
  "responder_abertura_contextual",
  "responder_multiplas_perguntas",
  "processar_autorizacao_simulacao",
  "analisar_e_apresentar_proposta",
  "coletar_e_preparar_crm",
  "responder_duvida_direta",
  "explicar_com_exemplo",
  "simplificar_explicacao",
  "pergunta_esclarecimento",
  "comparar_condicoes",
  "solicitar_autorizacao_simulacao",
  "apresentar_opcoes",
  "confirmar_entendimento",
  "solicitar_documentacao",
  "encaminhar_humano",
  "encerrar_respeitosamente",
]);

// Pools das 10 aberturas (Seção 3).
// ZERO menção espontânea a Pix/senha/biometria fora de medo_golpe!
const TEXTOS_ABERTURA = {
  quem_e: [
    "Aqui é o atendimento automatizado do Ryan, consultor financeiro da Capital Cred. Como prefere seguir: posso explicar rapidinho o assunto ou prefere falar direto com ele?",
    "Você fala com o atendimento automatizado do Ryan, na Capital Cred (correspondente bancário). Se quiser falar direto com ele em qualquer momento, é só avisar.",
  ],
  motivo_contato: [
    "Entramos em contato pra verificar se existe possibilidade de revisar contratos de crédito consignado em condições melhores. Quer que eu explique rapidinho como funciona?",
    "O assunto é análise de revisão de crédito consignado: comparamos as condições atuais do contrato com opções oficiais do banco. Posso resumir em poucas linhas?",
  ],
  origem_numero: [
    "Seu contato consta numa base comercial usada para falar sobre análise de crédito consignado. Se preferir não receber mensagens por aqui, é só avisar que eu retiro na hora.",
    "Chegamos ao seu número por meio de uma lista comercial de contato. Caso prefira sair da lista, pode dizer sem problema que encerramos imediatamente.",
  ],
  quem_passou_contato: [
    "Seu contato consta em uma lista comercial da operação da Capital Cred para divulgação de análise de crédito consignado. Se não quiser manter o contato, eu retiro da lista imediatamente.",
    "Não foi uma indicação pessoal — usamos uma base comercial para esse contato. Se preferir não receber mais mensagens, é só confirmar que paro por aqui.",
  ],
  trabalha_santander: [
    "Não somos funcionários diretos do banco Santander. A Capital Cred atua como correspondente bancário, e você sempre confere e formaliza tudo nos canais oficiais do banco.",
    "Boa pergunta: somos a Capital Cred, correspondente bancário independente — não somos agência nem funcionários diretos do Santander.",
  ],
  medo_golpe: [
    "Você faz certo em conferir tudo antes. Não pedimos senha bancária nem Pix adiantado para simular, e qualquer assinatura acontece somente pelo link oficial do banco com biometria facial.",
    "Cuidado hoje em dia é essencial. Nunca cobramos pagamento antecipado nem pedimos senha, e você pode confirmar tudo direto no app oficial do banco antes de decidir.",
  ],
  pode_falar: [
    "Obrigado por responder. Aqui é o atendimento automatizado do Ryan, da Capital Cred. Entramos em contato pra ver se existe oportunidade de revisar seu crédito consignado. Posso te explicar como funciona?",
    "Certo! Você fala com a etapa automatizada do atendimento do Ryan, na Capital Cred. O motivo é verificar se existe opção melhor de revisão para contrato consignado. Quer saber os detalhes?",
  ],
  sou_eu_mesma: [
    "Obrigado por confirmar. Aqui é o atendimento automatizado do Ryan, da Capital Cred. Entramos em contato sobre análise de revisão de crédito consignado. Posso te explicar rapidinho?",
    "Perfeito, obrigado por confirmar. Você fala com o atendimento automatizado do Ryan, na Capital Cred — olhamos possibilidades de revisão no consignado. Quer que eu resuma como funciona?",
  ],
  o_que_voce_quer: [
    "Direto ao ponto: aqui é o atendimento automatizado do Ryan, da Capital Cred. Queríamos saber se você tem interesse em avaliar uma revisão de crédito consignado, sem compromisso. Posso explicar?",
    "Bem objetivo: sou do atendimento automatizado do Ryan, na Capital Cred, e falamos sobre análise de revisão de contrato consignado. Se fizer sentido, te explico em duas frases; se não, encerramos na hora.",
  ],
  bom_dia_tudo_bem: [
    "Oi, tudo bem sim! Aqui é o atendimento automatizado do Ryan, da Capital Cred. Entramos em contato sobre análise de revisão de crédito consignado. Posso te explicar rapidinho?",
    "Tudo certo por aqui, obrigado! Você fala com o atendimento automatizado do Ryan, na Capital Cred. Quer saber rapidinho do que se trata a revisão de consignado?",
  ],
};

// Respostas objetivas e honestas para cada pergunta individual (usadas em multi-perguntas)
const FRAGMENTOS_PERGUNTA = {
  tempo_processo:
    "Sobre o tempo: o prazo exato depende do retorno da análise do banco e do convênio, então não vou te prometer dias ou horas antes da consulta oficial.",
  documentos_necessarios:
    "Sobre documentos: só depois que você avaliar a proposta costumamos pedir documento de identidade com foto, contracheque/extrato atualizado, comprovante de residência e dados bancários (conforme o convênio), sempre um por vez.",
  quem_e:
    "Aqui é o atendimento automatizado do Ryan, consultor financeiro da Capital Cred (correspondente bancário).",
  motivo_contato:
    "O assunto é verificar se existe possibilidade de revisar um contrato de crédito consignado atual em condições melhores.",
  origem_numero:
    "Seu contato está numa lista comercial usada pela operação; se quiser sair, retiro na hora.",
  trabalha_banco:
    "Não somos funcionários diretos do Santander — a Capital Cred é correspondente bancário independente.",
  medo_golpe:
    "Não pedimos senha nem Pix adiantado pra simular, e qualquer formalização ocorre somente no link oficial do banco com biometria facial.",
  aumenta_parcela:
    "Não consigo afirmar se a parcela muda ou não antes da simulação oficial do banco; a análise mostra o valor exato da parcela pra você decidir com calma.",
  aumenta_prazo:
    "Dependendo da opção escolhida, o prazo pode aumentar sim, e nunca escondemos isso — mostramos prazo total e custo completo antes de qualquer decisão.",
  taxa_vs_prazo:
    "Quando se reorganiza o contrato em um novo prazo maior, a taxa mensal pode cair, mas os juros correm por mais meses — por isso o custo total pode ficar maior e sempre mostramos essa conta aberta pra você.",
  custo_ps:
    "A consulta inicial não tem cobrança adiantada. Se houver fechamento de redução, a referência é 40% de Prestação de Serviço (PS) e 60% líquidos pro cliente, tudo por escrito antes de assinar.",
  vantagem_com_ps_40:
    "A PS de 40% remunera análise, acompanhamento e condução do processo, e só existe se você fechar. A vantagem só faz sentido pra você se os 60% líquidos e o novo prazo/custo total compensarem de verdade — se não compensar, o certo é não fechar.",
  quanto_libera:
    "Sem a simulação oficial do banco não consigo informar quanto libera, porque depende de saldo, taxa e convênio.",
  resolver_sozinho_banco:
    "Você pode sim procurar direto o banco — é inclusive um direito seu. O papel da consultoria é comparar opções, explicar prazos e custos por escrito e cuidar da parte documental; se resolver direto for melhor pra você, tudo bem.",
  comparacao_banco:
    "Conferir direto no seu banco é ótimo. Se quiser, comparamos os números abertos lado a lado pra você decidir o que compensa mais.",
  por_que_recomecar:
    "Boa pergunta: se você já pagou metade ou mais do contrato e não precisa de dinheiro novo, recomeçar o prazo pode NÃO compensar porque aumenta o tempo pagando juros. Só vale avaliar se a simulação mostrar benefício real pro seu objetivo.",
  diminuir_parcela_sem_troco:
    "Entendi que você quer diminuir a parcela sem pegar dinheiro. Isso depende das opções que o banco retornar e nem sempre existe operação favorável nesse formato — antes de seguir, preciso confirmar com a simulação oficial (e com o Ryan) se há opção que realmente atenda esse objetivo.",
  sem_compromisso_divida:
    "Se você não fechar, não fica devendo nada. Não existe multa nem cobrança pela consulta ou simulação inicial.",
  custo_total:
    "Sem a simulação oficial ainda não tenho o valor total final. Quando o retorno chegar, mostramos parcela × número de meses, valor bruto, PS e líquido pra você ver o custo completo antes de decidir.",
  dinheiro_ou_mais_divida:
    "Na prática, liberar troco reorganizando ou alongando um consignado pode sim aumentar o total pago ao longo do tempo — não é dinheiro grátis. Por isso mostramos prazo e custo total abertos pra você ver se resolve sua necessidade ou se não compensa.",
  como_funciona:
    "A gente compara o contrato consignado que você já paga hoje com as opções disponíveis no banco e mostra prazo, parcela e custos abertos antes de você decidir.",
};

const TEXTOS_POR_ESTRATEGIA = {
  encerrar_respeitosamente: [
    "Tudo bem, respeito sua decisão. Obrigado por avisar e fico à disposição se precisar algum dia.",
    "Tranquilo, sem insistência nenhuma. Vou encerrar por aqui e agradeço pela atenção.",
    "Certo, anotado. Se quiser conversar de novo no futuro, é só chamar.",
  ],
  encaminhar_humano: [
    "Claro, já pausei a etapa automática e sinalizei sua conversa pro Ryan te responder diretamente.",
    "Sem problema. Deixei seu atendimento separado pro Ryan continuar com você por aqui.",
    "Beleza, encaminhei direto pro Ryan assumir sua conversa.",
  ],
  simplificar_explicacao: [
    "Deixa eu falar bem simples: a gente compara o contrato consignado que você já paga hoje com o que o banco oferece agora. Se não melhorar de verdade, não recomendamos fechar.",
    "Em resumo direto: não é sair criando dívida nova sem explicar. Conferimos o contrato atual pra ver se existe condição melhor, com tudo por escrito antes de decidir.",
    "Pra ficar fácil: olhamos o que você já tem no banco hoje e mostramos opções reais — prazo, parcela e custos — só pra você avaliar com calma.",
  ],
  explicar_com_exemplo: [
    "Por exemplo: se alguém já paga um consignado, a análise confere se dá pra melhorar a taxa ou reorganizar o contrato sem esconder prazo nem custo total. Tudo só avança se compensar.",
    "Funciona parecido com revisar um plano antigo: comparamos a condição atual com as opções vigentes do banco e mostramos os prós e contras antes de qualquer assinatura.",
  ],
  comparar_condicoes: [
    "A consulta inicial não exige pagamento adiantado. Se houver fechamento de redução, a prestação de serviço (40%) e o valor líquido (60%) vêm discriminados por escrito antes da assinatura, junto com prazo e custo total.",
    "Mostramos sempre lado a lado: prazo total, parcela, valor bruto, remuneração da consultoria e líquido que fica pra você. Nada fica escondido.",
  ],
  solicitar_autorizacao_simulacao: [
    "Pra não chutar nenhum número, só consigo ver o seu caso real com a simulação oficial. Você autoriza solicitar a simulação?",
    "Cada contrato dá um resultado diferente no banco. Quer que eu peça a simulação oficial pra você comparar sem compromisso?",
  ],
  apresentar_opcoes: [
    "Temos as opções da sua simulação prontas pra comparar com calma. Quer que eu destaque primeiro a diferença entre prazo, parcela e líquido?",
  ],
  confirmar_entendimento: [
    "Faz todo sentido analisar com calma. Ficou alguma dúvida sobre prazo, parcela ou custos que eu possa esclarecer antes de qualquer passo?",
    "Tranquilo demais. Se quiser confirmar algum detalhe antes de decidir ou conversar em casa, estou por aqui.",
  ],
  solicitar_documentacao: [
    "Combinado! Pra conferência final, vamos um documento por vez pra ficar simples. Quando estiver confortável, pode começar pelo documento de identidade?",
  ],
  pergunta_esclarecimento: [
    "Só pra te responder certinho: você prefere priorizar reduzir o valor mensal da parcela ou verificar se existe possibilidade de liberar um troco?",
    "Pra eu ir direto ao ponto: qual é sua principal dúvida agora sobre o contrato consignado?",
  ],
  // ZERO menção espontânea a Pix/senha/biometria aqui!
  responder_duvida_direta: [
    "A gente analisa o contrato consignado que você já paga hoje e compara com as opções oficiais do banco, sem prometer valores antes da simulação.",
    "A Capital Cred atua como correspondente bancário, não somos funcionários diretos do Santander. Toda decisão depende dos números reais da simulação oficial.",
    "Nosso foco é verificar se existe condição melhor no seu contrato consignado atual, mostrando prazo, parcela e custos abertos antes de qualquer assinatura.",
  ],
};

const TEXTOS_OBJECAO_ESPECIFICOS = {
  medo_golpe: TEXTOS_ABERTURA.medo_golpe,
  desconfianca_empresa: [
    "Aqui é a etapa automatizada do atendimento do Ryan, na Capital Cred. Não somos funcionários diretos do Santander — atuamos como correspondente bancário, e seu contato está numa lista comercial nossa (sai na hora se preferir).",
    "Você fala com o atendimento automatizado do Ryan, consultor financeiro da Capital Cred (correspondente bancário). Se quiser sair da lista ou falar direto com ele, é só avisar.",
  ],
  receio_documentos: [
    "Respeito totalmente não querer mandar documento por aqui. Já sinalizei pro Ryan ver com você qual é o canal mais confortável e seguro, sem pressão.",
  ],
  duvida_aumento_parcela: [
    "Não consigo afirmar que a parcela não aumenta antes da simulação oficial do banco. A análise mostra o valor exato da parcela pra você comparar com o contrato atual antes de decidir.",
    "Cada contrato dá um resultado diferente — nunca chutamos se a parcela muda sem olhar a simulação oficial. Tudo é mostrado por escrito antes de qualquer assinatura.",
  ],
  preocupacao_prazo: [
    "Pode aumentar o prazo dependendo da opção escolhida, e nunca escondemos isso. Na simulação mostramos prazo total, parcela e custo completo pra você comparar antes de decidir.",
    "Manter a parcela mensal não significa que o prazo ficou igual. Por isso sempre mostramos o prazo inteiro aberto antes de qualquer confirmação.",
  ],
  questionamento_remuneracao: [
    "Não existe cobrança antecipada pra fazer a consulta inicial. Se houver fechamento numa redução, a prestação de serviço (40%) e o valor líquido do cliente (60%) aparecem discriminados por escrito antes de assinar.",
    "Zero pagamento adiantado pra olhar as opções. A PS de 40% remunera a análise, simulação e condução com o banco, sempre discriminada antes do aceite — e se não fechar, não paga nada.",
  ],
  comparacao_proposta_banco: [
    "Pode conferir direto no seu banco, inclusive é um ótimo caminho. Se depois quiser comparar a proposta deles com a nossa análise lado a lado, estou por aqui.",
  ],
  experiencia_negativa_anterior: [
    "Sinto muito que você tenha passado por isso antes. Por aqui nada é fechado sem você ler prazo, parcela e custos por escrito, e qualquer assinatura é direto no link oficial do banco.",
  ],
  consultar_familiares: [
    "Faz todo sentido conversar com a família antes de decidir. Sem pressa nenhuma: quando vocês conversarem e tiverem dúvidas, só chamar por aqui.",
  ],
  tempo_para_pensar: [
    "Tranquilo, pode pensar no seu tempo. Sem pressão nenhuma por aqui — quando quiser retomar, é só mandar mensagem.",
  ],
  motivo_contato: TEXTOS_ABERTURA.motivo_contato,
  produto_nao_autorizado: [
    "Não trabalhamos com garantia de imóvel ou veículo. Nosso foco é exclusivamente revisão e análise de crédito consignado em folha.",
  ],
  garantia_aprovacao: [
    "Não consigo garantir aprovação na hora nem as melhores taxas antes do banco analisar. Posso pedir a simulação oficial pra você avaliar números reais.",
  ],
  opt_out: [
    "Tudo bem, já tirei seu contato da lista e não vamos mais mandar mensagem por aqui.",
  ],
  recusa_encerramento: [
    "Tudo bem, respeito sua decisão. Obrigado por avisar e fico à disposição se precisar algum dia.",
  ],
  // 8 objeções inéditas / improvisação (Seção 11) — 100% honestas
  ja_paguei_metade_recomecar: [FRAGMENTOS_PERGUNTA.por_que_recomecar],
  vantagem_com_ps_40: [FRAGMENTOS_PERGUNTA.vantagem_com_ps_40],
  resolver_sozinho_banco: [FRAGMENTOS_PERGUNTA.resolver_sozinho_banco],
  quero_diminuir_parcela_nao_dinheiro: [FRAGMENTOS_PERGUNTA.diminuir_parcela_sem_troco],
  taxa_diminui_prazo_aumenta: [FRAGMENTOS_PERGUNTA.taxa_vs_prazo],
  nao_fechar_fico_devendo: [FRAGMENTOS_PERGUNTA.sem_compromisso_divida],
  quanto_pago_total_fim: [FRAGMENTOS_PERGUNTA.custo_total],
  oferecendo_dinheiro_ou_aumentando_divida: [FRAGMENTOS_PERGUNTA.dinheiro_ou_mais_divida],
  // 11 novas objeções oficiais da entrevista com Ryan (25 no total)
  quase_terminando_pagar: [
    "Olha, nesse caso precisa comparar direitinho o que ainda falta pagar no contrato atual com o novo prazo completo. Parcela já paga não volta como dinheiro recuperado — se reiniciar o prazo não compensar pro seu bolso, o mais certo é deixar terminar como está.",
  ],
  valor_muito_baixo: [
    "Entendo você achar baixo. A gente pode olhar as alternativas disponíveis na própria simulação (120 ou 144 meses), sem inventar valor novo — e se continuar não atendendo sua necessidade, não tem problema nenhum não seguir.",
  ],
  preciso_valor_maior: [
    "Olha, consigo conferir se a simulação atual já tem opção entre 120 e 144 meses. Pra considerar qualquer uso de margem adicional eu preciso da sua autorização específica antes — não mexo na sua margem nem aumento seu endividamento automaticamente. Se quiser, chamo o Ryan pra avaliar com você.",
  ],
  isso_e_refinanciamento: [
    "Sim, deixa eu te explicar direitinho: é uma análise de refinanciamento com revisão da taxa do contrato consignado existente. A referência comercial de 1,40% ao mês só entra quando disponível e confirmada para aquela operação, e sempre avisamos quando há reinício ou extensão do prazo.",
  ],
  outra_empresa_ofereceu_mais: [
    "Tranquilo, é bom comparar mesmo. Olha sempre os números completos lado a lado: valor líquido real que cai pra você (após qualquer repasse), parcela mensal, prazo total (120 ou 144 meses) e custo total/CET. Se quiser, pode ficar à vontade pra olhar com calma.",
  ],
  ocupado_agora: [
    "Opa, tranquilo demais! Não vou te atrapalhar agora. Qual melhor horário pra gente retomar por aqui?",
  ],
  deixar_outro_mes: [
    "Sem problema, respeito seu tempo e planejamento. Se quiser que eu te chame no próximo mês, só confirmar aqui que anoto — sem urgência nem pressão.",
  ],
  quero_cancelar: [
    "Tudo bem, já cancelei por aqui e parei qualquer acompanhamento automático. Obrigado por avisar e fico à disposição se precisar um dia.",
  ],
  nao_quero_usar_margem: [
    "Perfeito, anotado! Sua margem adicional NÃO vai ser usada. Só consideramos margem mediante pedido e autorização específica sua.",
  ],
  quero_entender_contrato: [
    "Deixa eu te explicar direitinho em linguagem simples: olhamos o saldo devedor atual, sua parcela, quantas parcelas faltam e a taxa vigente pra comparar com as opções da simulação. Qual ponto do contrato você quer ver primeiro?",
  ],
  por_que_120_e_144: [
    "São os prazos disponíveis na operação (120 e 144 meses). Em 144 meses o valor liberado pode mudar em relação a 120, mas o tempo pagando e o custo total ao final também aumentam — por isso sempre mostramos os dois lado a lado pra você decidir com calma.",
  ],
};

export const ehRespostaTruncada = ehRespostaTruncadaCentral;

function mapearTopicosConhecimento(objecaoCategoria, perguntas = [], aberturaTipo = null) {
  const topicos = new Set(["consultoria", "analise_consignado"]);
  if (aberturaTipo === "medo_golpe" || objecaoCategoria === "medo_golpe") topicos.add("seguranca_conferencia");
  if (objecaoCategoria === "questionamento_remuneracao" || objecaoCategoria === "vantagem_com_ps_40" || objecaoCategoria === "nao_fechar_fico_devendo") {
    topicos.add("bruto_liquido_ps");
  }
  if (["preocupacao_prazo", "taxa_diminui_prazo_aumenta", "ja_paguei_metade_recomecar", "quanto_pago_total_fim", "oferecendo_dinheiro_ou_aumentando_divida"].includes(objecaoCategoria)) {
    topicos.add("impacto_extensao_prazo");
    topicos.add("refinanciamento");
  }
  if (["duvida_aumento_parcela", "quero_diminuir_parcela_nao_dinheiro", "interesse_reduzir_parcela", "interesse_obter_valor"].includes(objecaoCategoria)) {
    topicos.add("saldo_parcela_liberacao");
  }
  if (perguntas.includes("documentos_necessarios")) topicos.add("documentacao_convenio");
  if (perguntas.includes("tempo_processo")) topicos.add("acompanhamento");
  return [...topicos];
}

function avaliarDadosSimulacao(memoria = {}, conversa = {}) {
  const disponiveis = [];
  const faltantes = [];
  const temNome = Boolean(memoria?.nome || conversa?.nome);
  const temCpf = Boolean(memoria?.cpf || conversa?.cpf || memoria?.cpfMascarado);
  const temBanco = Boolean(memoria?.banco || conversa?.banco || memoria?.simulacao?.banco);
  const temConvenio = Boolean(memoria?.convenio || conversa?.convenio);

  if (temNome) disponiveis.push("nome");
  else faltantes.push("nome completo");

  if (temCpf) disponiveis.push("cpf");
  else faltantes.push("CPF");

  if (temBanco) disponiveis.push("banco");
  else faltantes.push("banco do contrato");

  if (temConvenio) disponiveis.push("convenio");
  else faltantes.push("convênio");

  return { disponiveis, faltantes, completos: faltantes.length === 0 };
}

/**
 * Avalia estratégias seguindo HIERARQUIA DETERMINÍSTICA DE PRIORIDADE (Seção 4).
 * Penalidade por repetição NUNCA rebaixa etapa prioritária nem causa transição errada!
 */
export function planejarMelhorEstrategia({
  estadoCerebro = {},
  mensagem = "",
  memoria = {},
  conversa = {},
  objecao = null,
  sinalFechamento = null,
  experiencias = [],
  simulacaoValida = false,
  optOutAtivo = false,
  humanaAtiva = false,
  aberturaInfo = null,
  perguntasInfo = null,
  statusEnvioAllana = null, // "nao_enviada" | "preparada_aguardando_envio" | "enviada_confirmada"
} = {}) {
  const estado = estadoCerebro || {};
  const jaSeApresentou = Boolean(estado.jaSeApresentou || conversa?.ja_se_apresentou);
  const identidadeConfirmada = Boolean(estado.identidadeConfirmada || conversa?.identidade_confirmada || memoria?.identidadeConfirmada);
  const autExistentes = new Set(estado.autorizacoesExistentes || []);
  const jaAutorizouSimulacao = Boolean(autExistentes.has("simulacao") || estado.autorizacaoSimulacao?.concedida || memoria?.autorizouSimulacao);

  const abertura = aberturaInfo || (mensagem ? classificarAberturaComercial(mensagem, { jaSeApresentou, identidadeConfirmada }) : { ehAbertura: false });
  const perguntas = perguntasInfo || (mensagem ? extrairPerguntasPendentes(mensagem, estado.perguntasPendentes || []) : { novasNoTurno: [], todasPendentes: estado.perguntasPendentes || [], ehMultipla: false });

  // NÍVEL 1 — OPT-OUT (prioridade máxima absoluta)
  if (optOutAtivo || objecao?.categoria === "opt_out") {
    return {
      estrategia: "encerrar_respeitosamente",
      prioridade: 1,
      alternativasAvaliadas: [{ estrategia: "encerrar_respeitosamente", score: 100 }],
      confianca: 0.99,
      resolveDuvida: "pedido_descadastramento",
      aberturaTipo: null,
      perguntasResponder: [],
      perguntasRespondidasAgora: [],
      novasPerguntas: [],
      topicosConhecimento: ["consultoria"],
      justificativaResumida: "Nível 1: opt-out tem prioridade máxima absoluta.",
    };
  }

  // NÍVEL 2 — ENCAMINHAR HUMANO (pedido explícito ou receio de documentos)
  if (humanaAtiva || objecao?.exigeHumano) {
    return {
      estrategia: "encaminhar_humano",
      prioridade: 2,
      alternativasAvaliadas: [{ estrategia: "encaminhar_humano", score: 98 }],
      confianca: 0.96,
      resolveDuvida: objecao?.duvidaPrincipal || "atendimento_humano_solicitado",
      aberturaTipo: null,
      perguntasResponder: [],
      perguntasRespondidasAgora: [],
      novasPerguntas: [],
      topicosConhecimento: ["consultoria", "documentacao_convenio"],
      justificativaResumida: "Nível 2: encaminhamento humano imediato.",
    };
  }

  // NÍVEL 3 — RECUSA / ENCERRAMENTO
  if (objecao?.exigeRespeitoRecusa) {
    return {
      estrategia: "encerrar_respeitosamente",
      prioridade: 3,
      alternativasAvaliadas: [{ estrategia: "encerrar_respeitosamente", score: 95 }],
      confianca: 0.93,
      resolveDuvida: objecao.duvidaPrincipal,
      aberturaTipo: null,
      perguntasResponder: [],
      perguntasRespondidasAgora: [],
      novasPerguntas: [],
      topicosConhecimento: ["consultoria"],
      justificativaResumida: "Nível 3: recusa respeitada imediatamente sem insistência.",
    };
  }

  // NÍVEL 4 — PROCESSAR AUTORIZAÇÃO DE SIMULAÇÃO (fluxo de 7 passos!)
  // Nunca re-pede autorização quando já concedida!
  const autorizouAgora = sinalFechamento?.estagio === "autorizacao" && sinalFechamento?.escopoAutorizacao !== "escolha_alternativa";
  const temDadosNovosPosAut = jaAutorizouSimulacao && !simulacaoValida && (perguntas.novasNoTurno.length === 0) && !objecao?.categoria;
  if (autorizouAgora || (temDadosNovosPosAut && !estado.autorizacaoSimulacao?.solicitacaoAllanaPreparada)) {
    const dadosSim = avaliarDadosSimulacao(memoria, conversa);
    const solicitacaoAllana = dadosSim.completos
      ? {
          idempotencyKey: `allana_${estado.idConversa || conversa?.id || "sem_id"}_sim_1`,
          linhas: [
            String(memoria?.nome || conversa?.nome || "[NOME]"),
            String(memoria?.cpf || conversa?.cpf || memoria?.cpfMascarado || "[CPF]"),
            String(memoria?.banco || conversa?.banco || "[BANCO]"),
          ],
          status: statusEnvioAllana === "enviada_confirmada" ? "enviada_confirmada" : "preparada_aguardando_envio",
        }
      : null;

    return {
      estrategia: "processar_autorizacao_simulacao",
      prioridade: 4,
      alternativasAvaliadas: [{ estrategia: "processar_autorizacao_simulacao", score: 96 }],
      confianca: 0.96,
      resolveDuvida: null,
      autorizacaoRegistrada: "simulacao",
      dadosDisponiveisSimulacao: dadosSim.disponiveis,
      dadosFaltantesSimulacao: dadosSim.faltantes,
      solicitacaoAllanaPreparada: solicitacaoAllana,
      statusAllana: solicitacaoAllana ? solicitacaoAllana.status : "aguardando_dados",
      aberturaTipo: null,
      perguntasResponder: perguntas.novasNoTurno,
      perguntasRespondidasAgora: perguntas.novasNoTurno,
      novasPerguntas: perguntas.novasNoTurno,
      topicosConhecimento: ["analise_consignado", "acompanhamento"],
      justificativaResumida: dadosSim.completos
        ? `Nível 4: autorização válida registrada; 1 solicitação Allana ${solicitacaoAllana.status} (nunca re-pedir autorização).`
        : `Nível 4: autorização válida registrada; pedindo somente dados faltantes: ${dadosSim.faltantes.join(", ")}.`,
    };
  }

  // NÍVEL 5 — MÚLTIPLAS PERGUNTAS NO TURNO (resolve TODAS antes de avançar!)
  if (perguntas.novasNoTurno.length >= 2) {
    return {
      estrategia: "responder_multiplas_perguntas",
      prioridade: 5,
      alternativasAvaliadas: [{ estrategia: "responder_multiplas_perguntas", score: 95 }],
      confianca: 0.94,
      resolveDuvida: objecao?.duvidaPrincipal || null,
      aberturaTipo: abertura?.ehAbertura ? abertura.tipo : null,
      confirmaIdentidade: Boolean(abertura?.confirmaIdentidade),
      apresentacaoRealizada: Boolean(abertura?.ehAbertura),
      perguntasResponder: perguntas.novasNoTurno,
      perguntasRespondidasAgora: perguntas.novasNoTurno,
      novasPerguntas: perguntas.novasNoTurno,
      topicosConhecimento: mapearTopicosConhecimento(objecao?.categoria, perguntas.novasNoTurno, abertura?.tipo),
      justificativaResumida: `Nível 5: resolvendo ${perguntas.novasNoTurno.length} perguntas distintas (${perguntas.novasNoTurno.join(", ")}) antes de avançar.`,
    };
  }

  // NÍVEL 6 — ABERTURA COMERCIAL CONTEXTUAL (10 tipos diferenciados, zero Pix espontâneo!)
  if (abertura?.ehAbertura && (!jaSeApresentou || ["quem_e", "motivo_contato", "origem_numero", "quem_passou_contato", "trabalha_santander", "medo_golpe", "o_que_voce_quer"].includes(abertura.tipo))) {
    return {
      estrategia: "responder_abertura_contextual",
      prioridade: 6,
      alternativasAvaliadas: [{ estrategia: "responder_abertura_contextual", score: 93 }],
      confianca: 0.93,
      resolveDuvida: objecao?.duvidaPrincipal || abertura.tipo,
      aberturaTipo: abertura.tipo,
      confirmaIdentidade: Boolean(abertura.confirmaIdentidade),
      apresentacaoRealizada: true,
      perguntasResponder: perguntas.novasNoTurno,
      perguntasRespondidasAgora: perguntas.novasNoTurno,
      novasPerguntas: perguntas.novasNoTurno,
      topicosConhecimento: mapearTopicosConhecimento(objecao?.categoria, perguntas.novasNoTurno, abertura.tipo),
      justificativaResumida: `Nível 6: abertura semântica '${abertura.tipo}' (permiteSeguranca=${abertura.permiteMencaoSeguranca}).`,
    };
  }

  // NÍVEL 8 (PROPOSTA / DOCUMENTAÇÃO / CRM) quando já há simulação validada e cliente avançando
  // Pré-requisito estrito da Missão 04.5: se `exigirSolicitacaoParaProposta` estiver ativo,
  // bloqueia avanço sem autorização concedida E solicitação registrada!
  const temSolicitacaoRegistrada = Boolean(
    estado.autorizacaoSimulacao?.solicitacaoAllanaPreparada ||
      memoria?.simulacao?.requestId ||
      memoria?.solicitacaoAllanaRegistrada
  );
  const podeApresentarSimulacao =
    simulacaoValida && (!memoria?.exigirSolicitacaoParaProposta || (jaAutorizouSimulacao && temSolicitacaoRegistrada));

  if (podeApresentarSimulacao && (sinalFechamento?.estagio === "aceite_informado" || memoria?.aceitouCondicoes)) {
    const docsEstados = {};
    const docsObr = ["documento_identidade", "comprovante_residencia", "contracheque", "dados_bancarios_santander"];
    const normTipo = (t) => (t === "contracheque_ou_extrato" ? "contracheque" : t);
    for (const tipo of docsObr) {
      docsEstados[tipo] = estado.documentacao?.estadosPorTipo?.[tipo]
        ? structuredClone(estado.documentacao.estadosPorTipo[tipo])
        : { tipo, status: "pendente", arquivoId: null, mimeType: null, motivoRejeicao: null, atualizadoEm: null };
    }
    const exigirArq = Boolean(memoria?.exigirArquivoReal);
    let ultimoRecebidoAgora = null;
    let ultimoRejeitadoAgora = null;
    let tentouTextoSemAnexo = null;

    for (const item of Array.isArray(memoria?.documentosRecebidos) ? memoria.documentosRecebidos : []) {
      const tipo = normTipo(typeof item === "string" ? item : item?.tipo);
      if (!docsObr.includes(tipo)) continue;
      if (typeof item === "string") {
        if (!exigirArq && docsEstados[tipo].status === "pendente") {
          docsEstados[tipo] = { tipo, status: "validado", arquivoId: `legado_${tipo}`, mimeType: null, motivoRejeicao: null, atualizadoEm: new Date().toISOString() };
          ultimoRecebidoAgora = tipo;
        }
        continue;
      }
      if (item.status === "rejeitado") {
        docsEstados[tipo] = { tipo, status: "rejeitado", arquivoId: item.arquivoId || null, mimeType: item.mimeType || null, motivoRejeicao: item.motivoRejeicao || "documento_ilegivel_ou_incorreto", atualizadoEm: new Date().toISOString() };
        ultimoRejeitadoAgora = { tipo, motivo: docsEstados[tipo].motivoRejeicao };
        if (ultimoRecebidoAgora === tipo) ultimoRecebidoAgora = null;
      } else if (item.arquivoId || tipo === "dados_bancarios_santander") {
        if (!["recebido_arquivo", "classificado", "validado"].includes(docsEstados[tipo].status)) {
          ultimoRecebidoAgora = tipo;
        }
        docsEstados[tipo] = { tipo, status: item.status || "validado", arquivoId: item.arquivoId || null, mimeType: item.mimeType || null, motivoRejeicao: null, atualizadoEm: new Date().toISOString() };
        if (ultimoRejeitadoAgora?.tipo === tipo) ultimoRejeitadoAgora = null;
      }
    }

    // Regra anti-falso-recebimento: texto dizendo "segue documento" SEM anexo real!
    if (exigirArq && !ultimoRecebidoAgora && !ultimoRejeitadoAgora) {
      const mTextoDoc = mensagem.match(/\b(rg|cnh|identidade|comprovante\s+de\s+endere[cç]o|resid[eê]ncia|contracheque|holerite)\b/i);
      const afirmaEnvio = /\b(?:segue|enviei|mandei|aqui\s+est[aá]|ta\s+ai|t[aá]\s+a[ií])\b/i.test(mensagem);
      if (mTextoDoc && afirmaEnvio && !/\d{3,4}.*\d{4,}/.test(mensagem)) {
        const mapa = { rg: "documento_identidade", cnh: "documento_identidade", identidade: "documento_identidade", "comprovante de endereco": "comprovante_residencia", "comprovante de endereço": "comprovante_residencia", residencia: "comprovante_residencia", residência: "comprovante_residencia", contracheque: "contracheque", holerite: "contracheque" };
        tentouTextoSemAnexo = mapa[mTextoDoc[1].toLowerCase()] || "documento_identidade";
      }
    }

    const docsRecebidosValidos = docsObr.filter((t) =>
      ["recebido_arquivo", "classificado", "validado"].includes(docsEstados[t].status)
    );
    const docsRejeitados = docsObr.filter((t) => docsEstados[t].status === "rejeitado");
    const docsPendentes = docsObr.filter((t) => !docsRecebidosValidos.includes(t));

    const planoFech = prepararPlanoFechamento({
      proposta: memoria?.simulacao,
      memoria,
      documentosRecebidos: docsRecebidosValidos,
      documentosObrigatorios: docsObr,
      nomeCliente: memoria?.nome || conversa?.nome || "",
    });
    if (docsRejeitados.length > 0) {
      planoFech.documentacaoCompleta = false;
      planoFech.dossieCrm.prontoParaRevisaoManual = false;
    }

    return {
      estrategia: "coletar_e_preparar_crm",
      prioridade: 8,
      alternativasAvaliadas: [{ estrategia: "coletar_e_preparar_crm", score: 94 }],
      confianca: 0.94,
      resolveDuvida: null,
      planoFechamento: planoFech,
      estadosDocumentosAtualizados: docsEstados,
      ultimoDocumentoRecebidoAgora: ultimoRecebidoAgora,
      ultimoDocumentoRejeitadoAgora: ultimoRejeitadoAgora,
      tentouTextoSemAnexo,
      textoCorrentista: planoFech.rascunhoTextoCorrentista,
      dossieCrmPronto: planoFech.dossieCrm.prontoParaRevisaoManual,
      revisaoHumanaSolicitada: planoFech.dossieCrm.prontoParaRevisaoManual,
      topicosConhecimento: ["documentacao_convenio", "formalizacao", "bruto_liquido_ps"],
      justificativaResumida: planoFech.documentacaoCompleta
        ? "Nível 8: os 4 documentos básicos validados; texto correntista oficial e dossiê CRM preparados para revisão humana do Ryan (não é venda concluída)."
        : `Nível 8: solicitando apenas pendências (${planoFech.documentosPendentes.join(", ")}).`,
    };
  }

  if (
    podeApresentarSimulacao &&
    !memoria?.aceitouCondicoes &&
    (sinalFechamento?.estagio === "escolha_proposta" ||
      (sinalFechamento?.estagio === "interesse" && !objecao?.categoria) ||
      /\b(?:resultado\s+da\s+(?:minha\s+)?simula|chegou\s+(?:a\s+|o\s+)?(?:minha\s+)?(?:simula|proposta|retorno)|quanto\s+(?:deu|ficou)\s+a\s+simula)\b/i.test(mensagem))
  ) {
    return {
      estrategia: "analisar_e_apresentar_proposta",
      prioridade: 8,
      alternativasAvaliadas: [{ estrategia: "analisar_e_apresentar_proposta", score: 92 }],
      confianca: 0.92,
      resolveDuvida: null,
      topicosConhecimento: ["bruto_liquido_ps", "impacto_extensao_prazo", "formalizacao"],
      justificativaResumida: "Nível 8: apresentando TODAS as opções da proposta com custo total das parcelas (distinto do CET), bruto, 60% líquido e 40% repasse.",
    };
  }

  // NÍVEL 7 — OBJEÇÕES / DÚVIDAS / IMPROVISAÇÃO HONESTA
  const usadas = new Set((estado.estrategiasUtilizadas || []).slice(-2));
  const candidatos = [];

  if (objecao?.categoria === "dificuldade_entender") {
    candidatos.push(
      { estrategia: "simplificar_explicacao", base: 92 },
      { estrategia: "explicar_com_exemplo", base: 86 }
    );
  } else if (
    ["questionamento_remuneracao", "comparacao_proposta_banco", "vantagem_com_ps_40", "resolver_sozinho_banco"].includes(objecao?.categoria)
  ) {
    candidatos.push(
      { estrategia: "comparar_condicoes", base: 91 },
      { estrategia: "responder_duvida_direta", base: 84 }
    );
  } else if (objecao?.categoria === "consultar_familiares" || objecao?.categoria === "tempo_para_pensar") {
    candidatos.push(
      { estrategia: "confirmar_entendimento", base: 90 },
      { estrategia: "encerrar_respeitosamente", base: 75 }
    );
  } else if (objecao?.categoria === "interesse_obter_valor" && !simulacaoValida) {
    candidatos.push(
      {
        estrategia: jaAutorizouSimulacao ? "responder_duvida_direta" : "solicitar_autorizacao_simulacao",
        base: 92,
      },
      { estrategia: "responder_duvida_direta", base: 80 }
    );
  } else if (objecao?.categoria) {
    candidatos.push(
      { estrategia: "responder_duvida_direta", base: 90 },
      { estrategia: "explicar_com_exemplo", base: 82 }
    );
  } else if (perguntas.novasNoTurno.length === 1) {
    candidatos.push({ estrategia: "responder_multiplas_perguntas", base: 90 });
  } else if (sinalFechamento?.estagio === "interesse") {
    candidatos.push({
      estrategia: simulacaoValida ? "analisar_e_apresentar_proposta" : (jaAutorizouSimulacao ? "responder_duvida_direta" : "solicitar_autorizacao_simulacao"),
      base: 89,
    });
  } else {
    candidatos.push(
      { estrategia: "pergunta_esclarecimento", base: 78 },
      { estrategia: "responder_duvida_direta", base: 76 }
    );
  }

  // Boost leve por experiências bem-sucedidas; penalidade de repetição SOMENTE dentro do mesmo nível!
  const boas = new Set(
    (experiencias || [])
      .filter((e) => ["venda_concluida", "objecao_resolvida", "atendimento_exemplar"].includes(e.classificacao))
      .map((e) => e.estrategiaUtilizada)
  );

  const avaliadas = candidatos
    .filter((c) => !(jaAutorizouSimulacao && c.estrategia === "solicitar_autorizacao_simulacao"))
    .map((c) => {
      let score = c.base;
      if (usadas.has(c.estrategia)) score -= 8; // penalidade suave — nunca muda de etapa!
      if (boas.has(c.estrategia)) score += 6;
      return { estrategia: c.estrategia, score };
    });

  if (!avaliadas.length) {
    avaliadas.push({ estrategia: "responder_duvida_direta", score: 80 });
  }
  avaliadas.sort((a, b) => b.score - a.score);
  const melhor = avaliadas[0];

  return {
    estrategia: melhor.estrategia,
    prioridade: 7,
    alternativasAvaliadas: avaliadas,
    confianca: Math.min(0.96, Math.max(0.55, Math.round((melhor.score / 100) * 100) / 100)),
    resolveDuvida: objecao?.duvidaPrincipal || null,
    aberturaTipo: null,
    perguntasResponder: perguntas.novasNoTurno,
    perguntasRespondidasAgora: perguntas.novasNoTurno,
    novasPerguntas: perguntas.novasNoTurno,
    topicosConhecimento: mapearTopicosConhecimento(objecao?.categoria, perguntas.novasNoTurno, abertura?.tipo),
    justificativaResumida: `Nível 7: '${melhor.estrategia}' (${melhor.score} pts)${jaAutorizouSimulacao ? " [aut_sim_ativa: bloqueado re-pedir]" : ""}.`,
  };
}

function montarTextoDeterministicoPlano({
  planoEstrategia,
  objecao,
  memoria = {},
  conversa = {},
  historicoBot = [],
}) {
  const est = planoEstrategia.estrategia;

  if (est === "responder_abertura_contextual" && planoEstrategia.aberturaTipo) {
    const pool = TEXTOS_ABERTURA[planoEstrategia.aberturaTipo] || TEXTOS_ABERTURA.motivo_contato;
    return escolherRespostaSemRepetirIntraConversa(pool, historicoBot, { jaSeApresentou: false });
  }

  if (est === "responder_multiplas_perguntas" && planoEstrategia.perguntasResponder?.length) {
    const partes = planoEstrategia.perguntasResponder
      .map((id) => FRAGMENTOS_PERGUNTA[id])
      .filter(Boolean);
    if (partes.length) {
      return partes.join(" ");
    }
  }

  if (est === "processar_autorizacao_simulacao") {
    const faltantes = planoEstrategia.dadosFaltantesSimulacao || [];
    if (faltantes.length > 0) {
      return `Perfeito, registrei sua autorização pra simulação. Pra preparar a solicitação certinho, me confirma apenas: ${faltantes.join(", ")}.`;
    }
    if (planoEstrategia.statusAllana === "enviada_confirmada") {
      return "Autorização registrada e sua solicitação de simulação já foi enviada para análise. Assim que houver retorno, te aviso por aqui com os números abertos.";
    }
    return "Autorização registrada! Já deixei sua solicitação única de simulação preparada com seus dados — ela ainda aguarda envio/confirmação na fila da análise. Assim que avançar, te atualizo aqui.";
  }

  if (est === "analisar_e_apresentar_proposta") {
    const sim = memoria?.simulacao;
    if (!sim || sim.desfavoravel) {
      return "Olha, analisando o retorno oficial, essa opção NÃO compensa pro seu caso porque estende o prazo sem melhorar sua condição de verdade. Recomendo manter seu contrato atual.";
    }
    const opcoes = Array.isArray(sim.alternativas) && sim.alternativas.length > 0 ? sim.alternativas : [sim];
    const fmtBRL = (centavos) =>
      `R$ ${(centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const paraCentavos = (v) => {
      if (typeof v === "number" && Number.isFinite(v)) return Math.round(v * 100);
      const n = Number(String(v || "").replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", "."));
      return Number.isFinite(n) ? Math.round(n * 100) : 0;
    };

    const linhasOpcoes = [];
    for (const op of opcoes) {
      const calc = calcularReducaoCapitalCred(Number(op.reducaoTotal ?? op.valorBruto ?? 0));
      if (!calc?.valido) continue;
      const meses = Number(String(op.prazo || "").replace(/\D/g, "")) || 0;
      const parcelaCent = paraCentavos(op.parcela);
      const custoTotalCent = meses > 0 && parcelaCent > 0 ? meses * parcelaCent : 0;
      const custoTotalTxt = custoTotalCent > 0
        ? ` | Custo total das parcelas (${meses}x): ${fmtBRL(custoTotalCent)} (soma das parcelas; não é o CET)`
        : "";
      const taxaTxt = op.taxaConfirmada ? ` | Taxa confirmada: ${op.taxaConfirmada}` : " | Taxa sujeita à confirmação bancária";
      const cetTxt = op.cet ? ` | CET: ${op.cet}` : "";
      linhasOpcoes.push(
        `• ${op.prazo || "Prazo a confirmar"}: parcela ${op.parcela || "[CONFERIR]"} | bruto ${calc.totalFormatado} | líquido cliente (60%) ${calc.clienteFormatado} | repasse empresa (40%) ${calc.empresaFormatado}${custoTotalTxt}${taxaTxt}${cetTxt}`
      );
    }

    if (linhasOpcoes.length > 0) {
      const parcAntTxt = sim.parcelaAnterior ? ` Parcela anterior: ${sim.parcelaAnterior}.` : "";
      const restTxt = sim.parcelasRestantes ? ` Parcelas restantes atuais: ${sim.parcelasRestantes}.` : "";
      return (
        `Resultado da simulação (sujeito à confirmação bancária):${parcAntTxt}${restTxt}\n` +
        linhasOpcoes.join("\n") +
        `\nDúvidas detalhadas sobre a remuneração da empresa encaminhamos ao gerente antes de qualquer compromisso. Pode ficar à vontade pra olhar com calma — qual opção quer avaliar?`
      );
    }
    return "Recebemos o retorno da simulação. Vou destacar bruto, líquido (60%), repasse informado (40%), parcelas, custo total das parcelas (distinto do CET) e prazo (120 ou 144 meses) pra você avaliar com calma — tudo sujeito à confirmação bancária.";
  }

  if (est === "coletar_e_preparar_crm") {
    const pf = planoEstrategia.planoFechamento;
    const nomesDoc = {
      documento_identidade: "documento de identificação com foto (RG ou CNH)",
      comprovante_residencia: "comprovante de endereço",
      contracheque: "contracheque",
      dados_bancarios_santander: "agência e conta Santander",
    };

    if (planoEstrategia.tentouTextoSemAnexo) {
      const alvo = nomesDoc[planoEstrategia.tentouTextoSemAnexo] || "documento";
      return `Vi sua mensagem, mas o arquivo ainda não chegou por aqui — só texto não substitui o documento. Pode me enviar a foto ou PDF do ${alvo}? Nunca pedimos senha, token ou CVV.`;
    }

    if (planoEstrategia.ultimoDocumentoRejeitadoAgora) {
      const rej = planoEstrategia.ultimoDocumentoRejeitadoAgora;
      const alvo = nomesDoc[rej.tipo] || rej.tipo;
      return `Recebi o arquivo de ${alvo}, mas precisei recusar pra conferência (${rej.motivo}). Pode reenviar uma foto mais nítida ou o arquivo correto do ${alvo}?`;
    }

    if (pf?.documentacaoCompleta) {
      const ult = planoEstrategia.ultimoDocumentoRecebidoAgora;
      const confUlt = ult ? `Recebi e validei seu ${nomesDoc[ult] || ult}! ` : "";
      return `${confUlt}Agora os 4 documentos básicos estão completos e conferidos. Preparei o texto correntista oficial e o resumo pra revisão humana do Ryan (estado PRONTO_PARA_CORESYS). A transferência ao CoreSys é manual e ainda não é venda concluída.`;
    }

    const proximoDoc = pf?.documentosPendentes?.[0] || "documento_identidade";
    const ult = planoEstrategia.ultimoDocumentoRecebidoAgora;
    if (ult) {
      return `Recebi e confirmei seu ${nomesDoc[ult] || ult}! Seguindo em texto e só com o que falta, pode me enviar agora: ${nomesDoc[proximoDoc] || proximoDoc}? Nunca pedimos senha, token ou CVV. Se preferir não mandar por aqui, chamo o Ryan.`;
    }
    const listaRestante = (pf?.documentosPendentes || []).map((d) => nomesDoc[d] || d).join(", ");
    return `Perfeito! Pra conferência, vou te mandar em texto a lista dos itens pendentes: ${listaRestante}. Podemos começar pelo ${nomesDoc[proximoDoc] || proximoDoc}. Nunca pedimos senha, token ou CVV. Se preferir falar com o Ryan, é só avisar.`;
  }

  const pool =
    (objecao?.categoria && TEXTOS_OBJECAO_ESPECIFICOS[objecao.categoria]) ||
    TEXTOS_POR_ESTRATEGIA[est] ||
    TEXTOS_POR_ESTRATEGIA.responder_duvida_direta;

  return escolherRespostaSemRepetirIntraConversa(pool, historicoBot, {
    jaSeApresentou: (historicoBot || []).some((m) => /atendimento automatizado do ryan/i.test(String(m || ""))),
  });
}

/**
 * Gera a resposta em UMA única chamada estruturada de IA (quando fornecida) ou
 * via compositor determinístico estilo Ryan.
 */
export async function gerarRespostaAdaptativa({
  planoEstrategia,
  objecao = null,
  estadoCerebro = {},
  memoria = {},
  conversa = {},
  mensagem = "",
  historicoBot = [],
  experiencias = [],
  iaEstruturadaFn = null,
  fontesPermitidas = [],
} = {}) {
  let textoIa = null;
  let origem = "deterministico_adaptativo";
  let bloqueada = false;
  let motivoBloqueio = null;
  let telemetriaIa = null;
  const validacoesAplicadas = [];

  const naoUsarIa =
    ["encerrar_respeitosamente", "encaminhar_humano", "processar_autorizacao_simulacao", "coletar_e_preparar_crm", "analisar_e_apresentar_proposta"].includes(planoEstrategia.estrategia) ||
    objecao?.categoria === "opt_out";

  if (typeof iaEstruturadaFn === "function" && !naoUsarIa) {
    const dicaExp = (experiencias || [])
      .slice(0, 2)
      .map((e) => `- ${e.classificacao}: ${(e.aprendizados || []).join("; ")}`)
      .join("\n");
    const conhecimentoDirecionado = obterConhecimentoPorTopicos(planoEstrategia.topicosConhecimento || []);
    const permiteSeguranca =
      planoEstrategia.aberturaTipo === "medo_golpe" ||
      objecao?.categoria === "medo_golpe" ||
      (planoEstrategia.perguntasResponder || []).includes("medo_golpe");

    const sistema =
      obterManualInstitucionalCompacto() +
      `\n\nCONHECIMENTO RELEVANTE DESTE TURNO:\n${conhecimentoDirecionado}` +
      `\nIDENTIDADE OBRIGATÓRIA: você NÃO é o Ryan pessoalmente. Nunca escreva "Sou o Ryan" nem "Aqui é o Ryan". Se precisar se apresentar, diga "atendimento automatizado do Ryan, da Capital Cred".` +
      (!permiteSeguranca ? "\nPROIBIDO mencionar Pix, senha ou biometria nesta resposta porque o cliente NÃO perguntou sobre golpe/segurança." : "") +
      `\nRESPONDA SOMENTE EM JSON válido: {"estrategia":"${planoEstrategia.estrategia}","resposta":"...","confianca":0.0}`;

    const prompt =
      `Estratégia obrigatória: ${planoEstrategia.estrategia}\n` +
      `Etapa: ${estadoCerebro?.etapaNegociacao || "abordagem"}\n` +
      `Abertura detectada: ${planoEstrategia.aberturaTipo || "nenhuma"}\n` +
      `Perguntas que VOCÊ PRECISA responder TODAS: ${(planoEstrategia.perguntasResponder || []).join(", ") || "nenhuma específica"}\n` +
      `Objeção: ${objecao?.categoria || "nenhuma"}\n` +
      `Autorização simulação já concedida? ${estadoCerebro?.autorizacaoSimulacao?.concedida ? "SIM (NÃO peça novamente!)" : "NÃO"}\n` +
      `Já se apresentou antes? ${estadoCerebro?.jaSeApresentou ? "SIM (NÃO repita apresentação!)" : "NÃO"}\n` +
      (dicaExp ? `Aprendizados anonimizados:\n${dicaExp}\n` : "") +
      `Mensagem do cliente: "${String(mensagem || "").slice(0, 450)}"`;

    const r = await iaEstruturadaFn({ sistema, prompt, planoEstrategia });
    telemetriaIa = {
      provedor: r?.provedor || null,
      modelo: r?.modelo || null,
      latenciaMs: r?.latenciaMs ?? 0,
      tokensEntrada: r?.tokensEntrada ?? 0,
      tokensSaida: r?.tokensSaida ?? 0,
      custoReais: r?.custoReais ?? 0,
      erro: r?.ok ? null : (r?.erro || "falha_ia"),
      statusHttp: r?.codigoStatus ?? r?.statusHttp ?? null,
    };

    if (r?.ok && r.resposta) {
      const cand = String(r.resposta).trim();
      const pInst = validarProdutoEAfirmacaoInstitucional(cand, { fontesPermitidas });
      const pGar = detectarAfirmacaoOuGarantiaSemSimulacao(cand, { fontesPermitidas });
      const pVal = validarTexto(cand, { permitirNumeros: false, fontesPermitidas });
      const pProib = detectarFraseProibida(cand);
      const trunc = ehRespostaTruncada(cand);
      const pixEspontaneo = !permiteSeguranca && /\b(?:pix|senha|biometria)\b/i.test(cand);
      const falsaIdentidade = /\bsou\s+o\s+ryan\b|\baqui\s+[eé]\s+o\s+ryan\b/i.test(cand);
      const rePediuAut =
        Boolean(estadoCerebro?.autorizacaoSimulacao?.concedida) &&
        /\b(?:autoriza\s+(?:solicitar|pedir|fazer)|quer\s+que\s+eu\s+pe[cç]a\s+a\s+simula|posso\s+(?:solicitar|pedir)\s+a\s+simula)\b/i.test(cand);

      validacoesAplicadas.push(
        "produto_institucional",
        "garantia_sem_simulacao",
        "validar_texto",
        "frase_proibida",
        "truncamento",
        "falsa_identidade",
        "pix_espontaneo",
        "nao_repedir_autorizacao"
      );

      if (!pInst.ok || !pGar.ok || !pVal.ok || pProib || trunc || falsaIdentidade || pixEspontaneo || rePediuAut) {
        bloqueada = true;
        motivoBloqueio = trunc
          ? "resposta_truncada"
          : falsaIdentidade
            ? "falsa_identidade_sou_o_ryan"
            : pixEspontaneo
              ? "pix_senha_espontaneo_abertura"
              : rePediuAut
                ? "repediu_autorizacao_concedida"
                : !pInst.ok
                  ? pInst.codigo
                  : !pGar.ok
                    ? pGar.codigo
                    : pProib
                      ? "frase_proibida"
                      : pVal.codigo;
      } else {
        textoIa = cand;
        origem = "ia_generativa_real";
      }
    }
  }

  if (textoIa) {
    return { texto: textoIa, origem, bloqueada, motivoBloqueio, validacoesAplicadas, telemetriaIa };
  }

  const texto = montarTextoDeterministicoPlano({
    planoEstrategia,
    objecao,
    memoria,
    conversa,
    historicoBot,
  });

  validacoesAplicadas.push("compositor_deterministico_04_3");

  if (planoEstrategia.estrategia === "coletar_e_preparar_crm") {
    return {
      texto,
      canalForcado: "texto", // Seção 7: solicitação documental SEMPRE em texto!
      origem: bloqueada ? "fallback_pos_bloqueio" : (telemetriaIa?.erro ? "deterministico_fallback_erro_ia" : origem),
      bloqueada,
      motivoBloqueio,
      validacoesAplicadas,
      telemetriaIa,
    };
  }

  return {
    texto,
    canalForcado: null,
    origem: bloqueada ? "fallback_pos_bloqueio" : (telemetriaIa?.erro ? "deterministico_fallback_erro_ia" : origem),
    bloqueada,
    motivoBloqueio,
    validacoesAplicadas,
    telemetriaIa,
  };
}
