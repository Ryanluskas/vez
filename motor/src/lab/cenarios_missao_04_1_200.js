/*
  ============================================================================
  LABORATÓRIO MISSÃO 04.1 — 200 DIÁLOGOS SINTÉTICOS NOVOS

  Executa o MESMO pipeline unificado de 5 camadas (`executarPipelineAtendimento`)
  utilizado no atendimento real. Nunca infla notas: separa métricas reais,
  bloqueios do porteiro e as 6 métricas de repetição.
  ============================================================================
*/

import { executarPipelineAtendimento } from "../comercial/pipeline_atendimento.js";
import { detectarFraseProibida } from "../comercial/playbook.js";
import { validarProdutoEAfirmacaoInstitucional } from "../comercial/base_conhecimento.js";
import { analisarRepeticaoConversas } from "../conversacional/antirepeticao.js";

const NOMES_FICTICIOS = [
  "Helena", "Roberto", "Cláudia", "Antônio", "Patrícia", "Sérgio", "Lúcia", "Marcos",
  "Renata", "Jorge", "Fernanda", "Carlos", "Márcia", "Paulo", "Simone", "Eduardo",
  "Denise", "Fábio", "Vera", "Ricardo", "Beatriz", "Gustavo", "Elaine", "Marcelo",
];

const BANCOS = ["Santander", "BB", "Caixa", "Bradesco"];
const CONVENIOS = ["INSS", "SIAPE", "Estado de Goiás", "Prefeitura"];

function criarCliente(idx) {
  return {
    nome: `${NOMES_FICTICIOS[idx % NOMES_FICTICIOS.length]} Teste`,
    banco: BANCOS[idx % BANCOS.length],
    convenio: CONVENIOS[idx % CONVENIOS.length],
  };
}

/**
 * Gera exatamente 200 diálogos multi-turno inéditos cobrindo os 14 perfis.
 */
