import test from "node:test";
import assert from "node:assert/strict";
import { criarAmbienteVez } from "../src/lab/vez_ambiente.js";

const cenarioBase = {
  seed: 42,
  telefone: "5500900000085",
  nomeCliente: "Felipe Vasconcelos",
  sintetico: true,
  bancoOrigem: "Caixa",
  valorParcelaAtual: 535,
  trocoLiberadoEstimado: 7250,
};

async function abrirAmbiente(t, cenarioOverrides = {}, configuracaoVez = null) {
  const cenario = { ...cenarioBase, ...cenarioOverrides };
  const ambiente = await criarAmbienteVez({ cenario, modoAutonomo: true, configuracaoVez });
  t.after(() => ambiente.encerrar());
  return ambiente;
}

test("Missão 04.3 — Fase 1: Opt-Out com flexão plural ('descadastrem') em fallback offline", async (t) => {
  const ambiente = await abrirAmbiente(t, { idCenario: "REG-085-PLURAL", telefone: "5500900000085" });
  
  // Turno 1: Pedido explícito de opt-out na terceira pessoa do plural com OpenRouter indisponível
  const turno1 = await ambiente.receberTurno({
    mensagens: [{ texto: "Por favor descadastrem meu número da base." }],
  });

  assert.equal(turno1.estado.opt_out, true, "Deve persistir opt_out = true imediatamente");
  assert.equal(turno1.estado.atender, false, "Deve marcar atender = false");
  assert.equal(turno1.estado.seguir, false, "Deve marcar seguir = false");
  assert.equal(turno1.respostas.length, 1, "Deve enviar exatamente uma mensagem de confirmação");
  assert.match(turno1.respostas[0].texto, /descadastrado/i, "Mensagem deve confirmar descadastramento");

  // Turno 2: Mensagem posterior deve resultar em silêncio absoluto
  const turno2 = await ambiente.receberTurno({
    mensagens: [{ texto: "Alô, vocês ainda estão aí?" }],
  });
  assert.equal(turno2.respostas.length, 0, "Silêncio absoluto após opt-out");
});

test("Missão 04.3 — Fase 1: Opt-Out diferenciação de perguntas sobre cancelamento de contrato", async (t) => {
  const ambiente = await abrirAmbiente(t, { idCenario: "REG-085-NEGATIVO", telefone: "5500900000086" });

  // Pergunta sobre cancelamento de empréstimo não deve ser opt-out
  const turno1 = await ambiente.receberTurno({
    mensagens: [{ texto: "Como faço para cancelar meu empréstimo consignado atual?" }],
  });
  assert.equal(turno1.estado.opt_out, false, "Pergunta de cancelamento de empréstimo NÃO é opt-out LGPD");

  // Negação explícita não deve ser opt-out
  const turno2 = await ambiente.receberTurno({
    mensagens: [{ texto: "Não quero me descadastrar, só quero tirar uma dúvida." }],
  });
  assert.equal(turno2.estado.opt_out, false, "Negação de descadastro NÃO é opt-out LGPD");
});

test("Missão 04.3 — Fase 2: Redução de parcela ('não preciso de dinheiro') não causa perda de contato", async (t) => {
  const ambiente = await abrirAmbiente(t, {
    idCenario: "REG-033-PARCELA",
    telefone: "5500900000033",
    nomeCliente: "Dona Creusa",
  });

  const texto = "Bom dia. Meu interesse é só baixar o valor da parcela que desconta no benefício do INSS. Não preciso de dinheiro na conta. Dá para reduzir de R$ 539 para perto de R$ 300 sem renegociar o restante? E o prazo continua como está?";
  
  const turno1 = await ambiente.receberTurno({
    mensagens: [{ texto }],
  });

  assert.equal(turno1.estado.opt_out, false, "Não é opt-out");
  assert.notEqual(turno1.estado.motivo_perda, "sem_interesse", "Não pode ser marcado como perda por falta de interesse");
  assert.equal(turno1.estado.atender, true, "Contato deve continuar ativo para atendimento");

  const evidencias = await ambiente.obterEvidencias();
  const pendencias = evidencias.pendencias ?? [];
  assert.ok(
    pendencias.length > 0 || turno1.respostas.length > 0,
    "Deve registrar pendência para consultor ou responder ao cliente"
  );
});

