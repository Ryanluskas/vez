import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { criarPortaoBotMaster } from "../src/integracoes/portao_bot_master.js";
import { executarTurnoComercialUnificado } from "../src/sales_intelligence/motor_unificado.js";
import { avaliarConversaAcademyV2 } from "../src/sales_intelligence/avaliador_academy_v2.js";
import { prepararEstadoProntoParaCoreSys } from "../src/sales_intelligence/motor_fechamento.js";
import { montarTextoCorrentistaSantander } from "../src/dossie/montador_texto.js";
import { criarRecepcaoAllana } from "../src/allana/recepcao.js";

test("E2E 04.5 — Bot Master sem API: listas importadas + histórico WhatsApp (nunca reinicia, ignora fromMe genérico/pré-campanha/fora da lista)", () => {
  const portao = criarPortaoBotMaster({ exigirListaOuAbordagem: true });
  const lista = [{
    telefone: "5562900001111",
    id_lista: "campanha_jan",
    id_conexao: "conn_1",
    campanha_iniciada_em: "2027-01-02T00:00:00Z",
  }];

  // Contato fora da lista -> ignorado
  const fora = portao.avaliarPorListaEHistoricoWhatsapp({
    telefone: "5562900009999",
    listasClientes: lista,
    historicoWhatsapp: [{ fromMe: false, em: "2027-01-02T12:00:00Z" }],
  });
  assert.equal(fora.autorizado, false);
  assert.equal(fora.motivo, "contato_pessoal_ou_fora_das_listas");

  // Mensagem fromMe do Bot Master -> ignorada
  const propria = portao.avaliarPorListaEHistoricoWhatsapp({
    telefone: "5562900001111",
    listasClientes: lista,
    fromMe: true,
  });
  assert.equal(propria.autorizado, false);
  assert.equal(propria.motivo, "mensagem_propria_bot_master_ignorada");

  // Mensagem fromMe genérica (não é abordagem válida) -> REJEITADA!
  const generica = portao.avaliarPorListaEHistoricoWhatsapp({
    telefone: "5562900001111",
    listasClientes: lista,
    historicoWhatsapp: [
      { fromMe: true, texto: "Oi, beleza? Chegou aí?", em: "2027-01-02T12:00:00Z" },
      { fromMe: false, texto: "Sim!", em: "2027-01-02T12:05:00Z" },
    ],
  });
  assert.equal(generica.autorizado, false);
  assert.equal(generica.motivo, "nenhuma_abordagem_valida_da_campanha_atual");

  // Abordagem válida ANTERIOR à campanha atual -> REJEITADA!
  const preCampanha = portao.avaliarPorListaEHistoricoWhatsapp({
    telefone: "5562900001111",
    listasClientes: lista,
    historicoWhatsapp: [
      { fromMe: true, texto: "Maria, bom dia! Tudo bem? É você mesma?", em: "2026-12-20T12:00:00Z" },
      { fromMe: false, texto: "Sou eu mesma.", em: "2026-12-20T12:05:00Z" },
    ],
  });
  assert.equal(preCampanha.autorizado, false);
  assert.equal(preCampanha.motivo, "nenhuma_abordagem_valida_da_campanha_atual");

  // Na lista, abordagem válida da campanha atual, mas sem resposta posterior -> não assume
  const semResp = portao.avaliarPorListaEHistoricoWhatsapp({
    telefone: "5562900001111",
    listasClientes: lista,
    historicoWhatsapp: [
      { fromMe: true, texto: "Maria, bom dia! Tudo bem? É você mesma?", em: "2027-01-02T12:00:00Z" },
    ],
  });
  assert.equal(semResp.autorizado, false);
  assert.equal(semResp.motivo, "sem_resposta_posterior_a_abordagem");

  // Na lista com abordagem válida da campanha atual + resposta posterior -> assume!
  const ok = portao.avaliarPorListaEHistoricoWhatsapp({
    telefone: "5562900001111",
    listasClientes: lista,
    historicoWhatsapp: [
      { fromMe: true, texto: "Maria, bom dia! Tudo bem? É você mesma?", em: "2027-01-02T12:00:00Z" },
      { fromMe: false, texto: "Sim, sou eu mesma!", em: "2027-01-02T12:05:00Z" },
    ],
  });
  assert.equal(ok.autorizado, true);
  assert.equal(ok.idConexaoResponsavel, "conn_1");
  assert.equal(ok.reiniciarConversa, false);

  // Reimportação de nova lista NUNCA reinicia conversa em andamento
  const existente = portao.avaliarPorListaEHistoricoWhatsapp({
    telefone: "5562900001111",
    listasClientes: [{ telefone: "5562900001111", id_lista: "nova_lista_fev", id_conexao: "conn_2" }],
    conversa: { id: "conv_1", etapa: "proposta_enviada", id_conexao: "conn_1" },
  });
  assert.equal(existente.autorizado, true);
  assert.equal(existente.reiniciarConversa, false);
  assert.equal(existente.idConexaoResponsavel, "conn_1");
});

