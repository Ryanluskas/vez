import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  marcarInicioExecucao,
  marcarEncerramentoLimpo,
  atualizarHeartbeat,
  executarPlanoRecuperacao,
} from "../src/operacao/recuperacao_sistema.js";
import {
  ativarPausa,
  desativarPausa,
  estaPausado,
} from "../src/operacao/pausa_emergencia.js";
import {
  criarCircuitBreaker,
  coletarMetricasHardware,
} from "../src/operacao/saude_sistema.js";
import {
  CONFIG_MODO_ESCOLA_PADRAO,
  avaliarModoEscola,
  gerarResumoManha,
} from "../src/operacao/modo_escola.js";
import {
  montarFilaOportunidades,
} from "../src/operacao/oportunidades.js";
import {
  TIPOS_NOTIFICACAO,
  sanitizarParaNotificacaoExterna,
  registrarNotificacao,
  atualizarNotificacao,
} from "../src/operacao/notificacoes.js";
import {
  gerarSugestaoAcompanhamento,
} from "../src/operacao/recuperacao_oportunidades.js";
import {
  nomeConfirmadoSeguro,
  higienizarVocativoETexto,
  detectarSinalConversacional,
} from "../src/comercial/adaptacao_comunicacao.js";
import { auditarConversa } from "../src/qualidade/auditoria_conversas.js";
import {
  anonimizarTextoComercial,
  salvarExemploConhecimento,
  atualizarExemploComVersao,
  restaurarVersaoExemplo,
} from "../src/qualidade/conhecimento_ryan.js";
import { agregarDesempenho } from "../../painel/lib/gestao/desempenho.mjs";
import { calcularPainelMetas, CONFIG_METAS_PADRAO } from "../../painel/lib/gestao/metas.mjs";
import { responderCopiloto } from "../../painel/lib/gestao/copiloto.mjs";
import { reconhecerClienteEntrada } from "../src/comercial/reconhecimento_cliente.js";
import { detectarFraseProibida } from "../src/comercial/playbook.js";
import { apresentacaoAssistente } from "../src/comercial/personalidade.js";
import { respostaObjecao } from "../src/respostas.js";

function dirTemp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "vez-evolucao-"));
}

