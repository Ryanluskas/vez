import assert from "node:assert/strict";
import test from "node:test";
import { criarAmbienteVez } from "../src/lab/vez_ambiente.js";
import { criarAllanaSintetica, criarOperacaoHomologacao } from "../src/lab/operacao_homologacao.js";
import { interpretarTsvOcr, lerCardAllana } from "../src/allana/ocr_local.js";

const dados = (nome) => `Nome: ${nome}\nCPF: 012.345.678-90\nCidade: Araguaína\nConvênio: Prefeitura de Araguaína\nAutorizo a simulação`;
const cenario = (i) => ({ sintetico: true, telefone: `5500999${String(i).padStart(6, "0")}`,
  nomeCliente: "Cliente Sintético", idCenario: `HOMOLOG-${i}`, seed: i, operacaoAutomatica: true, instancia: `gateway-lab-${i % 4}` });
const pedir = (a, texto, idMensagem, extra = {}) => a.receberTurno({ mensagens: [{ texto, idMensagem, ...extra }] });

test("operação homologada: autorização, proposta no canal simulado, citação, documentos e CRM", async (t) => {
  const a = await criarAmbienteVez({ cenario: cenario(111) });
  t.after(() => a.encerrar());
  const primeira = await pedir(a, "Quero uma simulação", "interesse");
  assert.equal(primeira.operacao.estado, "coleta");
  const incompleta = await pedir(a, dados("Cliente Sintético").replace("Autorizo a simulação", "Ainda não autorizo a simulação"), "sem-autorizacao");
  assert.equal(incompleta.operacao.pedido, null);
  await pedir(a, "Quero voltar a simular", "novo-interesse");
  const r = await pedir(a, dados("Cliente Sintético"), "autorizacao");
  assert.equal(r.operacao.estado, "aguardando_aprovacao");
  assert.ok(r.respostas.every((m) => !m.texto.includes("R$")));
  assert.equal(r.operacao.pedido.mensagem.split("\n").length, 3);
  assert.equal(r.operacao.pedido.autorizacao, "autorizacao");
  await a.atualizarEtapa({ etapa: "em_negociacao", soVoce: true });
  await assert.rejects(a.operar({ acao: "aprovar", versao: 1 }), /atendimento suspenso/);
  await a.atualizarEtapa({ etapa: "em_negociacao", soVoce: false });
  await assert.rejects(a.operar({ acao: "aprovar", versao: 0 }), /versão/);
  const aprovado = await a.operar({ acao: "aprovar", versao: 1 });
  assert.equal(aprovado.respostas.length, 1);
  assert.equal(aprovado.respostas[0].destino, cenario(111).telefone + "@c.us");
  assert.match(aprovado.respostas[0].texto, /Margem utilizada R\$ 0,00/);
  assert.ok(aprovado.operacao.proposta.entrega);
  await assert.rejects(a.operar({ acao: "aprovar", versao: 1 }), /versão/);
  const escolha = await pedir(a, "Escolho 144x", "aceite", { citadaId: aprovado.operacao.proposta.entrega });
  assert.equal(escolha.operacao.confirmacao.prazo, 144);
  assert.equal((await a.obterEvidencias()).memoria.simulacao.prazo, "144 meses");
  const form = { acao: "conferir", campos: { rg: "00011", nascimento: "12/02/1980", matricula: "00012", endereco: "Rua de Teste, 1", agencia: "0001", conta: "0002" },
    contratos: [{ numero: "000123", parcelaCentavos: 15151 }], documentosConferidos: escolha.checklist };
  assert.equal((await a.operar(form)).operacao.dossie.final, null);
  for (const tipo of escolha.checklist) await pedir(a, "[Documento sintético]", `doc-${tipo}`, { tipo: "documento", metadados: { chave: tipo, nomeArquivo: `${tipo}.png` } });
  const crm = await a.operar(form);
  assert.equal(crm.operacao.estado, "pronto_crm");
  assert.match(crm.operacao.dossie.final, /TEXTO CORRENTISTA[\s\S]*- USAR R\$ 0,00 DE MARGEM/);
});

test("Allana ignora outros consultores, citações cruzadas, REQ divergente e repetição entregue por quatro origens", async () => {
  let n = 0;
  const adapter = criarAllanaSintetica();
  const conta = (i) => criarOperacaoHomologacao({ cliente: cenario(i).telefone, instancia: cenario(i).instancia, novoId: () => ++n,
    agora: () => new Date().toISOString(), adaptador: { ...adapter, resultado: async () => null } });
  const [a, b] = [conta(71), conta(72)];
  for (const [i, op] of [a, b].entries()) {
    await op.receberMensagem({ conversa: `c${i}`, id: `a${i}`, texto: `Quero uma simulação\n${dados("Cliente Sintético")}` });
  }
  const resposta = await adapter.resultado(a.estado().pedido);
  assert.equal(await b.receberAllana(resposta), "ignorada");
  assert.equal(await a.receberAllana({ ...resposta, autor: "outro-consultor" }), "ignorada");
  assert.equal(await a.receberAllana({ ...resposta, autor: a.estado().pedido.instancia }), "ignorada");
  assert.equal(await a.receberAllana(resposta), "aguardando_aprovacao");
  for (let j = 0; j < 3; j++) assert.equal(await a.receberAllana({ ...resposta, id: `espelho-${j}` }), "duplicada");
  const falsa = { ...resposta, id: "req-divergente", legenda: resposta.legenda.replace(/REQ\d+/, "REQ999999") };
  assert.equal(await a.receberAllana(falsa), "req_divergente");
  assert.equal(a.estado().versao, 1);
  assert.equal(b.estado().estado, "aguardando_allana");
});