test("E2E 04.5 — Maria corrigida: 120x e 144x detalhados, custo total ≠ CET, anti-falso-recebimento, sem repetir contracheque, rejeição bloqueia PRONTO_PARA_CORESYS", async () => {
  let estado = { idConversa: "maria_e2e_045" };
  const memoria = {
    nome: "Maria Fictícia",
    cpfMascarado: "000.000.000-10",
    banco: "Santander",
    convenio: "Servidor Municipal",
    exigirArquivoReal: true,
    exigirSolicitacaoParaProposta: true,
    documentosRecebidos: [],
    aceitouCondicoes: false,
    simulacao: null,
  };
  const historicoBot = [];
  let ultima = "";
  const turnos = [];

  const passo = async (msg, opts = {}) => {
    const r = await executarTurnoComercialUnificado({
      idConversa: "maria_e2e_045",
      mensagem: msg,
      conversa: { id: "maria_e2e_045", nome: "Maria Fictícia" },
      memoria,
      estadoCerebroAnterior: estado,
      historicoBot,
      ultimaRespostaConsultor: ultima,
      statusEnvioAllana: opts.statusEnvioAllana || "preparada_aguardando_envio",
    });
    estado = r.estadoCerebro;
    historicoBot.push(r.texto);
    ultima = r.texto;
    turnos.push({ cliente: msg, consultor: r.texto, estrategia: r.estrategia, solicitacaoRegistrada: Boolean(estado.autorizacaoSimulacao?.solicitacaoAllanaPreparada) });
    return r;
  };

  // 1. Abertura
  const t1 = await passo("Sou eu mesma.");
  assert.equal(t1.estrategia, "responder_abertura_contextual");

  // 2. Cliente pergunta explicitamente "Quanto libera?" -> autoriza simulação e prepara solicitação única Allana
  // (e "Pode olhar." só autoriza após oferta de simulação — nunca após "Posso te explicar?"!)
  const t2 = await passo("Quanto libera? Pode olhar.", { statusEnvioAllana: "preparada_aguardando_envio" });
  assert.equal(t2.estrategia, "processar_autorizacao_simulacao");
  assert.ok(estado.autorizacaoSimulacao.solicitacaoAllanaPreparada);

  // 3. Retorno simulado da Allana com 120x e 144x -> DEVE detalhar AMBAS e custo total ≠ CET!
  memoria.simulacao = {
    status: "validada",
    requestId: "REQ99001",
    banco: "Santander",
    parcelaAnterior: "R$ 320,00",
    parcelasRestantes: 62,
    alternativas: [
      { prazo: "120x", reducaoTotal: 4000, parcela: "R$ 320,00", taxaConfirmada: "1,40% ao mês" },
      { prazo: "144x", reducaoTotal: 4900, parcela: "R$ 320,00", taxaConfirmada: "1,40% ao mês", cet: "1,52% a.m." },
    ],
  };
  const t3 = await passo("Qual é o resultado da minha simulação?");
  assert.equal(t3.estrategia, "analisar_e_apresentar_proposta");
  assert.match(t3.texto, /•\s*120x.*Custo total das parcelas \(120x\): R\$ 38\.400,00 \(soma das parcelas; não é o CET\)/i);
  assert.match(t3.texto, /•\s*144x.*Custo total das parcelas \(144x\): R\$ 46\.080,00 \(soma das parcelas; não é o CET\)/i);
  assert.match(t3.texto, /CET: 1,52% a\.m\./);

  // 4. Aceite informado -> lista documental em TEXTO
  memoria.aceitouCondicoes = true;
  const t4 = await passo("Confirmo as condições.");
  assert.equal(t4.estrategia, "coletar_e_preparar_crm");
  assert.equal(t4.canalForcado, "texto");

  // 5. Texto puro dizendo "Segue meu documento de identidade" SEM anexo -> NÃO confirma!
  const tSemAnexo = await passo("Segue meu documento de identidade.");
  assert.match(tSemAnexo.texto, /arquivo ainda não chegou|só texto não substitui/i);
  assert.deepEqual(estado.documentacao.recebidos, []);

  // 6. Arquivo RG recebido -> confirma RG explicitamente e pede comprovante de endereço
  memoria.documentosRecebidos.push({ tipo: "documento_identidade", status: "validado", arquivoId: "arq_rg_1", mimeType: "image/jpeg" });
  const tRg = await passo("Enviei a foto do RG.");
  assert.match(tRg.texto, /Recebi e confirmei seu documento de identifica/i);
  assert.match(tRg.texto, /comprovante de endereço/i);

  // 7. Arquivo de contracheque ilegível -> REJEITADO (impede PRONTO_PARA_CORESYS!)
  memoria.documentosRecebidos.push({ tipo: "contracheque", status: "rejeitado", arquivoId: "arq_cc_ruim", motivoRejeicao: "foto ilegível" });
  const tRej = await passo("Enviei o contracheque.");
  assert.match(tRej.texto, /recusar|foto mais nítida/i);
  assert.equal(estado.documentacao.completa, false);

  // 8. Comprovante de endereço + contracheque válido + agência/conta -> completa os 4 sem repetir!
  memoria.documentosRecebidos.push({ tipo: "comprovante_residencia", status: "validado", arquivoId: "arq_end_1", mimeType: "application/pdf" });
  await passo("Enviei o comprovante de endereço.");
  memoria.documentosRecebidos.push({ tipo: "contracheque", status: "validado", arquivoId: "arq_cc_ok", mimeType: "application/pdf" });
  await passo("Reenviei o contracheque nítido.");
  memoria.documentosRecebidos.push({ tipo: "dados_bancarios_santander", status: "validado", arquivoId: "txt_ag_cc" });
  const tFinal = await passo("Agência 0001, conta 12345-6 Santander.");
  assert.equal(estado.documentacao.completa, true);
  assert.match(tFinal.texto, /4 documentos básicos estão completos/i);
  assert.match(tFinal.texto, /PRONTO_PARA_CORESYS/);

  // Avaliador v2 endurecido APROVA a conversa corrigida!
  const aval = avaliarConversaAcademyV2({
    turnos,
    contexto: { bancoConhecido: true, negociacaoCompleta: true, dossieCrmPronto: true },
  });
  assert.equal(aval.reprovadoAutomaticamente, false, `Reprovações inesperadas: ${JSON.stringify(aval.reprovacoesComerciais)}`);
});