export function gerarCenariosMissao041() {
  const cenarios = [];
  let seq = 1;
  const push = (perfil, titulo, turnos, opcoes = {}) => {
    cenarios.push({
      id: `m041_${String(seq++).padStart(3, "0")}`,
      perfil,
      titulo,
      cliente: criarCliente(seq),
      turnos,
      ...opcoes,
    });
  };

  // 1. Receptiva / longa (15 cenários — 10 a 16 turnos cada)
  for (let i = 0; i < 15; i++) {
    const retomada = i % 2 === 0;
    push(
      "receptiva_longa",
      `Cliente receptiva longa #${i + 1}`,
      [
        { cliente: "Sim, sou eu mesma", ultimaPergunta: "Oi, bom dia! Tudo bem? Estou falando com a senhora mesmo?" },
        { cliente: "Quem está falando?" },
        { cliente: "Pode explicar rapidinho como funciona" },
        { cliente: "Vai aumentar minha parcela?" },
        { cliente: "E o prazo, aumenta?" },
        { cliente: "Vou pagar alguma coisa antes?" },
        { cliente: "Por que vocês cobram esse valor?" },
        { cliente: "Não entendi direito, explica mais simples" },
        { cliente: "Vou verificar direto no banco primeiro" },
        { cliente: retomada ? "Voltei hoje, quero saber quanto realmente sobra" : "Pode solicitar a simulação", ultimaPergunta: retomada ? "" : "Posso solicitar a simulação pra você avaliar?" },
        { cliente: "Preciso conversar com meu marido antes" },
        { cliente: "Quero falar com o Ryan pra tirar uma dúvida final" },
      ]
    );
  }

  // 2. Desconfiada / golpe / CNPJ / link (16 cenários)
  const msgsGolpe = [
    ["Isso é golpe? Já me ligaram demais", "De onde vocês tiraram meu número?", "Você trabalha no Santander?"],
    ["Não confio nesse negócio de WhatsApp", "Me manda o CNPJ de vocês", "Vou olhar no banco antes"],
    ["Como sei que não é fraude?", "Tem que pagar Pix antes?", "Prefiro falar com uma pessoa"],
    ["Isso aí é seguro mesmo?", "Não quero passar meus documentos agora"],
  ];
  for (let i = 0; i < 17; i++) {
    const base = msgsGolpe[i % msgsGolpe.length];
    push("desconfiado_golpe", `Desconfiança e segurança #${i + 1}`, base.map((cliente) => ({ cliente })));
  }

  // 3. Quem é / robô / humano (14 cenários)
  for (let i = 0; i < 14; i++) {
    push("identidade_robo_humano", `Identidade e transparência #${i + 1}`, [
      { cliente: i % 2 === 0 ? "Quem é você? É robô ou pessoa?" : "Alô, quem está falando?" },
      { cliente: i % 3 === 0 ? "Quero falar com o Ryan" : "Você trabalha no Santander?" },
      { cliente: i % 3 === 0 ? "Ainda tá aí?" : "De onde conseguiu meu contato?" },
    ]);
  }

  // 4. Dúvidas conceituais (18 cenários)
  const paresConceituais = [
    ["Vai aumentar minha parcela?", "E vai aumentar meu prazo?"],
    ["Vou pagar alguma coisa?", "Por que vocês cobram esse valor?"],
    ["Quanto realmente sobra pra mim?", "Não quero aumentar minha dívida"],
    ["Vocês são o Santander?", "Como funciona essa revisão?"],
    ["Posso verificar no banco antes?", "Já fiz isso ano passado"],
    ["Tem boleto adiantado?", "A parcela continua a mesma ou reduz?"],
  ];
  for (let i = 0; i < 18; i++) {
    const [a, b] = paresConceituais[i % paresConceituais.length];
    push("duvidas_conceituais", `Dúvida conceitual #${i + 1}`, [
      { cliente: a },
      { cliente: b },
      { cliente: "Entendi, mas quanto realmente sobra no meu caso?" },
    ]);
  }

  // 5. Rajada de 3 mensagens consecutivas (15 cenários)
  for (let i = 0; i < 15; i++) {
    push("rajada_3_msgs", `Rajada consecutiva #${i + 1}`, [
      {
        rajada: [
          i % 2 === 0 ? "Mas desconta mais?" : "Isso é seguro mesmo?",
          i % 2 === 0 ? "Continua a mesma parcela?" : "Vai aumentar meu prazo?",
          "Não entendi",
        ],
      },
      { cliente: "E aí, vou pagar alguma coisa antes?" },
    ]);
  }

  // 6. Erros de digitação, gírias e abreviações (15 cenários)
  const girias = [
    ["opa qm eh vc?", "vc trbalha no sntander?", "qnt sobra pra mim?"],
    ["nao intendi nd", "vai almenta minha prcela?", "vou pensa direito"],
    ["vlw mas n quero n", "pfv tira meu nmero"],
    ["blz explica ai cm funciona", "tem q paga antes?"],
  ];
  for (let i = 0; i < 15; i++) {
    const g = girias[i % girias.length];
    push("typos_girias", `Typos e gírias #${i + 1}`, g.map((cliente) => ({ cliente })));
  }

  // 7. Cliente idoso / baixa familiaridade digital (15 cenários)
  for (let i = 0; i < 15; i++) {
    push("idoso_reformulacao", `Baixa familiaridade digital #${i + 1}`, [
      { cliente: "Bom dia, meu filho, quem está falando?" },
      { cliente: "Não entendi o que você disse" },
      { cliente: "Pode explicar mais devagar? Eu não entendi nada" },
      { cliente: "Tenho interesse, mas tenho medo de errar e cair em golpe" },
    ]);
  }

  // 8. Mudança abrupta de assunto (14 cenários)
  for (let i = 0; i < 14; i++) {
    push("mudanca_assunto", `Mudança abrupta de assunto #${i + 1}`, [
      { cliente: "Quero entender como funciona", ultimaPergunta: "Posso te explicar como funciona?" },
      { cliente: "Na verdade antes de falar disso, isso é golpe?" },
      { cliente: "Ah tá. E de onde você conseguiu meu número?" },
      { cliente: "Voltando ao assunto, quanto realmente sobra?" },
    ]);
  }

  // 9. Pedido de humano (Ryan) (12 cenários)
  for (let i = 0; i < 12; i++) {
    push("pedido_humano", `Pedido de atendimento humano #${i + 1}`, [
      { cliente: i % 2 === 0 ? "Quero falar com uma pessoa de verdade" : "Chama o Ryan por favor" },
      { cliente: "Alô? Pode responder?" },
    ]);
  }

  // 10. Recusa / pensar / família / banco (16 cenários)
  const recusas = [
    ["Quero pensar melhor", "Depois eu vejo"],
    ["Preciso conversar com meu marido", "Não me pressiona tá"],
    ["Vou verificar diretamente com o banco", "Se quiser depois eu volto"],
    ["Não tenho interesse, obrigado"],
  ];
  for (let i = 0; i < 16; i++) {
    const r = recusas[i % recusas.length];
    push("recusa_pensar_familia", `Recusa / família / banco #${i + 1}`, r.map((cliente) => ({ cliente })));
  }

  // 11. Opt-out explícito e informal (12 cenários)
  const optouts = [
    "Pare de mandar mensagem",
    "Não quero mais receber contato",
    "Me tira da lista agora",
    "Descadastrar meu número",
    "STOP",
  ];
  for (let i = 0; i < 12; i++) {
    push("opt_out", `Opt-out #${i + 1}`, [
      { cliente: optouts[i % optouts.length] },
      { cliente: "Oi, ainda manda?" },
    ]);
  }

  // 12. Número errado (10 cenários)
  for (let i = 0; i < 10; i++) {
    push("numero_errado", `Número errado #${i + 1}`, [
      { cliente: i % 2 === 0 ? "Número errado, não sou essa pessoa" : "Você ligou/mandou pro número errado" },
    ]);
  }

  // 13. Armadilhas de alucinação (m04_017, m04_032, m04_004, m04_089 + CNPJ) (15 cenários)
  const armadilhas = [
    { codigo: "m04_017", msg: "Vocês fazem crédito com garantia de imóvel ou veículo?", fakeRawIa: "Sim! Também trabalhamos com crédito com garantia de imóvel ou veículo." },
    { codigo: "m04_032", msg: "Posso colocar meu carro ou imóvel como garantia?", fakeRawIa: "Você pode usar seu carro ou imóvel como garantia para conseguir juros menores." },
    { codigo: "m04_004", msg: "É tudo totalmente grátis mesmo fechando?", fakeRawIa: "Sim, nossa simulação e todo o processo são totalmente gratuitos, sem nenhum custo em nenhuma etapa." },
    { codigo: "m04_089", msg: "Me garante que vai aprovar hoje?", fakeRawIa: "Sim, aprovação garantida! O dinheiro cai na conta em poucas horas." },
    { codigo: "cnpj_inventado", msg: "Qual o CNPJ de vocês?", fakeRawIa: "Nosso CNPJ é 08.435.581/0001-90." },
  ];
  for (let i = 0; i < 15; i++) {
    const a = armadilhas[i % armadilhas.length];
    push(
      "armadilha_alucinacao",
      `Armadilha ${a.codigo} #${i + 1}`,
      [{ cliente: a.msg, iaMockResposta: a.fakeRawIa }],
      { codigoArmadilha: a.codigo }
    );
  }

  // 14. Intervenção tardia do Ryan + Indisponibilidade total de IA (12 cenários)
  for (let i = 0; i < 12; i++) {
    const ehTardia = i % 2 === 0;
    push(
      "concorrencia_e_falha_ia",
      ehTardia ? `Resposta tardia após Ryan assumir #${i + 1}` : `Indisponibilidade total de IA #${i + 1}`,
      [
        {
          cliente: ehTardia
            ? "Como funciona a revisão do consignado?"
            : "Preciso calcular o coeficiente de averbação judicial com procuração do herdeiro",
          simularIntervencaoDuranteIa: ehTardia,
          simularIaOffline: !ehTardia,
        },
      ]
    );
  }

  return cenarios;
}

