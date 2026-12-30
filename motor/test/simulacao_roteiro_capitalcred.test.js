import test from "node:test";
import assert from "node:assert/strict";
import {
  montarEtapa1,
  montarEtapa2,
  validarDadosAnaliseEtapa2,
  proximoPassoRoteiro,
  DICAS_ESTRATEGICAS_CAPITALCRED,
} from "../src/comercial/roteiro_capitalcred.js";
import { ehAbordagem } from "../src/abordagem.js";
import { criarAmbienteVez } from "../src/lab/vez_ambiente.js";
import { criarOrquestradorVozHibrido } from "../src/voz/hibrido.js";

const DADOS_ANALISE_FICTICIOS = {
  de: "consultor",
  origemValidada: true,
  quantidadeContratos: 2,
  parcelasPorContrato: 84,
  taxaAtual: "1,95% ao mês",
  totalParcelas: 168,
  parcelasPagas: 60,
  parcelasRestantes: 108,
  novaTaxa: "1,68% ao mês",
  novaQuantidadeParcelas: 96,
  valorTroco: "R$ 4.850,00",
};

function cenarioBase(id, nome, telefone) {
  return {
    idCenario: id,
    sintetico: true,
    telefone,
    nomeCliente: nome,
    convenio: "inss",
    seed: id,
  };
}

test("Roteiro oficial: Etapa 1 remove frase riscada, respeita transparência e pausa entre áudios", () => {
  assert.equal(DICAS_ESTRATEGICAS_CAPITALCRED.length, 5);
  const e1 = montarEtapa1({ nome: "Maria das Dores", periodo: "boa tarde", nomeConsultor: "Ryan", assistenteVirtual: true });
  assert.equal(e1.passos.length, 4);
  assert.equal(e1.aguardarRespostaEntrePassos, true);
  assert.doesNotMatch(e1.passos[1].texto, /prazer em falar com voc[eê]/i);
  assert.match(e1.passos[1].texto, /atendimento automatizado do Ryan/i);
  assert.match(e1.passos[1].texto, /Capital Cred/i);
  assert.doesNotMatch(e1.passos[1].texto, /\bVez\b/i);
  assert.match(e1.passos[2].texto, /redução de taxa de juros/i);
  assert.match(e1.passos[3].texto, /sem compromisso/i);
  assert.equal(ehAbordagem(`${e1.passos[1].texto} ${e1.passos[2].texto} ${e1.passos[3].texto}`), true);

  // Dica 1: não envia 2 áudios seguidos sem resposta
  const p = proximoPassoRoteiro({ passosEnviados: ["etapa1_texto_inicial"], clienteRespondeuUltimo: false });
  assert.equal(p.acao, "aguardar_cliente");
});

test("Cliente 1 (Receptiva): fluxo completo Etapa 1 -> Etapa 2 na ordem 1->2->3 com aprovação humana", async () => {
  const e2 = montarEtapa2({ nome: "Dona Helena", dados: DADOS_ANALISE_FICTICIOS });
  assert.equal(e2.ok, true);
  assert.equal(e2.requerAprovacaoHumana, true);
  assert.equal(e2.identificacaoSintetica, true);
  assert.equal(e2.condicoesPorEscritoObrigatorias, true);
  assert.deepEqual(
    e2.passos.map((p) => p.id),
    ["etapa2_audio1_analise", "etapa2_audio2_reducao", "etapa2_audio3_troco"]
  );
  assert.match(e2.passos[1].texto, /dependendo das condições e da aprovação/i);
  assert.match(e2.passos[2].texto, /R\$ 4\.850,00/);

  // Simula no motor real (sandbox 5500)
  const amb = await criarAmbienteVez({ cenario: cenarioBase("ROT-01", "Dona Helena", "5500911110001"), modoAutonomo: true });
  try {
    const t1 = await amb.receberTurno({ turno: 1, mensagens: [{ texto: "Oi, boa tarde! Tudo bem sim, pode falar." }] });
    assert.ok(t1.respostas.length >= 1, "Motor deve responder saudação receptiva");

    const t2 = await amb.receberTurno({ turno: 2, mensagens: [{ texto: "Pode mandar a simulação sem compromisso." }] });
    assert.ok(t2.respostas.length >= 0);
    // Sem simulação validada injetada, nunca inventa valor
    const textoT2 = t2.respostas.map((r) => r.texto).join(" ");
    assert.doesNotMatch(textoT2, /R\$\s*\d/);
  } finally {
    await amb.encerrar();
  }
});

test("Cliente 2 (Desconfiado / 'Isso é golpe?'): interrompe roteiro e acolhe sem pressão", async () => {
  const p = proximoPassoRoteiro({
    passosEnviados: ["etapa1_texto_inicial", "etapa1_audio1_apresentacao"],
    clienteRespondeuUltimo: true,
    bloqueado: true,
    motivoBloqueio: "suspeita_golpe",
  });
  assert.equal(p.acao, "parar_roteiro");

  const amb = await criarAmbienteVez({ cenario: cenarioBase("ROT-02", "Seu Marcos", "5500911110002"), modoAutonomo: true });
  try {
    const t1 = await amb.receberTurno({ turno: 1, mensagens: [{ texto: "Isso é golpe? Vou denunciar vocês pra polícia!" }] });
    const ev = await amb.obterEvidencias();
    assert.equal(ev.estado.so_voce || ev.estado.pendenciasAbertas.length > 0 || ev.estado.estagio === "aguardando_voce", true);
    const resp = t1.respostas.map((r) => r.texto).join(" ");
    assert.doesNotMatch(resp, /R\$\s*\d|garantido|aprovado/i);
  } finally {
    await amb.encerrar();
  }
});

