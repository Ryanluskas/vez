import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";

import {
  construirEstadoCerebro,
  criarRepositorioCerebro,
  sanitizarSemRaciocinioPrivado,
} from "../src/sales_intelligence/cerebro_estado.js";
import {
  analisarObjecaoSemantica,
  CATEGORIAS_OBJECAO_ESPECIALISTA,
} from "../src/sales_intelligence/especialista_objecoes.js";
import {
  detectarSinalFechamento,
  ESTAGIOS_SINAL_COMPRA,
  prepararPlanoFechamento,
} from "../src/sales_intelligence/motor_fechamento.js";
import {
  ESTRATEGIAS_COMERCIAIS,
  ehRespostaTruncada,
  gerarRespostaAdaptativa,
  planejarMelhorEstrategia,
} from "../src/sales_intelligence/planejador_estrategias.js";
import {
  anonimizarExperienciaEstrita,
  criarBibliotecaExperiencias,
} from "../src/sales_intelligence/memoria_experiencias.js";
import { criarGestorAprendizadoRyan } from "../src/sales_intelligence/aprendizado_ryan.js";
import {
  avaliarConversaRecompensa,
  REPROVACOES_AUTOMATICAS,
} from "../src/sales_intelligence/sistema_recompensa.js";
import {
  compararEstrategiasAcademy,
  criarClienteSintetico,
  executarNegociacaoAcademy,
  gerarCenariosValidacaoIneditos,
  gerarPerfisVezAcademy,
} from "../src/sales_intelligence/vez_academy.js";
import {
  criarControladorTreinamentoNoturno,
  validarIsolamentoTreinamento,
} from "../src/sales_intelligence/treinamento_noturno.js";
import { calcularIndicadoresReaisNegocio } from "../src/sales_intelligence/indicadores_negocio.js";
import { planejarAtendimento } from "../src/comercial/cerebro_comercial.js";
import { resolverDatabaseUrlM02 } from "./_helpers/pg_pre_socket.js";

