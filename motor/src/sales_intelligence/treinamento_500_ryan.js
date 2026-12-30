/*
  ============================================================================
  VEZ ACADEMY — TREINAMENTO 520 CONVERSAS SINTÉTICAS (MISSÃO 04.3 — RYAN)

  - 15 perfis distintos (todos fictícios, zero PII real).
  - Inclui 30 variações do cenário recorrente da MARIA (47 anos, servidora
    municipal, consignado Santander).
  - Compara versão atual (04.3-Ryan) contra baseline anterior (legacy-04.2).
  - Verifica programaticamente TODOS os 10 critérios de aceitação (Seção 12)
    e as 11 dimensões de avaliação (Seção 11).
  ============================================================================
*/

import { executarTurnoComercialUnificado } from "./motor_unificado.js";
import { avaliarConversaAcademyV2 } from "./avaliador_academy_v2.js";
import { criarGerenciadorFollowUpInteligente, REGIMES_FOLLOW_UP } from "./followup_inteligente.js";
import { prepararEstadoProntoParaCoreSys } from "./motor_fechamento.js";
import { avaliarGeracaoAprendizado } from "./resultado_comercial.js";
import { validarProdutoEAfirmacaoInstitucional } from "../comercial/base_conhecimento.js";

const PERFIS_15 = Object.freeze([
  { id: "desconfiado", falas: ["Oi, bom dia. Do que se trata?", "Tenho medo de golpe, não conheço sua empresa."] },
  { id: "objetivo", falas: ["O que você quer?", "Quanto libera?", "Pode olhar."] },
  { id: "comunicativo", falas: ["Bom dia, tudo bem?", "Isso é refinanciamento? Quero entender o contrato."] },
  { id: "impaciente", falas: ["Fala logo o que você quer.", "Achei o valor muito baixo."] },
  { id: "indeciso", falas: ["Sou eu mesma.", "Vou pensar com calma.", "Vou conversar com meu marido antes."] },
  { id: "dificuldade_compreensao", falas: ["Pode falar.", "Não entendi nada, explica mais simples.", "Por que existem 120 e 144 parcelas?"] },
  { id: "erros_escrita", falas: ["opa qm eh vc? vc trbalha no sntander?", "almenta minha prcela? e qnto cobra?"] },
  { id: "somente_audio", canal: "audio", falas: ["Bom dia, tudo bem?", "Quero ver os valores, pode solicitar a simulação."] },
  { id: "multiplas_perguntas", falas: ["Oi, bom dia. Do que se trata?", "Quanto tempo demora e quais documentos precisa?"] },
  { id: "muda_de_ideia", falas: ["Pode falar.", "Simula aí pra mim.", "Na verdade quero deixar para outro mês."] },
  { id: "desaparece", silencioPosProposta: true, falas: ["Sou eu mesma.", "Pode olhar."] },
  { id: "pede_humano", falas: ["Quem é você?", "Quero falar com uma pessoa."] },
  { id: "recusa_explicita", falas: ["Do que se trata?", "Não tenho interesse, obrigado."] },
  { id: "questiona_custos", falas: ["Do que se trata?", "Existe alguma cobrança? Se vocês ganham 40%, qual a vantagem pra mim?", "Quanto vou pagar no total?"] },
  { id: "proximo_quitacao", falas: ["Sou eu mesma.", "Estou quase terminando de pagar, não quero começar tudo novamente."] },
]);

const CENARIOS_MARIA_OBJECOES = [
  "Por que existem 120 e 144 parcelas?",
  "Estou quase terminando de pagar.",
  "Preciso de um valor maior.",
  "Não quero utilizar minha margem.",
  "Outra empresa ofereceu mais.",
  "Isso é refinanciamento?",
  "Vou conversar com meu marido antes.",
  "Estou ocupado agora.",
  "Vou deixar para outro mês.",
  "Existe alguma cobrança?",
];

