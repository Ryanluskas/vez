import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizarTelefoneCompleto,
  telefonesEquivalentesEstrito,
  normalizarCpfPreservandoZeros,
  parsearTextoTabular,
  sugerirMapeamento,
  analisarLinhasImportadas,
} from "../../painel/lib/listas/importador.mjs";
import {
  filtrarListas,
  calcularMetricasListas,
} from "../../painel/lib/listas/metricas.mjs";
import {
  ESTADOS_OPERACIONAIS,
  LISTA_ESTADOS_OPERACIONAIS,
  mapearParaEtapaLegada,
  podeTransicionarEstado,
  derivarEstadoOperacional,
} from "../src/comercial/estados_operacionais.js";
import {
  STATUS_ABORDAGEM_MASTER,
  normalizarExportacaoBotMaster,
  criarRegistroBotMaster,
} from "../src/integracoes/bot_master_sync.js";
import { reconhecerClienteEntrada } from "../src/comercial/reconhecimento_cliente.js";
import {
  ehQuebraGeloIdentidade,
  interpretarRespostaPosAbordagem,
  montarAbordagem,
} from "../src/abordagem.js";
import { identificarObjecao } from "../src/comercial/objecoes.js";
import { respostaObjecao } from "../src/respostas.js";
import { calcularReducaoCapitalCred } from "../src/comercial/calculadora.js";

// 4 numeros ficticios da operacao (nunca reais)
const NUMEROS_OPERACAO = new Set([
  "5562900001001",
  "5562900001002",
  "5562900001003",
  "5562900001004",
]);

// 8 listas / cidades simultaneas
const LISTAS_8 = [
  { id: "l1", nome: "Lista 01 — Araguaína", cidade: "Araguaína", estado: "TO", convenio: "Servidor Estadual", linhas: 120, ativa: true, situacao: "ativa", id_conexao: "cx1", criado_em: "2026-12-01T10:00:00Z" },
  { id: "l2", nome: "Lista 02 — Itumbiara", cidade: "Itumbiara", estado: "GO", convenio: "Servidor Municipal", linhas: 80, ativa: true, situacao: "em_campanha", id_conexao: "cx1", criado_em: "2026-12-03T10:00:00Z" },
  { id: "l3", nome: "Lista 03 — Três Lagoas", cidade: "Três Lagoas", estado: "MS", convenio: "INSS", linhas: 60, ativa: true, situacao: "ativa", id_conexao: "cx2", criado_em: "2026-12-05T10:00:00Z" },
  { id: "l4", nome: "Lista 04 — Rio Claro", cidade: "Rio Claro", estado: "SP", convenio: "Servidor Estadual", linhas: 95, ativa: true, situacao: "ativa", id_conexao: "cx2", criado_em: "2026-12-07T10:00:00Z" },
  { id: "l5", nome: "Lista 05 — Barretos", cidade: "Barretos", estado: "SP", convenio: "INSS", linhas: 50, ativa: true, situacao: "pausada", id_conexao: "cx3", criado_em: "2026-12-09T10:00:00Z" },
  { id: "l6", nome: "Lista 06 — Goiânia", cidade: "Goiânia", estado: "GO", convenio: "Servidor Estadual", linhas: 140, ativa: true, situacao: "em_campanha", id_conexao: "cx3", criado_em: "2026-12-11T10:00:00Z" },
  { id: "l7", nome: "Lista 07 — Palmas", cidade: "Palmas", estado: "TO", convenio: "Servidor Estadual", linhas: 70, ativa: true, situacao: "ativa", id_conexao: "cx4", criado_em: "2026-12-13T10:00:00Z" },
  { id: "l8", nome: "Lista 08 — Uberlândia", cidade: "Uberlândia", estado: "MG", convenio: "Servidor Municipal", linhas: 110, ativa: true, situacao: "em_campanha", id_conexao: "cx4", criado_em: "2026-12-15T10:00:00Z" },
];