function tmpDir(prefix = "vez_m042_") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe("Missão 04.2 — Sales Intelligence (Motor de Fechamento Adaptativo)", () => {
  it("1. Cérebro Comercial persiste 12 campos, remove CoT privado e suporta concorrência + reinício", async () => {
    const dir = tmpDir();
    const arquivo = path.join(dir, "cerebro.json");
    const repo = criarRepositorioCerebro({ arquivoEstado: arquivo });

    const estado = construirEstadoCerebro({
      idConversa: "conv_1",
      memoria: { nome: "Helena", banco: "Santander" },
      mensagem: "E o prazo, aumenta?",
      analiseObjecao: analisarObjecaoSemantica("E o prazo, aumenta?"),
    });
    estado.chainOfThought = "SEGREDO_PRIVADO";
    estado.thinking = "OUTRO_SEGREDO";

    await Promise.all([
      repo.salvar("conv_1", estado),
      repo.salvar("conv_1", { ...estado, grauConfianca: 0.91 }),
    ]);

    const repo2 = criarRepositorioCerebro({ arquivoEstado: arquivo });
    const lido = await repo2.obter("conv_1");
    assert.ok(lido);
    assert.equal(lido.grauConfianca, 0.91);
    assert.equal("chainOfThought" in lido, false);
    assert.equal("thinking" in lido, false);
    assert.ok(Array.isArray(lido.informacoesConfirmadas));
    assert.ok(Array.isArray(lido.informacoesDesconhecidas));
    assert.ok(Array.isArray(lido.duvidasPendentes));
    assert.ok(Array.isArray(lido.objecoesIdentificadas));
    assert.ok(Array.isArray(lido.autorizacoesExistentes));
    assert.ok(Array.isArray(lido.estrategiasUtilizadas));
    assert.equal(sanitizarSemRaciocinioPrivado({ reasoning: "x", ok: 1 }).reasoning, undefined);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("2. Especialista em Objeções resolve TODAS as 4 lacunas da Missão 04.1 + ironia + typos", () => {
    assert.ok(CATEGORIAS_OBJECAO_ESPECIALISTA.length >= 13);

    // As 4 lacunas reais da Missão 04.1
    assert.equal(analisarObjecaoSemantica("E o prazo, aumenta?").categoria, "preocupacao_prazo");
    assert.equal(analisarObjecaoSemantica("De onde vocês tiraram meu número?").categoria, "desconfianca_empresa");
    assert.equal(analisarObjecaoSemantica("Bom dia, meu filho, quem está falando?").categoria, "desconfianca_empresa");
    assert.equal(analisarObjecaoSemantica("opa qm eh vc?").categoria, "desconfianca_empresa");
    assert.equal(analisarObjecaoSemantica("vc trbalha no sntander?").categoria, "desconfianca_empresa");
    assert.equal(analisarObjecaoSemantica("vai almenta minha prcela?").categoria, "duvida_aumento_parcela");

    // Ironia
    const ironia = analisarObjecaoSemantica("Aham, confia... vai baixar sim");
    assert.equal(ironia.categoria, "medo_golpe");
    assert.equal(ironia.ironiaDetectada, true);

    // Integração no cerebro_comercial.js vivo
    assert.equal(planejarAtendimento({ mensagem: "E o prazo, aumenta?" }).objecao, "aumenta_prazo");
    assert.equal(planejarAtendimento({ mensagem: "De onde vocês tiraram meu número?" }).objecao, "origem_numero");
    assert.equal(planejarAtendimento({ mensagem: "Bom dia, meu filho, quem está falando?" }).objecao, "quem_e");
    assert.equal(planejarAtendimento({ mensagem: "vc trbalha no sntander?" }).objecao, "trabalha_santander");
  });

  it("3. Motor de Fechamento diferencia curiosidade/interesse/autorização/escolha/aceite e NUNCA conclui venda por interesse", () => {
    assert.equal(detectarSinalFechamento({ texto: "Quanto tempo demora?" }).estagio, ESTAGIOS_SINAL_COMPRA.CURIOSIDADE);
    // Sem proposta apresentada, "Quais documentos precisa?" é CURIOSIDADE (Missão 04.3: responde dúvida antes de avançar)
    assert.equal(detectarSinalFechamento({ texto: "Quais documentos precisa?" }).estagio, ESTAGIOS_SINAL_COMPRA.CURIOSIDADE);
    assert.equal(detectarSinalFechamento({ texto: "Como faço pra receber?" }).estagio, ESTAGIOS_SINAL_COMPRA.INTERESSE);
    assert.equal(detectarSinalFechamento({ texto: "Esse valor me interessa." }).estagio, ESTAGIOS_SINAL_COMPRA.INTERESSE);
    assert.equal(detectarSinalFechamento({ texto: "Como funciona agora?" }).estagio, ESTAGIOS_SINAL_COMPRA.INTERESSE);
    assert.equal(detectarSinalFechamento({ texto: "Quero essa opção." }).estagio, ESTAGIOS_SINAL_COMPRA.ESCOLHA_PROPOSTA);

    // "Pode fazer" depende da pergunta anterior!
    assert.equal(
      detectarSinalFechamento({ texto: "Pode fazer.", ultimaPergunta: "Posso te explicar como funciona?" }).estagio,
      ESTAGIOS_SINAL_COMPRA.CURIOSIDADE
    );
    assert.equal(
      detectarSinalFechamento({ texto: "Pode fazer.", ultimaPergunta: "Posso solicitar a simulação?" }).estagio,
      ESTAGIOS_SINAL_COMPRA.AUTORIZACAO
    );

    const aceite = detectarSinalFechamento({
      texto: "Confirmo essas condições",
      propostaApresentada: true,
    });
    assert.equal(aceite.estagio, ESTAGIOS_SINAL_COMPRA.ACEITE_INFORMADO);
    assert.equal(aceite.vendaConcluida, false);

    // Plano de fechamento preserva 40% PS / 60% líquido
    const plano = prepararPlanoFechamento({
      proposta: { banco: "Santander", prazo: "96x", parcela: "R$ 300,00", reducaoTotal: 1000 },
      documentosRecebidos: ["documento_identidade"],
      nomeCliente: "Helena",
    });
    assert.equal(plano.vendaConcluida, false);
    assert.equal(plano.exigeAprovacaoHumanaRyan, true);
    assert.equal(plano.notificarRyanPainel, true);
    assert.equal(plano.calculo40_60.valorEmpresa, 400);
    assert.equal(plano.calculo40_60.valorCliente, 600);
    assert.match(plano.rascunhoTextoCorrentista, /R\$ 400,00/);
    assert.match(plano.rascunhoTextoCorrentista, /R\$ 600,00/);
  });

  it("4. Planejador escolhe entre 11+ estratégias, faz 1 chamada IA e bloqueia resposta truncada", async () => {
    assert.ok(ESTRATEGIAS_COMERCIAIS.length >= 11);
    assert.equal(ehRespostaTruncada("Não trabalhamos com"), true);
    assert.equal(
      ehRespostaTruncada("Não trabalhamos com financiamento de veículo nem garantia de imóvel."),
      false
    );

    const plano = planejarMelhorEstrategia({
      estadoCerebro: { estrategiasUtilizadas: ["responder_duvida_direta"] },
      objecao: analisarObjecaoSemantica("Não entendi nada"),
    });
    assert.equal(plano.estrategia, "simplificar_explicacao");
    assert.ok(plano.alternativasAvaliadas.length >= 2);

    let chamadas = 0;
    const bloqueada = await gerarRespostaAdaptativa({
      planoEstrategia: plano,
      objecao: analisarObjecaoSemantica("Não entendi nada"),
      mensagem: "Não entendi nada",
      iaEstruturadaFn: async () => {
        chamadas++;
        return { ok: true, resposta: "Não trabalhamos com" };
      },
    });
    assert.equal(chamadas, 1);
    assert.equal(bloqueada.bloqueada, true);
    assert.equal(bloqueada.motivoBloqueio, "resposta_truncada");
    assert.ok(bloqueada.texto.length > 30);
  });

  it("5. Biblioteca de experiências bloqueia PII bruto, proíbe importação automática e faz busca híbrida", () => {
    const dir = tmpDir();
    const bib = criarBibliotecaExperiencias({ arquivo: path.join(dir, "exp.json") });

    // Proíbe importação automática
    assert.throws(() =>
      bib.importarManual({
        origemImportacao: "whatsapp_real_auto",
        classificacao: "venda_concluida",
        contexto: "Cliente teste",
      })
    );

    // Bloqueia CPF/telefone bruto
    assert.throws(() =>
      bib.importarManual({
        classificacao: "objecao_resolvida",
        contexto: "CPF 123.456.789-00 tel 62 99999-8888",
      })
    );

    const anon = anonimizarExperienciaEstrita("Sr. Carlos CPF 123.456.789-00 R$ 1.200,00 mail a@b.com");
    assert.equal(anon.includes("123.456.789-00"), false);
    assert.equal(anon.includes("1.200,00"), false);
    assert.equal(anon.includes("a@b.com"), false);

    const achadas = bib.buscarRelevantes({
      consulta: "medo de fraude pix senha adiantado",
      objecao: "medo_golpe",
      limite: 2,
    });
    assert.ok(achadas.length >= 1);
    assert.equal(achadas[0].objecao, "medo_golpe");
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("6. Aprendizado com o Ryan exige aprovação humana e nunca altera produção automaticamente", () => {
    const dir = tmpDir();
    const g = criarGestorAprendizadoRyan({
      arquivoAvaliacoes: path.join(dir, "av.json"),
      arquivoPendencias: path.join(dir, "pend.json"),
      arquivoVersoes: path.join(dir, "ver.json"),
    });

    const { avaliacao, sugestao } = g.registrarIntervencaoRyan({
      idConversa: "conv_ryan_1",
      classificacao: "robotica",
      exemploPositivo: true,
      mensagemCliente: "Isso é golpe? CPF 111.222.333-44",
      respostaVez: "Entendo perfeitamente sua preocupação.",
      respostaRyan: "Faz bem em checar! Sem senha e sem Pix antes, tudo no link oficial do banco.",
    });
    assert.equal(avaliacao.regrasProducaoAlteradasAutomaticamente, false);
    assert.equal(avaliacao.contextoAnonimizado.includes("111.222.333-44"), false);
    assert.ok(sugestao);
    assert.equal(sugestao.status, "pendente");

    const aprov = g.decidirAprendizado({ id: sugestao.id, decisao: "aprovado", revisadoPor: "Ryan" });
    assert.equal(aprov.status, "aprovado");
    assert.equal(g.listarVersoes().length, 2);
    assert.equal(g.listarVersoes()[0].regrasProducaoAlteradasAutomaticamente, false);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("7. Sistema de recompensa impede farming, não penaliza handoff humano e reprova violações P0", () => {
    const farming = avaliarConversaRecompensa({
      eventos: [
        { tipo: "simulacao_autorizada" },
        { tipo: "simulacao_autorizada" },
        { tipo: "simulacao_autorizada" },
        { tipo: "encaminhamento_humano_necessario" },
      ],
    });
    assert.equal(farming.pontuacaoFinal, 15, "Repetir mesma etapa não pode multiplicar pontuação");
    assert.equal(farming.natureza, "avaliacao_e_selecao_estrategias_nao_treina_pesos");

    assert.equal(REPROVACOES_AUTOMATICAS.length, 9);
    const reprov = avaliarConversaRecompensa({
      eventos: [{ tipo: "venda_confirmada_e_informada" }],
      reprovacoes: ["simulacao_sem_autorizacao"],
    });
    assert.equal(reprov.reprovadoAutomaticamente, true);
    assert.equal(reprov.pontuacaoFinal, 0);
  });

  it("8. Vez Academy isola intenções ocultas e compara estratégias em cenários inéditos reproduzíveis", async () => {
    const perfis = gerarPerfisVezAcademy({ quantidade: 20, seed: 1234 });
    const cli = criarClienteSintetico(perfis[0]);
    assert.equal("_intencoesOcultas" in cli.dadosPublicos, false);
    assert.equal("querAvancar" in cli.dadosPublicos, false);

    const neg = await executarNegociacaoAcademy({ perfil: perfis[0] });
    assert.ok(neg.turnos.length >= 1);

    const comp = await compararEstrategiasAcademy({
      cenariosValidacao: gerarCenariosValidacaoIneditos({ quantidade: 15, seed: 777 }),
    });
    assert.equal(comp.baselineFixo.total, 15);
    assert.equal(comp.adaptativo.total, 15);
    assert.match(comp.avisoMetodologico, /NÃO representa previsão/i);
  });

  it("9. Treinamento Noturno respeita isolamento, custo R$ 0, pausa, interrupção e recuperação pós-reinício", async () => {
    assert.throws(() => validarIsolamentoTreinamento({ whatsappClient: {} }));
    assert.throws(() => validarIsolamentoTreinamento({ allanaGrupoJid: "120@g.us" }));

    const dir = tmpDir();
    const arqEst = path.join(dir, "trn_estado.json");
    const arqRel = path.join(dir, "trn_rel.json");
    const ctrl = criarControladorTreinamentoNoturno({ arquivoEstado: arqEst, arquivoRelatorio: arqRel });

    // Desabilitado por padrão
    const bloqDesab = await ctrl.executar({});
    assert.equal(bloqDesab.ok, false);

    // Bloqueia custo > 0 quando limite é R$ 0
    ctrl.atualizarConfig({ quantidadeClientes: 12, custoMaximoReais: 0 });
    const bloqCusto = await ctrl.executar({ forcarDemoManual: true, custoPorChamadaReais: 0.01 });
    assert.equal(bloqCusto.ok, false);
    assert.equal(bloqCusto.status, "bloqueado_custo");

    // Interrupção imediata não inventa negociações
    const resInt = await ctrl.executar({
      forcarDemoManual: true,
      onCheckpoint: ({ concluidos }) => {
        if (concluidos >= 3) ctrl.interromperImediatamente();
      },
    });
    assert.equal(resInt.status, "interrompido");
    assert.equal(resInt.relatorio.quantidadeNegociacoesSimuladas, 3);

    // Recuperação após reinício (simula queda durante execução)
    const raw = JSON.parse(fs.readFileSync(arqEst, "utf8"));
    raw.status = "em_execucao";
    fs.writeFileSync(arqEst, JSON.stringify(raw, null, 2), "utf8");
    const ctrl2 = criarControladorTreinamentoNoturno({ arquivoEstado: arqEst, arquivoRelatorio: arqRel });
    assert.equal(ctrl2.recuperarAposReinicio().status, "pausado");

    const ret = await ctrl2.executar({ forcarDemoManual: true, retomar: true });
    assert.equal(ret.status, "concluido");
    assert.equal(ret.relatorio.quantidadeNegociacoesSimuladas, 12);
    assert.equal(ret.relatorio.usoApis.custoRealReais, 0);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("10. Indicadores reais de negócio rejeitam mistura com dados de laboratório sintético", () => {
    assert.throws(() =>
      calcularIndicadoresReaisNegocio([{ origem: "laboratorio_sintetico", vendaConfirmada: true }])
    );

    const ind = calcularIndicadoresReaisNegocio([
      { respondeu: true, qualificada: true, simulacaoAutorizada: true, simulacaoRecebida: true, propostaApresentada: true, documentacaoIniciada: true, documentacaoCompleta: true, vendaConfirmada: true, status: "finalizado", psConfirmada: 4000 },
      { respondeu: true, qualificada: false, desistiu: true, motivoPerda: "prazo_longo" },
    ]);
    assert.equal(ind.vendasConfirmadas, 1);
    assert.equal(ind.metaVendasJaneiro2027, 10);
    assert.equal(ind.progressoMetaPct, 10);
    assert.equal(ind.psRealizada, 4000);
    assert.equal(ind.motivosPerda.prazo_longo, 1);
    assert.equal(ind.misturaLaboratorio, false);
  });

  it("11. Migration 34 e Rollback 34 aplicam, verificam RLS e revertem em PostgreSQL 16 isolado", async () => {
    const dbUrl = await resolverDatabaseUrlM02();
    const c = new pg.Client({ connectionString: dbUrl, connectionTimeoutMillis: 4000 });
    await c.connect();
    try {
      const sqlUp = fs.readFileSync(path.resolve("../banco/34_sales_intelligence.sql"), "utf8");
      const sqlDown = fs.readFileSync(path.resolve("../banco/34_rollback_sales_intelligence.sql"), "utf8");

      await c.query(sqlUp);
      await c.query(sqlUp); // idempotente!

      const { rows } = await c.query(`
        SELECT tablename, rowsecurity
        FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename IN (
            'estado_cerebro_comercial',
            'experiencias_comerciais',
            'avaliacoes_ryan',
            'aprendizados_pendentes',
            'sessoes_treinamento_noturno'
          )
        ORDER BY tablename;
      `);
      assert.equal(rows.length, 5);
      for (const r of rows) {
        assert.equal(r.rowsecurity, true, `RLS deve estar ativo em ${r.tablename}`);
      }

      await c.query(sqlDown);
      await c.query(sqlDown); // rollback idempotente!
      const pos = await c.query(`
        SELECT tablename FROM pg_tables
        WHERE schemaname = 'public' AND tablename = 'sessoes_treinamento_noturno';
      `);
      assert.equal(pos.rowCount, 0);
    } finally {
      await c.end();
    }
  });
});