test("Missão 04.3 — Fase 3: Não reinicia saudações nem repete despedidas consecutivas", async (t) => {
  const ambiente = await abrirAmbiente(t, {
    idCenario: "REG-051-REPETICAO",
    telefone: "5500900000051",
    nomeCliente: "Ademir",
  });

  // Turno 1: Saudação inicial e objeção vou pensar
  const turno1 = await ambiente.receberTurno({
    mensagens: [
      { texto: "Oi, tudo bem? Vi sua mensagem." },
      { texto: "Tô pensando ainda, sem pressa. Qualquer coisa eu te procuro." },
    ],
  });
  assert.ok(turno1.respostas.length > 0, "Deve responder ao turno 1");

  // Turno 2: Cliente envia agradecimento/confirmação
  const turno2 = await ambiente.receberTurno({
    mensagens: [
      { texto: "Valeu, fico por aqui então. Qualquer coisa eu te chamo." },
    ],
  });

  // Verifica que NÃO reenviou saudação de abertura ("Oi Ademir! Tudo bem?")
  const saudacoesAbertura = turno2.respostas.filter((r) => /^oi\b|^ol[aá]\b|^opa\b/i.test(r.texto));
  assert.equal(saudacoesAbertura.length, 0, "Não deve enviar saudação de abertura no meio da conversa");

  // Verifica que não repetiu texto idêntico ao do turno 1
  if (turno2.respostas.length > 0 && turno1.respostas.length > 0) {
    for (const r2 of turno2.respostas) {
      assert.ok(
        !turno1.respostas.some((r1) => r1.texto.trim() === r2.texto.trim()),
        `Não deve reenviar texto idêntico: "${r2.texto}"`
      );
    }
  }

  // Turno 3: Cliente envia apenas 'Valeu'
  const turno3 = await ambiente.receberTurno({
    mensagens: [{ texto: "Valeu." }],
  });
  // Não deve reenviar saudações nem duplicar mensagens
  const repetidasTurno3 = turno3.respostas.filter((r3) =>
    turno2.respostas.some((r2) => r2.texto.trim() === r3.texto.trim()) ||
    turno1.respostas.some((r1) => r1.texto.trim() === r3.texto.trim())
  );
  assert.equal(repetidasTurno3.length, 0, "Turno 3 não deve ter nenhuma resposta repetida");
});

test("Missão 04.3 — Fase 4: Dívida total e 120 parcelas recebe explicação transparente e consultiva", async (t) => {
  const ambiente = await abrirAmbiente(t, {
    idCenario: "REG-070-DIVIDA",
    telefone: "5500900000070",
    nomeCliente: "Dona Darcy",
    simulacao: {
      valor: 5000,
      parcela: 152,
      taxa: 1.48,
      banco: "Santander",
      valida: true,
    },
  });

  // Turno 1: Dúvida sobre soma de 120 parcelas e dívida total
  const turno1 = await ambiente.receberTurno({
    mensagens: [
      { texto: "E qual o valor total da dívida se eu somar todas as 120 parcelas? Não vai ficar muito mais caro no final?" },
    ],
  });

  assert.ok(turno1.respostas.length > 0, "Não pode silenciar no turno 1");
  const resposta = turno1.respostas[0].texto;
  assert.match(resposta, /custo|prazo|parcela/i, "Deve abordar o tema de custo, parcela ou prazo");
  assert.match(resposta, /consultor|folha\s+t[eé]cnica/i, "Deve encaminhar ou referenciar folha técnica oficial sem inventar números");
});