test("01. Importação CSV/TXT preserva zeros à esquerda e mapeia colunas flexíveis", () => {
  const csv = [
    "Nome Completo;CPF_Cliente;DDD;Celular;Matricula;Cidade;Convenio",
    "Maria Exemplo;052998224725;63;900001111;00048192;Araguaína;Servidor Estadual",
    "João Teste;52998224725;64;900002222;00000991;Itumbiara;Servidor Municipal",
  ].join("\n");

  const lido = parsearTextoTabular(csv);
  assert.equal(lido.delimitador, ";");
  const mapa = sugerirMapeamento(lido.cabecalhos);
  assert.equal(mapa.nome_completo, "Nome Completo");
  assert.equal(mapa.cpf, "CPF_Cliente");
  assert.equal(mapa.telefone, "Celular");
  assert.equal(mapa.ddd, "DDD");
  assert.equal(mapa.matricula, "Matricula");

  const analise = analisarLinhasImportadas(lido.linhas, mapa);
  assert.equal(analise.prontas.length, 2);
  assert.equal(analise.prontas[0].matricula, "00048192");
  assert.equal(analise.prontas[1].matricula, "00000991");
  assert.equal(normalizarCpfPreservandoZeros("11144477735").valido, true);
  // 10 dígitos sem zero inicial é preenchido com zero à esquerda
  assert.equal(normalizarCpfPreservandoZeros("1234567890").cpf, "01234567890");
});

test("02. Telefone rejeita DDD 00/99 e nunca casa 8 dígitos entre DDDs diferentes", () => {
  assert.equal(normalizarTelefoneCompleto("00988887777").valido, false);
  assert.equal(normalizarTelefoneCompleto("99988887777").valido, false);
  assert.equal(normalizarTelefoneCompleto("988887777", "00").valido, false);
  assert.equal(normalizarTelefoneCompleto("988887777", "99").valido, false);
  assert.equal(normalizarTelefoneCompleto("5562000000000").valido, false);

  // Mesmo número local em DDDs diferentes NÃO pode casar!
  assert.equal(telefonesEquivalentesEstrito("5511988887777", "5562988887777"), false);
  // Mesmo DDD com/sem 9º dígito deve casar!
  assert.equal(telefonesEquivalentesEstrito("5562988887777", "556288887777"), true);
});

test("03. Cliente da Lista 01 (Araguaína) responde durante campanha da Lista 08 (Uberlândia)", () => {
  const listasClientes = [
    { id_lista: "l1", nome: "Maria Araguaína", cpf: "52998224725", telefone: "5563900001111" },
    { id_lista: "l8", nome: "Carlos Uberlândia", cpf: "11144477735", telefone: "5534900008888" },
  ];
  const abordagens = [
    {
      id_lista: "l1",
      telefone: "5563900001111",
      mensagem_enviada: "Oi, bom dia! Tudo bem? Estou falando com a Maria mesmo?",
      status: STATUS_ABORDAGEM_MASTER.ABORDAGEM_ENVIADA,
      enviada_em: "2026-12-01T12:00:00Z",
    },
  ];
  const rec = reconhecerClienteEntrada({
    mensagem: { telefone: "5563900001111", texto: "Sim", fromMe: false, ehGrupo: false },
    listasClientes,
    abordagensMaster: abordagens,
    numerosProprios: NUMEROS_OPERACAO,
  });

  assert.equal(rec.autorizadoParaVez, true);
  assert.equal(rec.origemPrincipal.id_lista, "l1");
  assert.equal(rec.ultimaMensagemEhQuebraGeloIdentidade, true);
  assert.equal(rec.ultimaMensagemEhAbordagemCompleta, false);
});

test("04. Duplicidade na importação e cliente em múltiplas listas preserva origens sem duplicar", () => {
  const linhas = [
    { Nome: "Maria A", CPF: "52998224725", DDD: "63", Celular: "900001111" },
    { Nome: "Maria A dup", CPF: "52998224725", DDD: "63", Celular: "00001111" },
  ];
  const analise = analisarLinhasImportadas(linhas, {
    nome_completo: "Nome",
    cpf: "CPF",
    ddd: "DDD",
    telefone: "Celular",
  });
  assert.equal(analise.prontas.length, 1);
  assert.equal(analise.duplicadas.length, 1);

  const rec = reconhecerClienteEntrada({
    mensagem: { telefone: "5563900001111", texto: "Oi" },
    listasClientes: [
      { id_lista: "l1", telefone: "5563900001111", cpf: "52998224725" },
      { id_lista: "l7", telefone: "5563900001111", cpf: "52998224725" },
    ],
    numerosProprios: NUMEROS_OPERACAO,
  });
  assert.equal(rec.origensLista.length, 2);
  assert.equal(rec.atendimentoDuplicadoEvitado, true);
  assert.equal(rec.conflitoCadastralCpf, false);
});

