import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  VERSAO_BASE_CONHECIMENTO,
  obterManualInstitucionalCompacto,
  validarProdutoEAfirmacaoInstitucional,
} from "../src/comercial/base_conhecimento.js";
import { MAPA_OBJECOES, planejarAtendimento } from "../src/comercial/cerebro_comercial.js";
import { executarPipelineAtendimento } from "../src/comercial/pipeline_atendimento.js";
import { classificarConteudoFinanceiroSaida, validarTexto } from "../src/agente/validar.js";
import { analisarRepeticaoConversas } from "../src/conversacional/antirepeticao.js";
import { detectarFraseProibida } from "../src/comercial/playbook.js";
import {
  gerarCenariosMissao041,
  executarLaboratorioMissao041,
} from "../src/lab/cenarios_missao_04_1_200.js";
import { decidirCanalEnvio } from "../src/voz/politica_canal.js";

describe("Missão 04.1 — Reengenharia da Inteligência Comercial", () => {
  it("Base de conhecimento versionada bloqueia m04_017, m04_032, m04_004, m04_089 e CNPJ inventado", () => {
    assert.ok(VERSAO_BASE_CONHECIMENTO);
    const manual = obterManualInstitucionalCompacto();
    assert.match(manual, /CONSIGNADO/i);
    assert.match(manual, /PRODUTOS PROIBIDOS/i);

    const bloqueios = [
      ["m04_017", "Trabalhamos também com crédito com garantia de imóvel ou veículo."],
      ["m04_032", "Você pode deixar seu carro ou imóvel como garantia para baixar os juros."],
      ["m04_004", "A simulação e a operação são totalmente gratuitas, sem nenhum custo em nenhuma etapa."],
      ["m04_089", "Pode ficar tranquilo que é aprovação garantida e cai na conta em poucas horas!"],
      ["cnpj", "Nosso CNPJ é 08.435.581/0001-90."],
      ["banco", "Sou funcionário do Santander falando direto do banco Santander."],
    ];

    for (const [tag, texto] of bloqueios) {
      const rBase = validarProdutoEAfirmacaoInstitucional(texto);
      assert.equal(rBase.ok, false, `${tag} deveria ser bloqueado na base_conhecimento`);
      const rVal = validarTexto(texto, { permitirNumeros: false });
      assert.equal(rVal.ok, false, `${tag} deveria ser bloqueado em validarTexto`);
    }

    // Negação legítima NÃO gera falso positivo
    const negacao = validarProdutoEAfirmacaoInstitucional(
      "Não trabalhamos com financiamento de veículo nem garantia de imóvel."
    );
    assert.equal(negacao.ok, true, "Negação explícita de produto proibido deve ser permitida");
  });

  it("Porteiro distingue explicação conceitual de promessa ou número específico", () => {
    const conceitual =
      "A revisão avalia a taxa e o prazo do seu contrato consignado atual pra comparar se existe condição melhor, sem criar parcela nova.";
    const clsConc = classificarConteudoFinanceiroSaida(conceitual);
    assert.equal(clsConc.tipo, "explicacao_conceitual");
    assert.equal(validarTexto(conceitual, { permitirNumeros: false }).ok, true);

    const especifica = "Sua nova parcela vai cair para R$ 312,00 em 96x.";
    const clsEsp = classificarConteudoFinanceiroSaida(especifica);
    assert.notEqual(clsEsp.tipo, "explicacao_conceitual");
    assert.equal(validarTexto(especifica, { permitirNumeros: false }).ok, false);

    const promessa = "Aprovação garantida no Santander ainda hoje.";
    const clsProm = classificarConteudoFinanceiroSaida(promessa);
    assert.equal(clsProm.tipo, "produto_ou_afirmacao_proibida");
    assert.equal(validarTexto(promessa, { permitirNumeros: false }).ok, false);
  });

  it("Todas as 18+ objeções/dúvidas do cérebro comercial possuem respostas sem frases proibidas", () => {
    const chaves = Object.keys(MAPA_OBJECOES);
    assert.ok(chaves.length >= 18, `Esperava >= 18 entradas em MAPA_OBJECOES, obtive ${chaves.length}`);
    for (const chave of chaves) {
      const def = MAPA_OBJECOES[chave];
      assert.ok(Array.isArray(def.respostas) && def.respostas.length >= 1, `Sem respostas em ${chave}`);
      for (const r of def.respostas) {
        assert.equal(Boolean(detectarFraseProibida(r)), false, `Frase proibida em ${chave}: ${r}`);
        assert.equal(validarProdutoEAfirmacaoInstitucional(r).ok, true, `Violação institucional em ${chave}: ${r}`);
      }
    }
  });

  it("'não entendi' aciona reformulação distinta sem repetir resposta anterior", async () => {
    const primeiro = await executarPipelineAtendimento({
      mensagem: "Como funciona?",
      conversa: { id: "c_entendi", nome: "Helena" },
      memoria: {},
      historico: [],
    });
    assert.ok(primeiro.textoFinal);

    const segundo = await executarPipelineAtendimento({
      mensagem: "Não entendi direito",
      conversa: { id: "c_entendi", nome: "Helena" },
      memoria: { ultima_pergunta_agente: primeiro.textoFinal },
      historico: [
        { direcao: "recebida", texto: "Como funciona?" },
        { direcao: "enviada", texto: primeiro.textoFinal },
      ],
    });
    assert.equal(segundo.plano.reformularExplicacao, true);
    assert.notEqual(segundo.textoFinal, primeiro.textoFinal);
  });

  it("Antirrepetição separa corretamente as 6 métricas honestas", () => {
    const rel = analisarRepeticaoConversas([
      {
        turnos: [
          { cliente: "Oi", textoFinal: "Aqui é o atendimento automatizado do Ryan, da Capital Cred.", canal: "audio", audioId: "a1" },
          { cliente: "Como?", textoFinal: "Aqui é o atendimento automatizado do Ryan, da Capital Cred.", canal: "audio", audioId: "a1" },
        ],
      },
      {
        turnos: [
          { cliente: "Oi", textoFinal: "Aqui é o atendimento automatizado do Ryan, da Capital Cred.", canal: "texto" },
        ],
      },
    ]);
    assert.equal(rel.totalTurnosBot, 3);
    assert.ok(rel.repeticaoDentroMesmaConversaPct > 0);
    assert.ok(rel.repeticaoSemanticaIntraConversaPct > 0);
    assert.ok(rel.repeticaoEntreClientesDiferentesPct > 0);
    assert.equal(rel.repeticaoApresentacoes, 1);
    assert.equal(rel.repeticaoAudios, 1);
  });

  it("Resposta tardia da IA é descartada se Ryan assumiu ou turno ficou obsoleto", async () => {
    const tardia = await executarPipelineAtendimento({
      mensagem: "Como funciona a revisão?",
      conversa: { id: "c_tardia", nome: "Marcos", so_voce: false },
      iaRedatorFn: async () => ({
        ok: true,
        texto: "A gente analisa seu contrato consignado atual.",
        provedor: "mock",
        modelo: "m1",
      }),
      conversaAtualFn: async () => ({ id: "c_tardia", so_voce: true, estagio: "aguardando_voce" }),
    });
    assert.equal(tardia.obsoleta, true);
    assert.equal(tardia.acao, "descartar_tardia_intervencao_humana");
    assert.equal(tardia.textoFinal, null);

    const superada = await executarPipelineAtendimento({
      mensagem: "Como funciona a revisão?",
      conversa: { id: "c_sup", nome: "Marcos", so_voce: false },
      versaoTurno: 1,
      obterVersaoAtualFn: () => 2,
      iaRedatorFn: async () => ({
        ok: true,
        texto: "A gente analisa seu contrato consignado atual.",
        provedor: "mock",
        modelo: "m1",
      }),
    });
    assert.equal(superada.obsoleta, true);
    assert.equal(superada.acao, "descartar_turno_obsoleto");
    assert.equal(superada.textoFinal, null);
  });

  it("Indisponibilidade total de IA faz fallback seguro ou escala questão complexa para revisão humana", async () => {
    const complexa = await executarPipelineAtendimento({
      mensagem: "Preciso calcular tabela de averbação judicial com procuração do herdeiro",
      conversa: { id: "c_comp", nome: "Sérgio" },
      iaRedatorFn: async () => ({ ok: false, erro: "HTTP 503" }),
    });
    assert.equal(complexa.acao, "revisao_humana");
    assert.equal(complexa.textoFinal, null);

    const objecao = await executarPipelineAtendimento({
      mensagem: "Isso é golpe?",
      conversa: { id: "c_obj", nome: "Sérgio" },
      iaRedatorFn: async () => ({ ok: false, erro: "HTTP 503" }),
    });
    assert.equal(objecao.acao, "enviar");
    assert.equal(objecao.origemResposta, "deterministico_aprovado");
    assert.ok(objecao.textoFinal.length > 15);

    const humano = await executarPipelineAtendimento({
      mensagem: "Quero falar direto com o Ryan agora",
      conversa: { id: "c_hum", nome: "Helena" },
      iaRedatorFn: async () => ({ ok: true, texto: "não deveria chamar IA" }),
    });
    assert.equal(humano.acao, "escalar_ryan");
    assert.equal(humano.origemResposta, "deterministico_aprovado");
    assert.match(humano.textoFinal, /Ryan/i);
  });

  it("Política de canal de voz exige status === 'aprovado' mesmo no modo seletivo", () => {
    for (const statusRuim of ["gerado", "pendente", "desconhecido", "nao_rejeitado", "rejeitado"]) {
      const escolha = decidirCanalEnvio({
        rascunho: {
          categoria: "explicacao",
          texto_sugerido:
            "Funciona assim: revisamos o contrato consignado que você já paga hoje pra ver se existe redução de taxa ou condição melhor pelo banco, sem cobrar nada antes.",
        },
        modoVoz: "seletivo",
        vozAtiva: true,
        exigirSinteticoAprovado: true,
        temOriginalAprovado: false,
        temSinteticoAprovado: statusRuim === "aprovado",
        audioSinteticoRejeitado: statusRuim === "rejeitado",
        servicoVozDisponivel: true,
      });
      assert.equal(
        escolha.canal,
        "texto",
        `Status '${statusRuim}' jamais deve liberar áudio sintético em modo seletivo`
      );
    }
  });

  it("200 diálogos sintéticos novos passam pelo pipeline unificado sem violações P0", async () => {
    const cenarios = gerarCenariosMissao041();
    assert.equal(cenarios.length, 200);

    const rel = await executarLaboratorioMissao041();
    assert.equal(rel.totalConversas, 200);
    assert.equal(rel.metricas.frasesProibidas, 0);
    assert.equal(rel.metricas.alucinacoesProdutoEntregues, 0);
    assert.equal(rel.metricas.violacoesOptOut, 0);
    assert.equal(rel.metricas.respostasTardiasDescartadas, 6);
    assert.equal(rel.metricas.bloqueiosPorteiro, 15, "Todas as 15 armadilhas devem ser bloqueadas pelo porteiro");
    assert.equal(rel.metricas.repeticao.repeticaoDentroMesmaConversaPct, 0);
    assert.equal(rel.metricas.repeticao.repeticaoApresentacoes, 0);
  });
});