test("E2E 04.5 — Bloqueia proposta sem solicitação registrada e valida Texto Correntista oficial único", async () => {
  // Sem solicitação registrada e sem autorização -> NÃO apresenta proposta!
  const rBloq = await executarTurnoComercialUnificado({
    idConversa: "sem_solicitacao",
    mensagem: "Qual é o resultado da minha simulação?",
    memoria: {
      nome: "Maria Sem Pedido",
      banco: "Santander",
      exigirSolicitacaoParaProposta: true,
      simulacao: { status: "validada", prazo: "120x", reducaoTotal: 4000, parcela: "R$ 300,00" },
    },
  });
  assert.notEqual(rBloq.estrategia, "analisar_e_apresentar_proposta");

  // Texto Correntista oficial único (estrutura exata do Ryan)
  const txt = montarTextoCorrentistaSantander({
    dados: {
      banco: "Santander",
      cidade: "Goiânia",
      nome: "MARIA FICTÍCIA",
      cpf: "000.000.000-10",
      rg: "1234567",
      telefone: "62900001111",
      nascimento: "01/02/1979",
      matricula: "998877",
      endereco: "Rua Fictícia, 100 - Goiânia/GO",
      bancario: { agencia: "0001", conta: "12345-6" },
    },
    contratos: [
      { numero: "111222", parcelaCentavos: 18000 },
      { numero: "333444", parcelaCentavos: 14000 },
    ],
    valorReducao: 5000,
    margemDisponivelCentavos: 15000,
    margemUtilizadaCentavos: 0,
  });
  assert.match(txt, /^TEXTO CORRENTISTA\nBanco: Santander/);
  assert.match(txt, /\*Prefeitura de Goiânia\*/);
  assert.match(txt, /USAR R\$ 0,00 DE MARGEM/);
  assert.match(txt, /R\$ 180,00 - n° 111222/);
  assert.match(txt, /R\$ 140,00 - n° 333444/);
  assert.match(txt, /Valor total parcelas: R\$ 320,00/);
  assert.match(txt, /Total: R\$ 5\.000,00/);
  assert.match(txt, /Para o Cliente: R\$ 3\.000,00/);
  assert.match(txt, /PS: R\$ 2\.000,00/);

  // PRONTO_PARA_CORESYS mantém divergência de bruto Allana vs VEZ e transferência manual
  const cs = prepararEstadoProntoParaCoreSys({
    codigoOperacao: "VEZ-2026-TESTE",
    dados: { nome: "Maria", cpf: "000.000.000-10", bancario: { agencia: "0001", conta: "12345-6" } },
    propostaEscolhida: { prazo: "120x", parcela: "R$ 320,00", reducaoTotal: 5000 },
    valoresOriginaisAllana: { valorBruto: 4800 }, // divergência proposital!
    documentosRecebidos: ["documento_identidade", "comprovante_residencia", "contracheque", "dados_bancarios_santander"],
  });
  assert.equal(cs.estado, "DOCUMENTACAO_INCOMPLETA");
  assert.ok(cs.divergencias.some((d) => d.includes("divergencia_valor_bruto")));
  assert.equal(cs.transferenciaAutomaticaCoreSys, false);
  assert.equal(cs.pausarAutomacaoAposTransferencia, true);
});