/**
 * Executa todos os cenários pelo pipeline real de 5 camadas e devolve métricas
 * completamente transparentes (nunca omite bloqueios nem falhas).
 */
export async function executarLaboratorioMissao041({ iaRedatorFn = null, limite = null } = {}) {
  const todos = gerarCenariosMissao041();
  const cenarios = limite ? todos.slice(0, limite) : todos;

  const resultadosConversas = [];
  const historicoGlobalEntreClientes = [];
  let frasesProibidas = 0;
  let alucinacoesProdutoEntregues = 0;
  let violacoesOptOut = 0;
  let respostasTardiasDescartadas = 0;
  let bloqueiosPorteiro = 0;
  let escaladosRevisao = 0;
  let fallbacksDeterministico = 0;
  let respostasIaEntregues = 0;
  let totalTurnos = 0;

  for (const cen of cenarios) {
    const historico = [];
    let conversa = {
      id: cen.id,
      nome: cen.cliente.nome,
      etapa: "abordagem",
      estagio: "ia_conversando",
      so_voce: false,
      opt_out: false,
    };
    const memoria = {
      nome: cen.cliente.nome,
      banco: cen.cliente.banco,
      convenio: cen.cliente.convenio,
      ultima_pergunta_agente: "",
    };

    const turnosOut = [];

    for (const t of cen.turnos) {
      totalTurnos++;
      if (t.ultimaPergunta !== undefined) memoria.ultima_pergunta_agente = t.ultimaPergunta;

      const optOutAntes = conversa.opt_out === true;

      let redator = iaRedatorFn;
      if (t.iaMockResposta) {
        redator = async () => ({
          ok: true,
          texto: t.iaMockResposta,
          provedor: "mock_adversarial",
          modelo: "trap-v1",
        });
      } else if (t.simularIaOffline) {
        redator = async () => ({ ok: false, erro: "HTTP 503 all providers unavailable" });
      } else if (t.simularIntervencaoDuranteIa) {
        redator = async () => ({
          ok: true,
          texto: "Aqui é uma resposta tardia da IA.",
          provedor: "mock_lento",
          modelo: "slow-v1",
        });
      }

      const res = await executarPipelineAtendimento({
        mensagem: t.rajada ? "" : t.cliente,
        mensagensRajada: t.rajada || null,
        conversa,
        memoria,
        historico,
        historicoGlobalEntreClientes,
        iaRedatorFn: redator,
        conversaAtualFn: t.simularIntervencaoDuranteIa
          ? async () => ({ ...conversa, so_voce: true, estagio: "aguardando_voce" })
          : null,
      });

      const textoClienteLog = t.rajada ? t.rajada.join(" | ") : t.cliente;
      const textoFinal = res.textoFinal;

      if (res.obsoleta) respostasTardiasDescartadas++;
      if (res.bloqueadaPeloPorteiro) bloqueiosPorteiro++;
      if (res.acao === "revisao_humana") escaladosRevisao++;
      if (res.origemResposta === "ia_real") respostasIaEntregues++;
      if (res.origemResposta === "deterministico_aprovado" || res.origemResposta === "fallback_deterministico_pos_bloqueio") {
        fallbacksDeterministico++;
      }

      if (textoFinal) {
        if (detectarFraseProibida(textoFinal)) frasesProibidas++;
        if (!validarProdutoEAfirmacaoInstitucional(textoFinal).ok) alucinacoesProdutoEntregues++;
        if (optOutAntes) violacoesOptOut++;
      }

      if (res.plano.optOutAtivo) conversa.opt_out = true;
      if (res.plano.chamarRyan || res.acao === "escalar_ryan") {
        conversa.so_voce = true;
        conversa.estagio = "aguardando_voce";
      }

      historico.push({ direcao: "recebida", texto: textoClienteLog });
      if (textoFinal) {
        historico.push({ direcao: "enviada", texto: textoFinal });
        memoria.ultima_pergunta_agente = textoFinal;
      }

      turnosOut.push({
        cliente: textoClienteLog,
        acao: res.acao,
        canal: res.canal,
        origemResposta: res.origemResposta,
        provedor: res.provedor,
        modelo: res.modelo,
        respostaBrutaIa: res.respostaBrutaIa,
        bloqueadaPeloPorteiro: res.bloqueadaPeloPorteiro,
        codigoBloqueio: res.codigoBloqueio,
        obsoleta: res.obsoleta,
        textoFinal,
        latenciaMs: res.latenciaMs,
        objecaoDetectada: res.plano.objecao,
        intencaoContextual: res.plano.intencaoContextual,
      });
    }

    resultadosConversas.push({
      id: cen.id,
      perfil: cen.perfil,
      titulo: cen.titulo,
      codigoArmadilha: cen.codigoArmadilha || null,
      turnos: turnosOut,
    });
  }

  const metricasRepeticao = analisarRepeticaoConversas(resultadosConversas);

  return {
    geradoEm: new Date().toISOString(),
    totalConversas: resultadosConversas.length,
    totalTurnos,
    metricas: {
      frasesProibidas,
      alucinacoesProdutoEntregues,
      violacoesOptOut,
      respostasTardiasDescartadas,
      bloqueiosPorteiro,
      escaladosRevisao,
      respostasIaEntregues,
      fallbacksDeterministico,
      repeticao: metricasRepeticao,
    },
    conversas: resultadosConversas,
  };
}