test("05. Conflito de CPF diferente no mesmo telefone escala para ATENDIMENTO_HUMANO", () => {
  const rec = reconhecerClienteEntrada({
    mensagem: { telefone: "5562900005555", texto: "Sim" },
    listasClientes: [
      { id_lista: "l2", telefone: "5562900005555", cpf: "52998224725" },
      { id_lista: "l6", telefone: "5562900005555", cpf: "11144477735" },
    ],
    numerosProprios: NUMEROS_OPERACAO,
  });
  assert.equal(rec.autorizadoParaVez, false);
  assert.equal(rec.conflitoCadastralCpf, true);
  assert.equal(rec.acao, "escalar_humano");
  assert.equal(rec.estadoSugerido, ESTADOS_OPERACIONAIS.ATENDIMENTO_HUMANO);
});

test("06 e 07. Bot Master diferencia status e trava handoff ao Vez assumir", () => {
  const exp = normalizarExportacaoBotMaster([
    { telefone: "5563900001111", status: "importado" },
    { telefone: "5564900002222", status: "abordagem_enviada", enviada_em: "2026-12-20T12:00:00Z", id_lista: "l2" },
    { telefone: "5519900004444", status: "abordagem_confirmada", confirmada: true, id_lista: "l4" },
  ]);
  assert.equal(exp.registros.length, 3);
  assert.equal(exp.registros[0].status, STATUS_ABORDAGEM_MASTER.IMPORTADO);
  assert.equal(exp.registros[1].status, STATUS_ABORDAGEM_MASTER.ABORDAGEM_ENVIADA);
  assert.equal(exp.registros[2].status, STATUS_ABORDAGEM_MASTER.ABORDAGEM_CONFIRMADA);

  const sync = criarRegistroBotMaster(exp.registros);
  assert.equal(sync.devePausarBotMaster("5564900002222").pausar, false);

  const lock = sync.registrarAssuncaoVez({
    telefone: "5564900002222",
    idLista: "l2",
    idConversa: "conv-1",
  });
  assert.equal(lock.ok, true);
  assert.equal(sync.devePausarBotMaster("5564900002222").pausar, true);
  assert.equal(sync.buscarPorTelefone("5564900002222")[0].status, STATUS_ABORDAGEM_MASTER.PAUSADO_PELO_VEZ);
});

test("08 e 09. Identidade confirmada NUNCA equivale a autorização de simulação", () => {
  const quebraGelo = "Oi, bom dia! Tudo bem? Estou falando com a Maria mesmo?";
  assert.equal(ehQuebraGeloIdentidade(quebraGelo), true);

  for (const resp of ["Sim", "Sou eu", "Isso", "Pode falar"]) {
    const interp = interpretarRespostaPosAbordagem(resp, quebraGelo);
    assert.equal(interp.identidadeConfirmada, true, `falhou para "${resp}"`);
    assert.equal(interp.autorizouSimulacao, false, `não podia autorizar para "${resp}"`);
    assert.equal(interp.estadoSugerido, "IDENTIDADE_CONFIRMADA");
  }

  assert.equal(interpretarRespostaPosAbordagem("Quem é?", quebraGelo).intencao, "quem_e");
  assert.equal(interpretarRespostaPosAbordagem("Do que se trata?", quebraGelo).intencao, "motivo_contato");
  assert.equal(interpretarRespostaPosAbordagem("Como conseguiu meu número?", quebraGelo).intencao, "origem_contato");
  assert.equal(interpretarRespostaPosAbordagem("Bom dia", quebraGelo).intencao, "saudacao_curta");

  // Após abordagem completa propondo simulação, "Sim" aí sim autoriza simulação
  const abordagemCompleta = montarAbordagem({ nome: "Maria", banco: "Santander" });
  assert.equal(ehQuebraGeloIdentidade(abordagemCompleta), false);
  const auth = interpretarRespostaPosAbordagem("Sim", abordagemCompleta);
  assert.equal(auth.autorizouSimulacao, true);
  assert.equal(auth.estadoSugerido, "SIMULACAO_AUTORIZADA");
});

test("10. Número incorreto encerra educadamente sem vazar dados do cliente", () => {
  const quebraGelo = "Oi, boa tarde! Estou falando com a Maria?";
  assert.equal(interpretarRespostaPosAbordagem("Número errado", quebraGelo).intencao, "numero_incorreto");
  const obj = identificarObjecao("Não sou essa pessoa, número errado");
  assert.equal(obj?.tipo, "numero_incorreto");
  const msg = respostaObjecao("numero_incorreto", "Maria");
  assert.doesNotMatch(msg, /Maria|CPF|Santander|R\$|\d/i);
});