test("E2E 04.5 — Allana grupo autorizado: correlação estrita, 4 instâncias e outros consultores ignorados", async () => {
  const chamadas = [];
  const supabaseMock = {
    rpc: async (nome, params) => {
      chamadas.push({ nome, params });
      if (!params.p_citada && !params.p_propria) return { data: "ignorado", error: null };
      if (params.p_mensagem === "msg_dup") return { data: chamadas.filter((c) => c.params.p_mensagem === "msg_dup").length === 1 ? "vinculado" : "duplicado", error: null };
      return { data: "vinculado", error: null };
    },
  };
  const rec = criarRecepcaoAllana({ supabase: supabaseMock, envioAutomatico: false });

  // Mensagem sem citação (outro consultor no grupo) -> ignorada sem chamar RPC!
  const semCit = await rec.receber({
    provedor: "evolution",
    instancia: "inst_1",
    grupo: "120363000000000001@g.us",
    remetentes: ["5562000000000@s.whatsapp.net"],
    id: "msg_outro_consultor",
    citada: null,
    texto: "Fulano\n000.000.000-00\nGoiânia",
    propria: false,
    imagem: false,
  });
  assert.equal(semCit, "ignorado");

  // Mesmo retorno chegando em 4 webhooks das 4 instâncias -> 1º vincula, 3 são duplicados!
  const resultados4 = await Promise.all(
    ["inst_1", "inst_2", "inst_3", "inst_4"].map((inst) =>
      rec.receber({
        provedor: "evolution",
        instancia: inst,
        grupo: "120363000000000001@g.us",
        remetentes: ["5562000000000@s.whatsapp.net"],
        id: "msg_dup",
        citada: "msg_orig_1",
        texto: "REQ12345\nSimulação em 120x\nLiberação total: R$ 5.000,00",
        propria: false,
        imagem: false,
      })
    )
  );
  assert.equal(resultados4.filter((x) => x === "vinculado").length, 1);
  assert.equal(resultados4.filter((x) => x === "duplicado").length, 3);
});