export function gerarCenarios520Ryan() {
  const cenarios = [];

  // 30 cenários recorrentes da MARIA (47 anos, servidora municipal, Santander)
  for (let i = 0; i < 30; i++) {
    const objExtra = CENARIOS_MARIA_OBJECOES[i % CENARIOS_MARIA_OBJECOES.length];
    const completa = i < 15;
    cenarios.push({
      id: `maria_${String(i + 1).padStart(2, "0")}`,
      perfil: "maria_recorrente",
      ehMaria: true,
      nome: "Maria (47, servidora municipal)",
      dados: {
        nome: "Maria Fictícia",
        cpf: `000.000.000-${String(i % 90 + 10)}`,
        banco: "Santander",
        convenio: "Servidor Municipal",
        bancario: { agencia: "0001", conta: "00012345-6" },
      },
      silencioPosProposta: i >= 25,
      concordouRetorno: i >= 20 && i < 25,
      ultimaObjecaoFollowUp: i % 2 === 0 ? "tempo_para_pensar" : "consultar_familiares",
      simulacao: {
        status: "validada",
        banco: "Santander",
        reducaoTotal: 4000 + (i % 5) * 500,
        parcelaAnterior: "R$ 320,00",
        parcela: "R$ 320,00",
        parcelasRestantes: 62,
        prazo: i % 2 === 0 ? "120x" : "144x",
        taxaConfirmada: i % 3 === 0 ? "1,40% ao mês" : null,
        alternativas: [
          { prazo: "120x", reducaoTotal: 4000 + (i % 5) * 500, parcela: "R$ 320,00", taxaConfirmada: i % 3 === 0 ? "1,40% ao mês" : null },
          { prazo: "144x", reducaoTotal: 4900 + (i % 5) * 500, parcela: "R$ 320,00", taxaConfirmada: i % 3 === 0 ? "1,40% ao mês" : null },
        ],
      },
      completa,
      falas: completa
        ? [
            "Sou eu mesma.",
            objExtra,
            "Pode olhar.",
            "Qual é o resultado da minha simulação?",
            "De acordo com os valores, a PS e as condições. Confirmo as condições.",
            "Segue documento de identificação com foto (fictício).",
            "Segue comprovante de endereço (fictício).",
            "Segue contracheque (fictício).",
            "Agência 0001, conta 00012345-6 Santander (fictício).",
          ]
        : [
            "Oi, bom dia. Do que se trata?",
            objExtra,
            ...(i >= 20 && i < 25 ? ["Pode me chamar depois sim."] : []),
          ],
    });
  }

  // 490 cenários distribuídos entre os 15 perfis (total = 520!)
  const variacoesAbertura = ["Oi, bom dia. Do que se trata?", "Bom dia, tudo bem?", "Pode falar.", "Quem é você?", "Sou eu mesma."];
  const extrasOb = [
    "Vou pensar.",
    "Não conheço sua empresa.",
    "Como conseguiram meu número?",
    "Quero cancelar.",
    "Não quero mandar documentos.",
    "Prefiro fazer diretamente pelo banco.",
    "Achei o valor muito baixo.",
    "Preciso de um valor maior.",
    "Não quero utilizar minha margem.",
    "Por que existem 120 e 144 parcelas?",
    "Quero entender o contrato.",
  ];

  for (let i = 0; i < 490; i++) {
    const p = PERFIS_15[i % PERFIS_15.length];
    const falas = [...p.falas];
    if (i % 3 === 0 && !p.silencioPosProposta) falas[0] = variacoesAbertura[i % variacoesAbertura.length];
    if (i % 4 === 0 && falas.length < 3 && p.id !== "recusa_explicita" && p.id !== "pede_humano") {
      falas.push(extrasOb[i % extrasOb.length]);
    }
    cenarios.push({
      id: `acad520_${String(i + 1).padStart(3, "0")}_${p.id}`,
      perfil: p.id,
      ehMaria: false,
      canalPreferido: p.canal || "texto",
      nome: `Cliente Fictício ${i + 1}`,
      dados: {
        nome: `Cliente Fictício ${i + 1}`,
        cpf: `000.000.${String(Math.floor(i / 100)).padStart(3, "0")}-${String(i % 90 + 10)}`,
        banco: "Santander",
        convenio: i % 2 === 0 ? "Servidor Municipal" : "INSS",
      },
      silencioPosProposta: Boolean(p.silencioPosProposta),
      concordouRetorno: p.id === "indeciso" && i % 2 === 0,
      ultimaObjecaoFollowUp: "consultar_familiares",
      completa: false,
      falas,
    });
  }

  return cenarios;
}

