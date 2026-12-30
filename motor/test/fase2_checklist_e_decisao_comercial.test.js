import test from "node:test";
import assert from "node:assert/strict";
import {
  STATUS_DOCUMENTO,
  criarChecklistDinamica,
  registrarRecebimentoDocumento,
  documentosPendentes,
  avaliarDocumentoRecebido,
  obterTutorialDocumento,
} from "../src/dossie/checklist_inteligente.js";
import { avaliarDecisaoComercial } from "../src/comercial/decisao_comercial.js";
import { queFalta } from "../src/requisitos.js";
import { SIMULACAO_DUAS_ALTERNATIVAS_CASO_001 } from "../src/lab/cenarios_comerciais.js";

test("checklist dinâmica nunca envia para IA externa e nunca repete documento validado", () => {
  const ck = criarChecklistDinamica({ convenio: "inss", operacao: "refinanciamento" });
  assert.equal(ck.enviarParaIaExterna, false);
  assert.equal(ck.canalSeguro, true);
  assert.ok(ck.itens.length === 4);

  const atualizado = registrarRecebimentoDocumento(ck, {
    chave: "extrato_margem",
    status: STATUS_DOCUMENTO.VALIDADO,
  });
  const pend = documentosPendentes(atualizado).map((i) => i.chave);
  assert.equal(pend.includes("extrato_margem"), false);
  assert.equal(pend.length, 3);

  const printErrado = avaliarDocumentoRecebido({
    chave: "extrato_margem",
    convenio: "inss",
    nomeCliente: "Dona Cláudia",
    contemPrintTelaInicial: true,
  });
  assert.equal(printErrado.status, STATUS_DOCUMENTO.INCORRETO_REENVIAR);
  assert.equal(printErrado.enviarParaIaExterna, false);
  assert.match(printErrado.mensagem, /tela inicial/i);

  const ilegivel = avaliarDocumentoRecebido({
    chave: "extrato_margem",
    convenio: "inss",
    legivel: false,
  });
  assert.equal(ilegivel.precisaConsultor, true);
  assert.equal(ilegivel.enviarParaIaExterna, false);

  assert.match(obterTutorialDocumento("extrato_margem", "inss"), /Meu INSS/i);
  assert.match(obterTutorialDocumento("contracheque", "servidor"), /SouGov/i);
});

test("motor de decisão comercial responde dúvida antes de avançar e exige nova confirmação quando valor muda", () => {
  const d1 = avaliarDecisaoComercial({
    conversa: { etapa: "conversando" },
    memoria: { simulacao: SIMULACAO_DUAS_ALTERNATIVAS_CASO_001 },
    analise: { intencoes: ["boleto_antecipado", "autoriza_lista_docs"], duvidaPrincipal: "boleto_antecipado" },
  });
  assert.equal(d1.proximaAcaoAdequada, "responder_duvida_antes_de_avancar");

  const d2 = avaliarDecisaoComercial({
    conversa: { etapa: "proposta_enviada" },
    memoria: {
      simulacao: {
        ...SIMULACAO_DUAS_ALTERNATIVAS_CASO_001,
        alternativaEscolhida: SIMULACAO_DUAS_ALTERNATIVAS_CASO_001.alternativas[0],
        valorAlteradoAposEscolha: true,
      },
    },
    analise: {
      intencoes: [],
      referenciaCitada: {
        tipo: "escolha_alternativa",
        alternativa: SIMULACAO_DUAS_ALTERNATIVAS_CASO_001.alternativas[1],
      },
    },
  });
  assert.equal(d2.exigeNovaConfirmacao, true);
  assert.equal(d2.proximaAcaoAdequada, "formalizar_e_pedir_nova_confirmacao");

  const dOpt = avaliarDecisaoComercial({
    conversa: { opt_out: true },
    analise: { intencoes: ["interesse_simulacao"] },
  });
  assert.equal(dOpt.proximaAcaoAdequada, "silenciar_opt_out");
});

test("Cérebro Comercial VEZ: temperatura FRIO/MORNO/QUENTE, protocolo de isolamento, canal e não repetir banco", () => {
  // FRIO: medo de golpe -> protocolo validar_normalizar_isolar e áudio sugerido
  const dFrio = avaliarDecisaoComercial({
    conversa: { etapa: "novo" },
    textoCliente: "Tenho medo de ser golpe, já me ligaram várias vezes oferecendo coisas.",
    analise: { intencoes: ["suspeita_golpe"] },
  });
  assert.equal(dFrio.temperatura, "FRIO");
  assert.equal(dFrio.protocoloObjecao, "validar_normalizar_isolar");
  assert.equal(dFrio.canalSugerido, "audio");

  // QUENTE: sinais de compra com simulação -> proposta_apresentada e coleta
  const dQuente = avaliarDecisaoComercial({
    conversa: { etapa: "proposta_enviada" },
    memoria: { simulacao: { banco: "Santander", valor: "R$ 4.850,00", de: "consultor" }, convenio: "servidor" },
    textoCliente: "Show, como envia os documentos e onde mando a conta?",
  });
  assert.equal(dQuente.temperatura, "QUENTE");
  assert.equal(dQuente.estadoOperacional, "proposta_apresentada");
  assert.ok(dQuente.sinaisCompra.includes("envio_documentos"));
  assert.ok(dQuente.sinaisCompra.includes("dados_conta"));
  assert.equal(dQuente.informacoesPendentes.includes("banco"), false);

  // queFalta não pode pedir banco se já existe em memoria.simulacao.banco
  const faltando = queFalta({ convenio: "servidor", simulacao: { banco: "Santander" } }, { para: "simular" });
  assert.equal(faltando.includes("banco"), false);
});