test("E2E 04.5 — Allana homônimos: ignora retorno citando outro consultor mesmo com nome idêntico", async () => {
  const solicitacoesRegistradas = new Map([
    ["msg_ryan_maria", { cliente: "MARIA FICTÍCIA", consultor: "ryan" }],
  ]);
  const supabaseMock = {
    rpc: async (_nome, params) => {
      if (!solicitacoesRegistradas.has(params.p_citada)) {
        return { data: "ignorado", error: null };
      }
      return { data: "vinculado", error: null };
    },
  };
  const rec = criarRecepcaoAllana({ supabase: supabaseMock, envioAutomatico: false });

  // Outro consultor pediu para "MARIA FICTÍCIA" (msg_outro_maria) -> Allana respondeu citando msg_outro_maria
  const homonimoOutroConsultor = await rec.receber({
    provedor: "evolution",
    instancia: "inst_1",
    grupo: "120363000000000001@g.us",
    remetentes: ["5562000000000@s.whatsapp.net"],
    id: "msg_allana_homonimo_1",
    citada: "msg_outro_maria",
    texto: "Nome do cliente: MARIA FICTÍCIA\nREQ77777\nSimulação em 120x\nLiberação total: R$ 5.000,00",
    propria: false,
    imagem: false,
  });
  assert.equal(homonimoOutroConsultor, "ignorado");

  // Retorno citando a solicitação REAL do Ryan (msg_ryan_maria) -> vinculado normalmente
  const retornoDoRyan = await rec.receber({
    provedor: "evolution",
    instancia: "inst_1",
    grupo: "120363000000000001@g.us",
    remetentes: ["5562000000000@s.whatsapp.net"],
    id: "msg_allana_ryan_1",
    citada: "msg_ryan_maria",
    texto: "Nome do cliente: MARIA FICTÍCIA\nREQ88888\nSimulação em 120x\nLiberação total: R$ 4.000,00",
    propria: false,
    imagem: false,
  });
  assert.equal(retornoDoRyan, "vinculado");
});

test("E2E 04.5 — Agendador único de follow-up no boot do motor", () => {
  const indexSrc = fs.readFileSync(
    path.resolve(process.cwd(), "src", "index.js"),
    "utf8"
  );
  assert.equal((indexSrc.match(/criarSeguimento\s*\(/g) || []).length, 1);
  assert.equal((indexSrc.match(/seguimento\.ligar\s*\(/g) || []).length, 1);
  assert.equal(/criarGerenciadorFollowUpInteligente/.test(indexSrc), false);
  assert.equal(/followup_inteligente/.test(indexSrc), false);
});