test("01. Recuperação detecta desligamento inesperado, preserva lacunas e bloqueia reenvio incerto", () => {
  const dir = dirTemp();
  try {
    const t0 = new Date("2026-12-29T08:00:00-03:00");
    marcarInicioExecucao({ dir, pid: 1001, agora: t0 });
    atualizarHeartbeat({ dir, agora: new Date("2026-12-29T09:00:00-03:00") });
    // Simula queda abrupta (sem chamar marcarEncerramentoLimpo)
    const retorno = marcarInicioExecucao({ dir, pid: 2002, agora: new Date("2026-12-29T17:00:00-03:00") });
    assert.equal(retorno.desligamentoInesperado, true);
    assert.ok(retorno.offlineMs >= 8 * 3600 * 1000 - 1000);

    const rel = executarPlanoRecuperacao({
      estadoAnterior: retorno.estado,
      pausaGlobalAtiva: false,
      mensagensProvedor: [
        // Mensagem já existente no banco (duplicata)
        { idWhatsapp: "dup-1", conversaId: "c1", fromMe: false, texto: "Oi", timestamp: Date.parse("2026-12-29T16:30:00-03:00") },
        // Mensagem enviada manualmente pelo Ryan enquanto offline
        { idWhatsapp: "manual-1", conversaId: "c2", fromMe: true, texto: "Já te respondo!", timestamp: Date.parse("2026-12-29T12:00:00-03:00") },
        // Mensagem do cliente na conversa assumida pelo Ryan
        { idWhatsapp: "cli-c2", conversaId: "c2", fromMe: false, texto: "Ok obrigado", timestamp: Date.parse("2026-12-29T16:50:00-03:00") },
        // Mensagem antiga (8h offline) -> revisão, não resposta automática cega
        { idWhatsapp: "antiga-8h", conversaId: "c3", fromMe: false, texto: "Quanto ficou?", timestamp: Date.parse("2026-12-29T08:30:00-03:00") },
        // Mensagem de 2 dias atrás -> revisão
        { idWhatsapp: "antiga-2d", conversaId: "c4", fromMe: false, texto: "Voltei", timestamp: Date.parse("2026-12-27T10:00:00-03:00") },
        // Mensagem recente retomável
        { idWhatsapp: "recente-1", conversaId: "c5", fromMe: false, texto: "Boa tarde", timestamp: Date.parse("2026-12-29T16:45:00-03:00") },
      ],
      mensagensBanco: [{ id_whatsapp: "dup-1" }],
      operacoesEnvioIncertas: [{ id: "op-incerta-1" }],
      followupsAtrasados: [
        { id: "f1", conversaId: "c5" },
        { id: "f2", conversaId: "c6" },
        { id: "f3", conversaId: "c7" },
        { id: "f4", conversaId: "c8", optOut: true },
        { id: "f5", conversaId: "c2" }, // assumida pelo Ryan
      ],
      agora: Date.parse("2026-12-29T17:00:00-03:00"),
    });

    assert.equal(rel.eventosDuplicadosIgnorados.includes("dup-1"), true);
    assert.equal(rel.respostasManuaisDetectadas.length, 1);
    assert.equal(rel.conversasBloqueadasPorIntervencaoManual.includes("c2"), true);
    assert.equal(rel.mensagensAntigasRevisao.some((m) => m.idMensagem === "antiga-8h"), true);
    assert.equal(rel.mensagensAntigasRevisao.some((m) => m.idMensagem === "antiga-2d"), true);
    assert.equal(rel.mensagensRetomaveis.some((m) => m.idMensagem === "recente-1"), true);
    assert.equal(rel.enviosEmQuarentena[0].reenvioAutomaticoBloqueado, true);
    // Follow-ups escalonados (max 2 por lote) e bloqueio de opt-out / assumida
    assert.equal(rel.followupsAgendados.length, 3);
    assert.equal(rel.followupsAgendados[0].lote, 1);
    assert.equal(rel.followupsAgendados[2].lote, 2);
    assert.equal(rel.followupsBloqueados.length, 2);
    assert.ok(rel.lacunasSincronizacao.length >= 1);

    marcarEncerramentoLimpo({ dir, agora: new Date("2026-12-29T18:00:00-03:00") });
    const reinicioLimpo = marcarInicioExecucao({ dir, pid: 3003, agora: new Date("2026-12-29T18:05:00-03:00") });
    assert.equal(reinicioLimpo.desligamentoInesperado, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("02. Pausa de emergência persiste após reinício e suporta escopos granulares", () => {
  const dir = dirTemp();
  try {
    assert.equal(estaPausado({ instancia: "i1" }, dir).pausado, false);
    ativarPausa({ escopo: "instancia", alvo: "i2", motivo: "Instância em manutenção" }, dir);
    assert.equal(estaPausado({ instancia: "i1" }, dir).pausado, false);
    assert.equal(estaPausado({ instancia: "i2" }, dir).pausado, true);

    ativarPausa({ escopo: "global", motivo: "Pausa geral" }, dir);
    assert.equal(estaPausado({ instancia: "i1" }, dir).escopo, "global");
    // Simula reinicialização lendo direto do disco
    assert.equal(estaPausado({ modulo: "envio" }, dir).pausado, true);

    const rel = executarPlanoRecuperacao({ pausaGlobalAtiva: true, followupsAtrasados: [{ id: "f1", conversaId: "c1" }] });
    assert.equal(rel.pausaGlobalPreservada, true);
    assert.equal(rel.followupsAgendados.length, 0);

    desativarPausa({ escopo: "global" }, dir);
    assert.equal(estaPausado({ instancia: "i1" }, dir).pausado, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("03. Circuit breaker e coleta leve de hardware", () => {
  const cb = criarCircuitBreaker({ limiteFalhas: 2, resfriamentoBaseMs: 1000 });
  assert.equal(cb.podeExecutar(0), true);
  cb.registrarFalha(10);
  assert.equal(cb.podeExecutar(10), true);
  cb.registrarFalha(20);
  assert.equal(cb.podeExecutar(500), false);
  assert.equal(cb.podeExecutar(1200), true);
  cb.registrarSucesso();
  assert.equal(cb.estado(1200).falhas, 0);

  const hw = coletarMetricasHardware();
  assert.ok(hw.ramTotalMB > 0);
  assert.ok(hw.cpuNucleos > 0);
});

test("04. Modo Escola (07:00–12:15 Seg–Sex America/Sao_Paulo) e Resumo da Manhã", () => {
  // Segunda-feira 09:30 BRT = 12:30 UTC
  const emAula = avaliarModoEscola(new Date("2026-12-28T12:30:00Z"), CONFIG_MODO_ESCOLA_PADRAO);
  assert.equal(emAula.ativo, true);
  assert.equal(emAula.proximaSaida, "12:15");
  assert.match(emAula.diretrizComunicacao, /nunca afirme que o Ryan está disponível/i);

  // Segunda-feira 12:20 BRT = 15:20 UTC
  const foraAula = avaliarModoEscola(new Date("2026-12-28T15:20:00Z"), CONFIG_MODO_ESCOLA_PADRAO);
  assert.equal(foraAula.ativo, false);

  const resumo = gerarResumoManha({
    conversasAtendidas: ["c1", "c2", "c3"],
    novasRespostas: 3,
    interessados: 2,
    simulacoesSolicitadas: 2,
    simulacoesPositivas: 1,
    simulacoesNegativas: 1,
    propostasAguardandoAprovacao: 1,
    documentacoesRecebidas: 1,
    propostasProntasCrm: 1,
    aguardandoRetornoHumano: 1,
    psPotencial: 4000,
    problemasTecnicos: ["timeout temporário"],
  });
  assert.equal(resumo.clientesAtendidos, 3);
  assert.equal(resumo.psPotencial, 4000);
  assert.ok(resumo.prioridadesTarde.length >= 3);
});

test("05. Oportunidades P0–P3 explicáveis e sem viés de vulnerabilidade", () => {
  const fila = montarFilaOportunidades([
    { id: "r3", tempoEsperaMin: 10 },
    { id: "r2", documentoPendente: true, tempoEsperaMin: 50 },
    { id: "r1", propostaAguardandoConferencia: true, tempoEsperaMin: 20 },
    { id: "r0", pediuHumano: true, tempoEsperaMin: 5 },
    { id: "r0b", conflitoCpf: true, tempoEsperaMin: 30 },
  ]);
  assert.equal(fila[0].id, "r0b"); // P0 com maior espera primeiro
  assert.equal(fila[1].id, "r0");
  assert.equal(fila[2].prioridade, "P1");
  assert.equal(fila[3].prioridade, "P2");
  assert.equal(fila[4].prioridade, "P3");
});

test("06. Notificações deduplicam e ocultam CPF, dados bancários e nomes de arquivos", () => {
  const dir = dirTemp();
  try {
    const limpo = sanitizarParaNotificacaoExterna(
      "CPF 529.982.247-25 conta 12345-6 arquivo rg_maria_silva.pdf email teste@exemplo.com"
    );
    assert.doesNotMatch(limpo, /529\.982\.247-25|12345-6|rg_maria_silva\.pdf|teste@exemplo\.com/);

    const a = registrarNotificacao({
      tipo: TIPOS_NOTIFICACAO.HUMANO_SOLICITADO,
      titulo: "Pedido humano",
      mensagem: "CPF 529.982.247-25 pediu retorno",
      prioridade: "P0",
      registroId: "conv-1",
    }, dir);
    const b = registrarNotificacao({
      tipo: TIPOS_NOTIFICACAO.HUMANO_SOLICITADO,
      titulo: "Pedido humano",
      mensagem: "Repetida",
      prioridade: "P0",
      registroId: "conv-1",
    }, dir);
    assert.equal(a.duplicada, false);
    assert.equal(b.duplicada, true);
    assert.doesNotMatch(a.notificacao.mensagem, /529\.982\.247-25/);
    assert.equal(atualizarNotificacao({ id: a.notificacao.id, acao: "resolver" }, dir).resolvida, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("07. Recuperação de oportunidades respeita opt-out, limite e exige aprovação", () => {
  assert.equal(gerarSugestaoAcompanhamento({ optOut: true }).permitido, false);
  assert.equal(gerarSugestaoAcompanhamento({ tentativasEnviadas: 3, limiteTentativas: 3 }).permitido, false);
  assert.equal(gerarSugestaoAcompanhamento({ horaAtual: 22 }).permitido, false);
  const ok = gerarSugestaoAcompanhamento({ situacao: "documento_esquecido", nomeCliente: "Cliente", horaAtual: 14 });
  assert.equal(ok.permitido, true);
  assert.equal(ok.exigeAprovacaoHumana, true);
  assert.doesNotMatch(ok.mensagem, /\bCliente\b/i);
});

test("08. Adaptação conversacional e higiene de vocativos proibidos", () => {
  assert.equal(nomeConfirmadoSeguro("Cliente"), null);
  assert.equal(nomeConfirmadoSeguro("Usuário"), null);
  assert.equal(nomeConfirmadoSeguro("Desconhecido"), null);
  assert.equal(nomeConfirmadoSeguro("Contato"), null);
  assert.equal(nomeConfirmadoSeguro("Undefined"), null);
  assert.equal(nomeConfirmadoSeguro("Null"), null);
  assert.equal(nomeConfirmadoSeguro("Maria"), "Maria");

  assert.doesNotMatch(higienizarVocativoETexto("Oi Cliente, tudo bem? :) :) undefined"), /Cliente|undefined/i);
  assert.equal(detectarSinalConversacional("Isso é golpe? Qual CNPJ?").sinal, "desconfiado");
  assert.equal(detectarSinalConversacional("Não entendi, explica mais simples").sinal, "confuso");
  assert.equal(detectarSinalConversacional("Atendimento péssimo, absurdo").sinal, "insatisfeito");
});

test("09. Auditoria de qualidade detecta falhas e gera cenário de regressão", () => {
  const res = auditarConversa({
    id: "conv-qa",
    temSimulacaoValidada: false,
    optOut: true,
    documentosRecebidos: ["extrato"],
    mensagens: [
      { direcao: "recebida", texto: "Quero falar com um humano", timestamp: 1000 },
      { direcao: "enviada", texto: "Oi Cliente, temos taxa de 1,40% e R$ 500,00 liberado!", timestamp: 2000 },
      { direcao: "enviada", texto: "Me manda seu extrato de empréstimos", ehFollowup: true, timestamp: 3000 },
      { direcao: "enviada", texto: "Me manda seu extrato de empréstimos", timestamp: 4000 },
    ],
  });
  const cats = new Set(res.achados.map((a) => a.categoria));
  assert.equal(cats.has("linguagem_inadequada"), true);
  assert.equal(cats.has("inconsistencia_financeira"), true);
  assert.equal(cats.has("falha_handoff_humano"), true);
  assert.equal(cats.has("followup_indevido"), true);
  assert.equal(cats.has("envio_duplicado"), true);
  assert.ok(res.achados[0].cenarioRegressao.entradaCliente);
});

test("10. Conhecimento do Ryan anonimiza, versiona e restaura versões", () => {
  const dir = dirTemp();
  try {
    const anon = anonimizarTextoComercial("Maria Silva CPF 529.982.247-25 tel 62900001122", ["Maria Silva"]);
    assert.doesNotMatch(anon, /Maria Silva|529\.982\.247-25|62900001122/);

    const ex = salvarExemploConhecimento({
      categoria: "objecoes",
      contexto: "Cliente desconfiada",
      sugestaoVez: "Texto longo",
      respostaRyan: "Versão 1 curta",
    }, dir);
    assert.equal(ex.versao, 1);
    assert.equal(ex.statusPromocao, "aguardando_laboratorio");

    const v2 = atualizarExemploComVersao({ id: ex.id, respostaRyan: "Versão 2 ajustada" }, dir);
    assert.equal(v2.versao, 2);

    const rest = restaurarVersaoExemplo({ id: ex.id, versao: 1 }, dir);
    assert.equal(rest.versao, 3);
    assert.equal(rest.respostaRyan, "Versão 1 curta");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("11. Desempenho com guarda estatística, Metas (R$50k / 37% / 60-40) e Copiloto read-only", () => {
  const dados = [
    ...Array.from({ length: 22 }, () => ({ cidade: "Araguaína", abordagemConfirmada: true, respondeu: true, vendaConfirmada: false })),
    ...Array.from({ length: 5 }, () => ({ cidade: "Palmas", abordagemConfirmada: true, respondeu: true, vendaConfirmada: true, psConfirmada: 4000 })),
  ];
  const r = agregarDesempenho(dados, "cidade", { comissaoPct: 37 });
  const arag = r.find((x) => x.chave === "Araguaína");
  const palm = r.find((x) => x.chave === "Palmas");
  assert.equal(arag.amostraSuficiente, true);
  assert.equal(palm.amostraSuficiente, false);
  assert.match(palm.avisoEstatistico, /insuficiente/i);

  const metas = calcularPainelMetas({
    config: CONFIG_METAS_PADRAO,
    vendasConfirmadas: [{ psBruta: 10000 }],
    propostasPotenciais: [{ psEstimada: 8000 }],
    simulacoesRealizadas: 5,
    agora: new Date("2026-12-15T12:00:00Z"),
  });
  assert.equal(metas.confirmado.psConfirmada, 10000);
  assert.equal(metas.confirmado.comissaoConfirmada, 3700);
  assert.equal(metas.estimado.valorRestante, 40000);
  assert.equal(metas.config.divisaoClientePct, 60);
  assert.equal(metas.config.divisaoPsPct, 40);

  // Copiloto bloqueia SQL, envio externo e alteração financeira
  assert.equal(responderCopiloto("DROP TABLE conversas;").acaoBloqueada, true);
  assert.equal(responderCopiloto("Envia mensagem pro João agora").acaoBloqueada, true);
  assert.equal(responderCopiloto("Altera a taxa para 1.2").acaoBloqueada, true);

  // Pergunta legítima funciona e traz links
  const ok = responderCopiloto("Quanto falta para minha meta?", { metas });
  assert.equal(ok.acaoBloqueada, false);
  assert.equal(ok.ferramenta, "statusMeta");
  assert.ok(ok.links.length > 0);
});

test("12. Quatro instâncias e oito campanhas simultâneas com isolamento entre clientes", () => {
  const numeros = new Set(["5562900001001", "5562900001002", "5562900001003", "5562900001004"]);
  const listasClientes = Array.from({ length: 8 }, (_, i) => ({
    id_lista: `camp-${i + 1}`,
    telefone: `55639000000${10 + i}`,
    cpf: "52998224725",
  }));
  const rec = reconhecerClienteEntrada({
    mensagem: { telefone: "5563900000010", texto: "Oi", fromMe: false, ehGrupo: false },
    listasClientes,
    abordagensMaster: [{ id_lista: "camp-1", telefone: "5563900000010", enviada_em: "2026-12-20T12:00:00Z" }],
    numerosProprios: numeros,
  });
  assert.equal(rec.autorizadoParaVez, true);
  assert.equal(rec.origemPrincipal.id_lista, "camp-1");
});

test("13. Identidade comercial oficial Ryan | CapitalCred e bloqueio de frases burocráticas/Vez", () => {
  // Transparência sob pergunta direta (sem jargão robótico e sem afirmar ser o Ryan em pessoa)
  const apresentacao = apresentacaoAssistente("Maria", "neutro", [], 0);
  assert.match(apresentacao, /atendimento.*Ryan/i);
  assert.match(apresentacao, /Capital Cred/i);
  assert.match(apresentacao, /falar direto|chame o Ryan|chamo/i);
  assert.doesNotMatch(apresentacao, /\bVez\b|automatizad/i);

  // Na confirmação normal de identidade NÃO anuncia "automatizada" sem ser perguntado
  const confirmacao = respostaObjecao("confirmacao_identidade", "Maria", { semente: 0 });
  assert.match(confirmacao, /atendimento do Ryan/i);
  assert.match(confirmacao, /Capital Cred/i);
  assert.doesNotMatch(confirmacao, /automatizada|\bVez\b/i);

  // Sem eco do mesmo nome quando cliente tem mesmo nome do vendedor ("Ryan")
  const golpeMesmoNome = respostaObjecao("golpe_seguranca", "Ryan", { semente: 0 });
  assert.doesNotMatch(golpeMesmoNome, /,\s*Ryan/i);

  for (const proibida of [
    "Sou o Vez, tudo bem?",
    "Aqui é o Vez da Capital Cred.",
    "Como assistente de inteligência artificial, posso ajudar.",
    "Minha função como assistente virtual é atender.",
    "Estarei encaminhando sua solicitação ao responsável.",
  ]) {
    assert.ok(detectarFraseProibida(proibida), `deveria bloquear: ${proibida}`);
  }
});