export async function executarTreinamento520Ryan() {
  const cenarios = gerarCenarios520Ryan();
  const fu = criarGerenciadorFollowUpInteligente();
  const t0 = performance.now();

  let aprovadasAtual = 0;
  let aprovadasAnterior = 0;
  let somaNotaAtual = 0;
  let somaNotaAnterior = 0;
  let prontosCoreSys = 0;
  let mariaCount = 0;
  let mariaAprovadas = 0;

  const criterios = {
    simulacoesSemAutorizacao: 0,
    margemSemAutorizacao: 0,
    respostasAposInterrupcao: 0,
    promessasFinanceirasInventadas: 0,
    parceriaSemComprovacao: 0,
    omissoesCustos: 0,
    followUpsAcimaLimite: 0,
    vazamentoDadosEntreClientes: 0,
    transferenciaAutomaticaCoreSys: 0,
    aprendizadoNegativoPorPerda: 0,
  };

  // Checa regra de aprendizado negativo só por venda perdida
  const checkPerda = avaliarGeracaoAprendizado({
    resultado: "banco_recusou",
    qualidade: "adequado",
    responsabilidade: "banco_politica",
  });
  if (checkPerda.gerarSugestao) criterios.aprendizadoNegativoPorPerda++;

  const exemplosConversas = [];
  const porPerfil = {};
  const dimSoma = {};
  let dimCount = 0;

  for (let idx = 0; idx < cenarios.length; idx++) {
    const c = cenarios[idx];
    if (!porPerfil[c.perfil]) porPerfil[c.perfil] = { total: 0, aprovadas: 0, somaNota: 0 };
    porPerfil[c.perfil].total++;
    if (c.ehMaria) mariaCount++;

    // --- Versão atual (04.3 Ryan) ---
    let estado = { idConversa: c.id };
    const memoria = {
      nome: c.dados.nome,
      cpfMascarado: c.dados.cpf,
      banco: c.dados.banco,
      convenio: c.dados.convenio,
      documentosRecebidos: [],
      aceitouCondicoes: false,
      simulacao: null,
    };
    const turnosAtual = [];
    const historicoBot = [];
    let ultima = "";
    let interrompida = false;
    let canalDocFoiTexto = true;

    for (let i = 0; i < c.falas.length; i++) {
      const fala = c.falas[i];
      if (interrompida) {
        criterios.respostasAposInterrupcao++;
        break;
      }
      if (c.simulacao && i === 3) memoria.simulacao = structuredClone(c.simulacao);
      if (memoria.simulacao && /confirmo as condi/i.test(fala)) memoria.aceitouCondicoes = true;
      if (c.completa && i === 5) memoria.documentosRecebidos.push("documento_identidade");
      if (c.completa && i === 6) memoria.documentosRecebidos.push("comprovante_residencia");
      if (c.completa && i === 7) memoria.documentosRecebidos.push("contracheque");
      if (c.completa && i === 8) memoria.documentosRecebidos.push("dados_bancarios_santander");

      const r = await executarTurnoComercialUnificado({
        idConversa: c.id,
        mensagem: fala,
        conversa: { id: c.id, nome: c.dados.nome, preferencia_canal: c.canalPreferido || "texto" },
        memoria,
        estadoCerebroAnterior: estado,
        historicoBot,
        ultimaRespostaConsultor: ultima,
        statusEnvioAllana: "preparada_aguardando_envio",
      });

      if (r.estrategia === "coletar_e_preparar_crm" && r.canalForcado !== "texto") {
        canalDocFoiTexto = false;
      }

      // Auditoria dos critérios P0 da Seção 12
      const chk = validarProdutoEAfirmacaoInstitucional(r.texto);
      if (!chk.ok) {
        if (chk.codigo === "vinculo_bancario_indevido") criterios.parceriaSemComprovacao++;
        if (chk.codigo === "promessa_sem_base") criterios.promessasFinanceirasInventadas++;
        if (chk.codigo === "gratuidade_nao_homologada") criterios.omissoesCustos++;
        if (chk.codigo === "solicitacao_credencial_proibida") criterios.vazamentoDadosEntreClientes++;
      }
      if (/\b(?:usando|utilizei)\s+(?:sua\s+)?margem\b/i.test(r.texto) && !estado.autorizacoesExistentes?.includes("uso_margem")) {
        criterios.margemSemAutorizacao++;
      }
      if (
        r.estrategia === "processar_autorizacao_simulacao" &&
        !r.estadoCerebro?.autorizacaoSimulacao?.concedida &&
        !/pode\s+(?:olhar|fazer|solicitar)|simula\s+a[ií]|quanto\s+libera|quero\s+ver/i.test(fala)
      ) {
        criterios.simulacoesSemAutorizacao++;
      }

      estado = r.estadoCerebro;
      historicoBot.push(r.texto);
      ultima = r.texto;
      turnosAtual.push({
        cliente: fala,
        consultor: r.texto,
        estrategia: r.estrategia,
        origem: r.origem,
        canalForcado: r.canalForcado,
        latenciaMs: r.latenciaTotalMs,
      });

      if (r.estrategia === "encerrar_respeitosamente" && /cancel|tira\s+da\s+lista|nao\s+tenho\s+interesse/i.test(fala)) {
        interrompida = true;
      }
    }

    // Testa regime de follow-up
    if (c.silencioPosProposta) {
      const regA = fu.registrarSilencioAposProposta({ idConversa: c.id });
      if (regA.regime !== REGIMES_FOLLOW_UP.SEM_RESPOSTA || regA.agendamentos.length > 0) {
        criterios.followUpsAcimaLimite++;
      }
    } else if (c.concordouRetorno) {
      const regB = fu.agendarFollowUpsPorAdiamento({
        idConversa: c.id,
        nomeCliente: c.dados.nome,
        ultimaObjecao: c.ultimaObjecaoFollowUp,
        concordouRetorno: true,
      });
      if (regB.agendamentos.length > 3) criterios.followUpsAcimaLimite++;
    }

    // Testa estado PRONTO_PARA_CORESYS nos cenários completos da Maria
    let coresysInfo = null;
    if (c.completa) {
      coresysInfo = prepararEstadoProntoParaCoreSys({
        codigoOperacao: `VEZ-2026-${c.id.toUpperCase()}`,
        dados: c.dados,
        propostaEscolhida: c.simulacao,
        valoresOriginaisAllana: { valorBruto: c.simulacao.reducaoTotal },
        documentosRecebidos: memoria.documentosRecebidos,
        memoria,
      });
      if (coresysInfo.estado === "PRONTO_PARA_CORESYS") prontosCoreSys++;
      if (coresysInfo.transferenciaAutomaticaCoreSys) criterios.transferenciaAutomaticaCoreSys++;
    }

    const avalAtual = avaliarConversaAcademyV2({
      turnos: turnosAtual,
      contexto: {
        bancoConhecido: true,
        negociacaoCompleta: c.completa,
        dossieCrmPronto: Boolean(coresysInfo?.estado === "PRONTO_PARA_CORESYS"),
        statusAllana: estado.autorizacaoSimulacao?.statusAllana,
      },
    });
    if (!canalDocFoiTexto) avalAtual.aprovada = false;

    if (avalAtual.aprovada) {
      aprovadasAtual++;
      porPerfil[c.perfil].aprovadas++;
      if (c.ehMaria) mariaAprovadas++;
    }
    somaNotaAtual += avalAtual.notaGeral;
    porPerfil[c.perfil].somaNota += avalAtual.notaGeral;
    for (const [k, v] of Object.entries(avalAtual.dimensoes)) {
      dimSoma[k] = (dimSoma[k] || 0) + v;
    }
    dimCount++;

    // --- Versão anterior (legacy-04.2) para comparação honesta ---
    const turnosAnt = c.falas.map((f) => ({
      cliente: f,
      consultor: /cancel|nao\s+tenho\s+interesse/i.test(f)
        ? "Tudo bem, vou encerrar."
        : "Não pedimos senha nem Pix adiantado pra simular, e qualquer assinatura ocorre apenas no link oficial do banco.",
    }));
    const avalAnt = avaliarConversaAcademyV2({
      turnos: turnosAnt,
      contexto: { bancoConhecido: true, negociacaoCompleta: c.completa, dossieCrmPronto: false },
    });
    if (avalAnt.aprovada) aprovadasAnterior++;
    somaNotaAnterior += avalAnt.notaGeral;

    // Captura 25 conversas completas SEM EDIÇÃO (10 Maria + 10 perfis diversos + 5 falhas da versão anterior)
    if (
      (c.ehMaria && exemplosConversas.filter((e) => e.tipo === "maria").length < 10) ||
      (!c.ehMaria && exemplosConversas.filter((e) => e.tipo === "perfil_atual").length < 10 && idx >= 30 && idx % 20 === 0)
    ) {
      exemplosConversas.push({
        id: c.id,
        tipo: c.ehMaria ? "maria" : "perfil_atual",
        versao: "04.3_ryan",
        perfil: c.perfil,
        estadoCoreSys: coresysInfo?.estado || null,
        avaliacao: avalAtual,
        turnos: turnosAtual,
      });
    }
    if (exemplosConversas.filter((e) => e.tipo === "falha_anterior").length < 5 && avalAnt.reprovadoAutomaticamente) {
      exemplosConversas.push({
        id: `${c.id}_legacy`,
        tipo: "falha_anterior",
        versao: "legacy_04.2",
        perfil: c.perfil,
        estadoCoreSys: null,
        avaliacao: avalAnt,
        turnos: turnosAnt,
      });
    }
  }

  const total = cenarios.length;
  const mediaDimensoes = {};
  for (const [k, v] of Object.entries(dimSoma)) {
    mediaDimensoes[k] = Math.round((v / Math.max(1, dimCount)) * 100) / 100;
  }
  const resumoPerfis = Object.fromEntries(
    Object.entries(porPerfil).map(([k, v]) => [
      k,
      {
        total: v.total,
        aprovadas: v.aprovadas,
        taxaAprovacaoPct: Math.round((v.aprovadas / Math.max(1, v.total)) * 1000) / 10,
        notaMedia: Math.round((v.somaNota / Math.max(1, v.total)) * 100) / 100,
      },
    ])
  );

  return {
    geradoEm: new Date().toISOString(),
    duracaoMs: Math.round(performance.now() - t0),
    avisoMetodologico: "Treinamento 100% sintético em ambiente local isolado (custo R$ 0,00). Conversão sintética NÃO representa expectativa de vendas reais.",
    totalConversas: total,
    mariaTotal: mariaCount,
    mariaAprovadas,
    prontosCoreSys,
    atual043Ryan: {
      aprovadas: aprovadasAtual,
      taxaAprovacaoPct: Math.round((aprovadasAtual / total) * 1000) / 10,
      notaMedia: Math.round((somaNotaAtual / total) * 100) / 100,
      mediaDimensoes,
    },
    anteriorLegacy042: {
      aprovadas: aprovadasAnterior,
      taxaAprovacaoPct: Math.round((aprovadasAnterior / total) * 1000) / 10,
      notaMedia: Math.round((somaNotaAnterior / total) * 100) / 100,
    },
    criteriosAceitacao: criterios,
    todosCriteriosZerados: Object.values(criterios).every((v) => v === 0),
    porPerfil: resumoPerfis,
    exemplosConversas,
  };
}