test("OCR em TSV preserva confiança e exige revisão; legenda estruturada vem primeiro", async () => {
  const linhas = ["REQ000321", "Banco: Santander", "Convenio: Prefeitura", "Margem: R$ 276,96", "Contrato 000123",
    "Parcela: R$ 151,51", "Saldo: R$ 1.013,23", "Simulação em 120x", "Liberação total: R$ 7.403,99", "Líquido cliente: R$ 4.590,47"];
  const tsv = "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n" + linhas
    .flatMap((linha, i) => linha.split(" ").map((p, j) => `5\t1\t1\t1\t${i + 1}\t${j + 1}\t0\t0\t10\t10\t${p === "7.403,99" ? 54 : 91}\t${p}`)).join("\n");
  const extraido = interpretarTsvOcr(tsv);
  assert.equal(extraido.resultado.req, "REQ000321");
  assert.equal(extraido.resultado.original.contratos[0].saldoCentavos, 101323);
  assert.equal(extraido.resultado.original.convenio, "Prefeitura");
  assert.equal(extraido.resultado.recalculadas[0].liquidoCentavos, 444239);
  assert.equal(extraido.menorConfiancaNumerica, 54);
  assert.equal(extraido.revisaoObrigatoria, true);
  assert.equal((await lerCardAllana({ legenda: linhas.join("\n") }, () => assert.fail("Legenda válida evita OCR"))).fonte, "legenda");
});

test("100 conversas em lotes de quatro instâncias com isolamento, deduplicação e reinício", { timeout: 360_000 }, async (t) => {
  const latencias = [];
  const memoria = [];
  const instancias = new Set();
  const reqs = new Set();
  let entregas = 0;
  let chamadasIa = 0;
  let reinicios = 0;
  const inicio = performance.now();
  for (let lote = 0; lote < 25; lote++) {
    await Promise.all(Array.from({ length: 4 }, async (_, j) => {
      const indice = 1_000 + lote * 4 + j, c = cenario(indice);
      let a = await criarAmbienteVez({ cenario: c });
      try {
        await pedir(a, "Quero uma simulação", "inicio");
        const r = await pedir(a, dados(c.nomeCliente), "autorizacao");
        assert.equal(r.operacao.estado, "aguardando_aprovacao");
        instancias.add(r.operacao.pedido.instancia);
        reqs.add(r.operacao.retorno.resultado.req);
        const dup = await pedir(a, dados(c.nomeCliente), "autorizacao");
        assert.equal(dup.respostas.length, 0);
        assert.equal(dup.operacao.versao, 1);
        if (lote === 0) {
          const snapshot = await a.snapshot();
          await a.encerrar();
          a = await criarAmbienteVez({ cenario: c, restauracao: snapshot });
          reinicios++;
        }
        const p = await a.operar({ acao: "aprovar", versao: 1 });
        assert.equal(p.respostas.length, 1);
        assert.equal(p.respostas[0].destino, c.telefone + "@c.us");
        assert.equal(p.operacao.proposta.alternativas[0].brutoCentavos, 740399 + indice);
        assert.ok((await a.obterEvidencias()).memoria.simulacao.valor);
        await assert.rejects(a.operar({ acao: "aprovar", versao: 1 }), /versão/);
        chamadasIa += r.chamadasIa.length + (p.chamadasIa?.length ?? 0);
        latencias.push(r.tempoProcessamentoMs);
        memoria.push(r.memoriaRssBytes);
        entregas++;
      } finally { await a.encerrar(); }
    }));
  }
  assert.equal(entregas, 100);
  assert.equal(chamadasIa, 0);
  assert.equal(reqs.size, 100);
  assert.equal(instancias.size, 4);
  assert.equal(reinicios, 4);
  t.diagnostic(JSON.stringify({ conversas: 100, instancias: instancias.size, reinicios, propostasEntregues: entregas,
    chamadasIa, latenciaMediaMs: Math.round(latencias.reduce((a, b) => a + b) / latencias.length),
    picoRssWorkerMiB: Math.round(Math.max(...memoria) / 1048576), duracaoMs: Math.round(performance.now() - inicio) }));
});