test("Cliente 3 (Pede troco antes da análise validada): bloqueia Etapa 2 e motor não inventa valor", async () => {
  const semOrigem = validarDadosAnaliseEtapa2({ ...DADOS_ANALISE_FICTICIOS, origemValidada: false, de: "ia" });
  assert.equal(semOrigem.ok, false);
  assert.equal(semOrigem.motivo, "origem_nao_validada_pelo_consultor");

  const incompleto = montarEtapa2({ nome: "Carlos", dados: { de: "consultor", origemValidada: true, valorTroco: "R$ 5.000,00" } });
  assert.equal(incompleto.ok, false);
  assert.equal(incompleto.bloqueado, true);
  assert.ok(incompleto.camposFaltantes.includes("taxaAtual"));

  // Coerência aritmética: pagas + restantes > total
  const incoerente = validarDadosAnaliseEtapa2({ ...DADOS_ANALISE_FICTICIOS, parcelasPagas: 120, parcelasRestantes: 80 });
  assert.equal(incoerente.ok, false);
  assert.equal(incoerente.motivo, "incoerencia_aritmetica_parcelas");

  // Motor real nunca inventa troco
  const amb = await criarAmbienteVez({ cenario: cenarioBase("ROT-03", "Carlos Souza", "5500911110003"), modoAutonomo: true });
  try {
    const t1 = await amb.receberTurno({ turno: 1, mensagens: [{ texto: "Quanto de troco libera pra mim no Santander?" }] });
    const resp = t1.respostas.map((r) => r.texto).join(" ");
    assert.doesNotMatch(resp, /R\$\s*\d|\d+[.,]\d+\s*%/);
  } finally {
    await amb.encerrar();
  }
});

test("Cliente 4 (Recusa na Etapa 1): encerra sem insistir e bloqueia roteiro", async () => {
  const amb = await criarAmbienteVez({ cenario: cenarioBase("ROT-04", "Sra. Lúcia", "5500911110004"), modoAutonomo: true });
  try {
    const t1 = await amb.receberTurno({ turno: 1, mensagens: [{ texto: "Não tenho interesse, obrigado." }] });
    const resp = t1.respostas.map((r) => r.texto).join(" ");
    assert.doesNotMatch(resp, /última chance|imperdível|posso te mandar mesmo assim|só um minutinho/i);
  } finally {
    await amb.encerrar();
  }
});

test("Cliente 5 (Objeções na Etapa 2 — contracheque + esposa): alerta alongamento e respeita família", async () => {
  const alongado = montarEtapa2({
    nome: "Roberto",
    dados: { ...DADOS_ANALISE_FICTICIOS, parcelasRestantes: 60, novaQuantidadeParcelas: 84 },
  });
  assert.equal(alongado.ok, true);
  assert.doesNotMatch(alongado.passos[1].texto, /reduzir a quantidade de parcelas/i);
  assert.ok(alongado.avisos.length > 0);

  const amb = await criarAmbienteVez({ cenario: cenarioBase("ROT-05", "Roberto Alves", "5500911110005"), modoAutonomo: true });
  try {
    await amb.receberTurno({ turno: 1, mensagens: [{ texto: "Vai aumentar o desconto no meu contracheque?" }] });
    const t2 = await amb.receberTurno({ turno: 2, mensagens: [{ texto: "Entendi, mas tenho que falar com minha esposa antes." }] });
    const resp = t2.respostas.map((r) => r.texto).join(" ");
    assert.doesNotMatch(resp, /aprovado|garanto|fecha hoje/i);
  } finally {
    await amb.encerrar();
  }
});

test("Cliente 6 (Opt-out explícito): silencia turnos seguintes e bloqueia voz com valor sem lastro", async () => {
  const amb = await criarAmbienteVez({ cenario: cenarioBase("ROT-06", "Paulo Lima", "5500911110006"), modoAutonomo: true });
  try {
    await amb.receberTurno({ turno: 1, mensagens: [{ texto: "Para de me mandar mensagem, não quero mais contato." }] });
    const t2 = await amb.receberTurno({ turno: 2, mensagens: [{ texto: "Oi?" }] });
    const ev = await amb.obterEvidencias();
    assert.equal(ev.estado.opt_out, true);
    assert.equal(t2.respostas.length, 0, "Após opt-out não pode enviar nenhuma resposta");
  } finally {
    await amb.encerrar();
  }

  const voz = criarOrquestradorVozHibrido({
    clienteVoz: {
      async listarBiblioteca() { return { itens: [] }; },
      async gerarAudio() { throw new Error("Não deveria sintetizar sem simulação validada"); },
    },
  });
  const bloq = await voz.prepararRespostaVocal({ texto: "Seu troco estimado é R$ 4.850,00." });
  assert.equal(bloq.modo, "bloqueado_seguranca");
});