test("11. Contatos fora de lista, próprios, grupo ou humanos ficam bloqueados", () => {
  const base = { listasClientes: [{ id_lista: "l1", telefone: "5563900001111" }], numerosProprios: NUMEROS_OPERACAO };
  assert.equal(reconhecerClienteEntrada({ ...base, mensagem: { telefone: "5562912345678" } }).autorizadoParaVez, false);
  assert.equal(reconhecerClienteEntrada({ ...base, mensagem: { telefone: "5563900001111", fromMe: true } }).motivo, "mensagem_propria");
  assert.equal(reconhecerClienteEntrada({ ...base, mensagem: { idChat: "120363000000000000@g.us" } }).motivo, "mensagem_de_grupo");
  assert.equal(reconhecerClienteEntrada({ ...base, mensagem: { telefone: "5562900001002" } }).motivo, "numero_proprio_da_operacao");
  assert.equal(
    reconhecerClienteEntrada({
      ...base,
      mensagem: { telefone: "5563900001111" },
      conversasAnteriores: [{ telefone: "5563900001111", so_voce: true }],
    }).acao,
    "aguardar_humano"
  );
});

test("12. Opt-out / NAO_CONTATAR é global e irreversível por automação", () => {
  const rec = reconhecerClienteEntrada({
    mensagem: { telefone: "5563900001111", texto: "Oi" },
    listasClientes: [
      { id_lista: "l1", telefone: "5563900001111" },
      { id_lista: "l7", telefone: "5563900001111" },
    ],
    optOutsGlobais: new Set(["5563900001111"]),
    numerosProprios: NUMEROS_OPERACAO,
  });
  assert.equal(rec.autorizadoParaVez, false);
  assert.equal(rec.acao, "silenciar_opt_out");
  assert.equal(rec.estadoSugerido, ESTADOS_OPERACIONAIS.NAO_CONTATAR);
  assert.equal(podeTransicionarEstado(ESTADOS_OPERACIONAIS.NAO_CONTATAR, ESTADOS_OPERACIONAIS.SIMULACAO_AUTORIZADA), false);
});

test("13. Todos os 27 estados operacionais estão presentes e mapeiam com segurança", () => {
  assert.equal(LISTA_ESTADOS_OPERACIONAIS.length, 27);
  for (const est of LISTA_ESTADOS_OPERACIONAIS) {
    assert.ok(mapearParaEtapaLegada(est));
  }
  assert.equal(
    derivarEstadoOperacional({ identidadeConfirmada: true, autorizacaoSimulacao: false }),
    ESTADOS_OPERACIONAIS.IDENTIDADE_CONFIRMADA
  );
  assert.equal(
    derivarEstadoOperacional({ optOut: true, autorizacaoSimulacao: true }),
    ESTADOS_OPERACIONAIS.NAO_CONTATAR
  );
});

test("14. 15 métricas reais, 7 filtros e regra 60/40 determinística", () => {
  const filtradasGo = filtrarListas(LISTAS_8, { cidade: "Goiânia" });
  assert.equal(filtradasGo.length, 1);
  assert.equal(filtradasGo[0].id, "l6");

  const filtradasInss = filtrarListas(LISTAS_8, { convenio: "INSS" });
  assert.equal(filtradasInss.length, 2);

  const metricas = calcularMetricasListas({
    listas: filtradasInss, // l3 (60) + l5 (50) = 110
    abordagens: [
      { id_lista: "l3", status: "abordagem_enviada" },
      { id_lista: "l3", status: "abordagem_confirmada", confirmada: true },
      { id_lista: "l3", status: "pausado_pelo_vez", respondeu: true },
    ],
    conversas: [
      { id_lista_origem: "l3", estado_operacional: "PRONTO_PARA_CRM" },
      { id_lista_origem: "l5", estado_operacional: "NAO_CONTATAR", opt_out: true },
    ],
  });
  assert.equal(metricas.total_importados, 110);
  assert.equal(metricas.abordagens_enviadas, 3);
  assert.equal(metricas.abordagens_confirmadas, 1);
  assert.equal(metricas.responderam, 2);
  assert.equal(metricas.prontos_para_crm, 1);
  assert.equal(metricas.sem_interesse_ou_bloqueados, 1);

  // Regra 60/40 estrita sem margem positiva automática
  const calc = calcularReducaoCapitalCred(10000);
  assert.equal(calc.valorCliente, 6000);
  assert.equal(calc.valorEmpresa, 4000);
});
