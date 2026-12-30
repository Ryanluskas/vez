import test from "node:test";
import assert from "node:assert/strict";
import { primeiroNome } from "../src/abordagem.js";
import {
  EXPRESSOES_REFERENCIA_RYAN,
  detectarTomCliente,
  similaridadeTextual,
  escolherVariacaoNaoRepetida,
  apresentacaoAssistente,
} from "../src/comercial/personalidade.js";
import {
  corrigirErrosDigitacao,
  agruparMensagensConsecutivas,
  identificarMultiplasIntencoes,
  resolverRespostaCitada,
  analisarEstadoConversacional,
} from "../src/conversacional/inteligencia.js";
import { respostaObjecao, conferidoConceitual, formalizacaoCompleta } from "../src/respostas.js";
import { SIMULACAO_DUAS_ALTERNATIVAS_CASO_001 } from "../src/lab/cenarios_comerciais.js";

test("primeiroNome preserva honoríficos brasileiros", () => {
  assert.equal(primeiroNome("Dona Terezinha"), "Dona Terezinha");
  assert.equal(primeiroNome("Seu Sebastião Silva"), "Seu Sebastião");
  assert.equal(primeiroNome("Dr. Henrique Costa"), "Dr. Henrique");
  assert.equal(primeiroNome("Dra. Beatriz"), "Dra. Beatriz");
  assert.equal(primeiroNome("Cláudia Mendes"), "Cláudia");
  assert.equal(primeiroNome("Maria da Silva"), "Maria");
});

test("personalidade do Ryan oferece expressões, detecção de tom e anti-repetição", () => {
  assert.ok(EXPRESSOES_REFERENCIA_RYAN.length >= 7);
  assert.equal(detectarTomCliente("FALA LOGO QUANTO LIBERA"), "impaciente");
  assert.equal(detectarTomCliente("Isso é golpe? Não confio"), "desconfiado");
  assert.equal(detectarTomCliente("Qual o CET anual e honorários?"), "tecnico");
  assert.equal(detectarTomCliente("Bom dia meu filho, muito obrigada"), "carinhoso");
  assert.equal(detectarTomCliente("oi vc faz reducao hj?"), "informal");

  const cand = ["Resposta A única aqui", "Resposta B diferente agora", "Resposta C bem distinta"];
  const primeira = escolherVariacaoNaoRepetida(cand, [], 0);
  const segunda = escolherVariacaoNaoRepetida(cand, [primeira], 0);
  assert.notEqual(primeira, segunda);
  assert.ok(similaridadeTextual(primeira, segunda) < 0.72);

  const id = apresentacaoAssistente("Dona Cláudia", "neutro", [], 0);
  assert.match(id, /atendimento.*Ryan/i);
  assert.match(id, /Capital\s*Cred/i);
  assert.match(id, /falar direto|chame o Ryan|chamo/i);
  assert.doesNotMatch(id, /\bVez\b|automatizad/i);
});

test("inteligência conversacional corrige typos, agrupa rajadas e detecta múltiplas intenções", () => {
  assert.match(corrigirErrosDigitacao("oi vc faz reducao d parssela hj?"), /você.*parcela.*hoje/i);

  const rajada = agruparMensagensConsecutivas([
    { texto: "e não quero boleto", deslocamentoMs: 0 },
    { texto: "Olha só", deslocamentoMs: -3000 },
    { texto: "quero parcela leve", deslocamentoMs: -1500 },
  ]);
  assert.equal(rajada.quantidade, 3);
  assert.equal(rajada.ehRajada, true);
  assert.equal(rajada.textoAgrupado, "Olha só quero parcela leve e não quero boleto");

  const intencoes = identificarMultiplasIntencoes("Vocês são da onde, tem boleto antes e qual o CET anual e a PS?");
  assert.ok(intencoes.includes("boleto_antecipado"));
  assert.ok(intencoes.includes("custo_cet_ps"));

  const ref = resolverRespostaCitada("gostei daquela de uns 4 mil", null, {
    simulacao: SIMULACAO_DUAS_ALTERNATIVAS_CASO_001,
  });
  assert.equal(ref?.tipo, "escolha_alternativa");
  assert.equal(ref?.alternativa?.prazo, "84 meses");

  const analise = analisarEstadoConversacional({
    texto: "Só pra confirmar de novo: tem algum boleto antes do dinheiro cair?",
    historico: [{ direcao: "recebida", texto: "Tem algum boleto antes do dinheiro cair?" }],
    atrasoMs: 25 * 3_600_000,
  });
  assert.equal(analise.duvidaRepetida, true);
  assert.equal(analise.retomadaAposPausa, true);
  assert.equal(analise.sinalInseguranca, true);
});

test("respostas conceituais do Ryan não inventam dígitos nem promessas e formalização usa só dados validados", () => {
  const tipos = [
    "confirmacao_identidade", "motivo_contato", "duvida_como_funciona",
    "duvida_parcela_diminuir", "duvida_desconto_adicional", "duvida_boleto_antecipado",
    "duvida_origem_contato", "duvida_cnpj", "duvida_assinatura", "duvida_prazo_liberacao",
    "identidade_assistente", "duvida_onde_encontrar_doc", "retomada_pos_pausa",
    "acompanhamento_operacao", "pos_venda_conclusao", "custo_total", "questiona_ps",
    "induz_aprovacao_garantida", "valor_declarado_cliente",
  ];
  for (const tipo of tipos) {
    const txt = respostaObjecao(tipo, "Dona Terezinha", { semente: 0 });
    assert.ok(conferidoConceitual(txt), `conferidoConceitual bloqueou ${tipo}: ${txt}`);
    assert.equal(/\d/.test(txt), false, `${tipo} não deve conter dígitos: ${txt}`);
  }

  const form = formalizacaoCompleta(SIMULACAO_DUAS_ALTERNATIVAS_CASO_001.alternativas[0], "Dona Cláudia");
  assert.match(form, /84 meses/);
  assert.match(form, /R\$ 298,50/);
  assert.match(form, /R\$ 4\.200,00/);
  assert.match(form, /CET: 23,1% a\.a\./);
  assert.match(form, /IOF \/ encargos: R\$ 118,40/);
  assert.match(form, /Remuneração da consultoria \(PS\): R\$ 950,00/);
});
