import { createHash } from "node:crypto";
import net from "node:net";
import { criarBancoSintetico } from "./ambiente_banco.js";
import { agruparMensagensConsecutivas, identificarMultiplasIntencoes } from "../conversacional/inteligencia.js";
import { criarOperacaoHomologacao } from "./operacao_homologacao.js";
import { modoRedacaoLab, ORCAMENTO_TURNO_IA_MS } from "./redacao_permitida.js";

const INICIO = Date.parse("2026-08-03T13:00:00Z");
const HORA = 3_600_000;

if (!process.send) throw new Error("Inicie o ambiente por criarAmbienteVez().");

// Sandbox de rede estrito: bloqueia WhatsApp, Evolution, WAHA, Supabase e hosts arbitrários.
// Só libera explicitamente o provedor de IA habilitado para a execução do Vez Lab.
const PERMITIR_OPENROUTER = process.env.VEZ_LAB_PERMITIR_OPENROUTER === "1";
const PERMITIR_OPENAI = process.env.VEZ_LAB_PERMITIR_OPENAI === "1";
const PERMITIR_GEMINI = process.env.VEZ_LAB_PERMITIR_GEMINI === "1";
const PERMITIR_OLLAMA = process.env.VEZ_LAB_PERMITIR_OLLAMA === "1";
const REDACAO_PERMITIDA = process.env.VEZ_LAB_REDACAO_PERMITIDA === "1";

function hostPermitido(host, port) {
  const h = String(host || "").toLowerCase();
  const p = Number(port) || 0;
  if (PERMITIR_OPENROUTER && (h === "openrouter.ai" || h.endsWith(".openrouter.ai")) && (p === 443 || p === 0)) return true;
  if (PERMITIR_OPENAI && h === "api.openai.com" && (p === 443 || p === 0)) return true;
  if (PERMITIR_GEMINI && h === "generativelanguage.googleapis.com" && (p === 443 || p === 0)) return true;
  if (PERMITIR_OLLAMA && (h === "127.0.0.1" || h === "localhost") && p === 11434) return true;
  return false;
}

const socketConnectReal = net.Socket.prototype.connect;
const fetchReal = globalThis.fetch;

net.Socket.prototype.connect = function (...args) {
  let host = "unknown";
  let port = 0;
  const opcoes = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (typeof opcoes === "object" && opcoes !== null) {
    host = opcoes.host || opcoes.hostname || "localhost";
    port = opcoes.port;
  } else if (typeof args[0] === "number") {
    port = args[0];
    host = typeof args[1] === "string" ? args[1] : "localhost";
  }

  if (!hostPermitido(host, port)) {
    throw new Error(`A rede está bloqueada no processo sintético do Vez: ${host}:${port}`);
  }
  return socketConnectReal.apply(this, args);
};

let chamadasModelo = 0;
globalThis.fetch = async (entrada, opcoes) => {
  const urlStr = typeof entrada === "string" || entrada instanceof URL ? entrada.toString() : entrada?.url;
  const destino = new URL(urlStr);
  const porta = destino.port ? Number(destino.port) : (destino.protocol === "https:" ? 443 : 80);

  if (hostPermitido(destino.hostname, porta)) {
    chamadasModelo++;
    return fetchReal(entrada, opcoes);
  }

  if (destino.hostname === "vez-lab-modelo.invalid") {
    chamadasModelo++;
    return new Response(null, { status: 503 });
  }

  throw new Error(`Tentativa de acesso a uma dependência externa no Lab: ${destino.hostname}`);
};

let relogio = INICIO;
const DataReal = globalThis.Date;
globalThis.Date = new Proxy(DataReal, {
  apply: () => new DataReal(relogio).toString(),
  construct: (tipo, argumentos) => Reflect.construct(tipo, argumentos.length ? argumentos : [relogio]),
  get: (tipo, chave, receptor) => chave === "now" ? () => relogio : Reflect.get(tipo, chave, receptor),
});

function copiar(valor) {
  return structuredClone(valor);
}

function normalizarSimulacao(fixture) {
  if (!fixture) return null;
  const { valor_liquido, fonte, validadeMs, ...campos } = fixture;
  const sim = { ...campos, de: fonte ?? campos.de ?? "ferramenta" };
  if (valor_liquido != null) sim.valor = valor_liquido;
  const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  for (const campo of ["valor", "parcela", "saldo_devedor", "valorBruto", "valorTotalReducao", "valorServico"]) {
    if (Number.isFinite(sim[campo])) sim[campo] = moeda.format(sim[campo]);
  }
  if (Number.isFinite(sim.prazo)) sim.prazo = `${sim.prazo} meses`;
  if (Number.isFinite(validadeMs)) sim.expiraEm = new Date(INICIO + validadeMs).toISOString();
  if (!sim.expiraEm && !sim.validade) {
    sim.expiraEm = new Date(INICIO + (sim.expirada ? -HORA : 72 * HORA)).toISOString();
  }
  return Object.freeze(sim);
}

function condicaoConferida(a, alternativas) {
  return { valor_liquido: a.liquidoCentavos / 100, valorBruto: a.brutoCentavos / 100, valorServico: a.psCentavos / 100,
    parcela: a.parcelaCentavos == null ? undefined : a.parcelaCentavos / 100, prazo: a.prazo, taxa: a.taxaProposta,
    cet: a.cet, fonte: "consultor", valida: true, alternativas };
}

async function iniciar({ cenario, modoAutonomo, restauracao, modoRedacao }) {
  const [{ criarFluxo }, { criarEscuta }, { criarSeguimento }, { validarLimiteTemporalMensagem }, { configurarSessaoIA, gestorMultiprovedor }] = await Promise.all([
    import("../fluxo.js"),
    import("../escuta.js"),
    import("../seguimento.js"),
    import("../marco_ativacao.js"),
    import("../ia.js"),
  ]);

  const seed = String(cenario.seed ?? cenario.idCenario ?? "cenario");
  let sequencia = restauracao?.sequencia ?? 0;
  function novoId() {
    const hex = createHash("sha256").update(`${seed}:${++sequencia}`).digest("hex");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  }
  const userId = restauracao?.userId ?? novoId();
  const idConexao = restauracao?.idConexao ?? novoId();
  const idChat = cenario.telefone + "@c.us";
  const nome = cenario.nomeCliente || "Cliente sintético";
  let simulacao = restauracao?.simulacao ?? normalizarSimulacao(cenario.simulacao);
  const agora = () => new Date().toISOString();
  let turno = restauracao?.turno ?? 0;
  let idConversa = restauracao?.idConversa;
  const acoes = [];
  const entregas = restauracao?.entregas ?? [];
  const erros = [];
  const eventos = [];
  let falhaGateway = restauracao ? false : cenario.gateway === "timeout_apos_aceitar";
  if (restauracao?.relogio) relogio = restauracao.relogio;
  const operacao = cenario.operacaoAutomatica ? criarOperacaoHomologacao({ cliente: cenario.telefone,
    instancia: cenario.instancia ?? idConexao, novoId, agora, restaurado: restauracao?.operacao, retornoAutomatico: !cenario.reterRetorno }) : null;

  function registrar(acao) {
    const linha = { ordem: acoes.length + 1, turno, horario: agora(), ...acao };
    acoes.push(linha);
    if (acao.tipo === "erro" && !(acao.tabela === "mensagens" && acao.code === "23505")) erros.push(linha);
    return linha;
  }

  console.error = (...partes) => {
    const detalhe = partes.map(String).join(" ");
    const modeloIndisponivel = /Ollama respondeu 503|Ollama: desisti.+Ollama não respondeu/.test(detalhe);
    registrar({ fonte: "log_motor", tipo: modeloIndisponivel ? "modelo_simulado_indisponivel" : "erro", detalhe });
  };

  const supabase = criarBancoSintetico({ userId, novoId, agora, registrar });
  configurarSessaoIA({ supabase, userId, desabilitarLegado: REDACAO_PERMITIDA });
  const { tabelas } = supabase;
  if (restauracao) for (const [nomeTabela, tabela] of Object.entries(tabelas)) {
    tabela.push(...(restauracao.tabelas[nomeTabela] ?? []));
  }
  const observador = {
    registrar(tipo, payload) {
      eventos.push(registrar({ fonte: "observador_motor", tipo, payload: copiar(payload) }));
    },
  };

  function estado() {
    const conversa = tabelas.conversas.find(({ id }) => id === idConversa);
    if (!conversa) return null;
    return copiar({
      id: conversa.id,
      etapa: conversa.etapa,
      estagio: conversa.estagio,
      so_voce: conversa.so_voce,
      opt_out: conversa.opt_out,
      atender: conversa.atender,
      seguir: conversa.seguir,
      origem: conversa.origem ?? null,
      qualificacao: conversa.qualificacao ?? null,
      simulacao: tabelas.memoria.find((m) => m.id_conversa === conversa.id)?.simulacao ?? null,
      coletado: tabelas.memoria.find((m) => m.id_conversa === conversa.id)?.coletado ?? null,
      pendenciasAbertas: tabelas.pendencias.filter((p) => p.status === "aberta").map((p) => p.id),
    });
  }

  let modoAtual = modoRedacaoLab(modoRedacao) ?? "automatico";
  let inicioResposta = performance.now();
  let progresso = null;
  let orcamentoIa = ORCAMENTO_TURNO_IA_MS;
  const redacoes = new Map();
  const tentativasRedacao = [];
  const chaveDaRedacao = (conversa, texto) => JSON.stringify([conversa, texto]);
  const redacaoPermitida = REDACAO_PERMITIDA ? {
    async redigir({ plano, textoOriginal }) {
      const inicioIa = performance.now();
      const restanteMs = Math.max(0, orcamentoIa - (inicioIa - inicioResposta));
      const resposta = await pedirRedacao({ plano, modo: modoAtual, restanteMs }, progresso);
      if (resposta) {
        tentativasRedacao.push(...resposta.tentativas);
        if (plano.finalidade !== "saudacao") {
          if (resposta.texto) resposta.texto += `\n\n${textoOriginal}`;
          resposta.comparacao?.forEach((item) => { if (item.texto) item.texto += `\n\n${textoOriginal}`; });
        }
        return resposta;
      }
      progresso?.("contingencia");
      return { fonte: "fallback", tempoIaMs: Math.round(performance.now() - inicioIa), tentativas: [],
        motivo: "Orçamento do turno esgotado. Foi usado o texto aprovado pelo motor." };
    },
    registrar(conversa, original, { texto, ...metadados }) {
      redacoes.set(chaveDaRedacao(conversa, texto ?? original), { ...metadados, original });
    },
    originalDe(conversa, texto) {
      return redacoes.get(chaveDaRedacao(conversa, texto))?.original;
    },
  } : null;

  const canalSintetico = {
    async sendMessage(destino, texto) {
      if (destino !== idChat) throw new Error("Destino fora da conversa sintética autorizada.");
      const operacao = [...tabelas.operacoes_envio].reverse().find((o) =>
        o.id_conversa === idConversa && o.estado === "enviando" && o.texto_envio === texto
      );
      const rascunho = tabelas.rascunhos.find((r) => r.id === operacao?.id_origem);
      const redacao = rascunho?.origem === "bot"
        ? redacoes.get(chaveDaRedacao(idConversa, rascunho.texto_sugerido))
        : null;
      const { original, ...diagnostico } = redacao ?? {
        fonte: "regra", modelo: null, provedor: null, tentativas: [], tempoIaMs: 0,
        motivo: "Conteúdo operacional definido pelo motor.",
      };
      const idMensagem = "lab-" + novoId();
      const entrega = registrar({
        fonte: "gateway_sintetico",
        tipo: "entrega",
        texto,
        idMensagem,
        destino,
        aceita: true,
        origem: rascunho?.origem ?? operacao?.tipo_origem ?? "desconhecida",
        categoria: rascunho?.categoria ?? operacao?.tipo_origem ?? null,
        tipoOrigem: operacao?.tipo_origem ?? null,
        idOrigem: operacao?.id_origem ?? null,
        chaveOperacao: operacao?.chave_operacao ?? null,
        estadoNoDisparo: estado(),
        resultadoGateway: falhaGateway ? "timeout_apos_aceitar" : "confirmado",
        ...(redacaoPermitida && { diagnostico: { ...diagnostico, tempoMs: Math.round(performance.now() - inicioResposta) } }),
      });
      entregas.push(entrega);
      if (falhaGateway) {
        falhaGateway = false;
        const erro = new Error("Timeout sintético após o gateway aceitar o POST");
        erro.resultadoIncerto = true;
        throw erro;
      }
      return { keyId: idMensagem };
    },
  };
  const maestro = {
    clientePara: (conexao) => conexao === idConexao ? canalSintetico : null,
    qualquerCliente: () => canalSintetico,
  };

  if (!restauracao) await supabase.from("preferencias").insert({
    modo: modoAutonomo ? "autonomo" : "manual",
    modo_autonomo: modoAutonomo,
    categorias: modoAutonomo
      ? ["saudacao", "duvida", "objecao", "documentos", "fechamento", "valor", "esclarecimento", "informacao", "outro", "orientacao", "humano"]
      : [],
  });
  const fluxo = criarFluxo(supabase, userId, { observador, redacaoPermitida });
  const escuta = criarEscuta({ supabase, fluxo, maestro, userId, workerId: "lab-" + userId, observador });
  const seguimento = criarSeguimento({ supabase, maestro, userId, workerId: "lab-" + userId, observador });

  function extrairTelemetriaTurno(deAcao, tempoProcessamentoMs, consumoAntes) {
    const eventosTurno = acoes.slice(deAcao).filter((a) => a.fonte === "observador_motor");
    const ultimoDecidiu = [...eventosTurno].reverse().find((e) => e.tipo === "decisao");
    const ultimoHandoff = [...eventosTurno].reverse().find((e) => e.tipo === "handoff");
    const ultimoEscreveu = [...eventosTurno].reverse().find((e) => e.tipo === "resposta_gerada");
    const consumoNovo = tabelas.consumo_ia.slice(consumoAntes);
    const ultimoConsumo = consumoNovo.filter((c) => c.sucesso).at(-1) ?? null;
    const textoEntregue = ultimoEscreveu?.payload?.detalhe;
    return {
      provedorUtilizado: ultimoConsumo?.provedor ?? "deterministico",
      modeloUtilizado: ultimoConsumo?.modelo ?? null,
      chamadasIa: [...consumoNovo.map(({ provedor, modelo, operacao, sucesso, foi_fallback, latencia_ms }) =>
        ({ provedor, modelo, finalidade: operacao ?? null, sucesso, fallback: foi_fallback, tempoMs: latencia_ms,
          simulado: provedor === "ollama" && !PERMITIR_OLLAMA })),
        ...tentativasRedacao.splice(0).map((t, i) => ({ ...t, finalidade: "redação", fallback: i > 0, simulado: false }))],
      escritaMotor: textoEntregue ?? null,
      tempoProcessamentoMs,
      decisaoComercial: ultimoDecidiu?.payload?.detalhe ?? null,
      motivoHandoff: ultimoHandoff?.payload?.detalhe ?? null,
    };
  }

  function resultado(antes, deAcao, deEntrega, mensagensRecebidas, telemetriaTurno = {}) {
    return copiar({
      turno,
      horario: agora(),
      mensagensRecebidas,
      respostas: entregas.slice(deEntrega),
      acoes: acoes.slice(deAcao),
      estadoAnterior: antes,
      estado: estado(),
      operacao: operacao?.estado() ?? null,
      checklist: operacao?.checklist() ?? [],
      memoriaRssBytes: process.memoryUsage.rss(),
      ...telemetriaTurno,
    });
  }

  async function rodarFilas() {
    await escuta.varrerTudo();
    await seguimento.varrerSugestoes(new Date());
    await seguimento.varrerEnviosAprovados(new Date());
  }

  const sessaoAtual = {
    async turno({ mensagens = [], atrasoMs = 0, turno: proximoTurno, modoRedacao: modo, esperaFilaMs = 0 } = {}) {
      if (!Number.isFinite(atrasoMs) || atrasoMs < 0 || atrasoMs > 365 * 24 * HORA) {
        throw new Error("Atraso inválido no turno sintético.");
      }
      if (!Array.isArray(mensagens) || mensagens.length > 12) throw new Error("Lote sintético inválido.");
      const inicioTurno = DataReal.now();
      inicioResposta = performance.now();
      orcamentoIa = Math.max(0, ORCAMENTO_TURNO_IA_MS - (Number.isFinite(esperaFilaMs) ? Math.max(0, esperaFilaMs) : 0));
      const etapas = [];
      let etapa;
      let inicioEtapa = inicioResposta;
      progresso = (nome, dados) => {
        if (etapa) {
          const finalizada = { ...etapa, tempoMs: Math.round(performance.now() - inicioEtapa) };
          etapas.push(finalizada);
          process.send?.({ id: idAtivo, tipo: "progresso", progresso: finalizada });
        }
        etapa = nome && { etapa: nome, ...dados };
        inicioEtapa = performance.now();
        if (etapa) process.send?.({ id: idAtivo, tipo: "progresso", progresso: etapa });
      };
      progresso("interpretando");
      modoAtual = modoRedacaoLab(modo) ?? modoAtual;
      turno = proximoTurno ?? turno + 1;
      relogio += atrasoMs + 1_000;
      const antes = estado();
      const deAcao = acoes.length;
      const deEntrega = entregas.length;
      const consumoAntes = tabelas.consumo_ia.length;
      const recebidas = [];

      const textosNovos = [];
      const docsNovos = [];
      let conversaRef = null;

      for (const mensagem of mensagens) {
        relogio++;
        const { tipo = "texto", deslocamentoMs = 0, metadados = null } = mensagem;
        const texto = tipo === "documento" ? (mensagem.texto || "[documento sintético]") : mensagem.texto;
        if (typeof texto !== "string" || !texto.trim() || texto.length > 4_000) {
          throw new Error("Mensagem sintética inválida.");
        }
        if (!Number.isFinite(deslocamentoMs) || Math.abs(deslocamentoMs) > 365 * 24 * HORA) {
          throw new Error("Deslocamento de mensagem sintética inválido.");
        }
        const idMensagem = mensagem.idMensagem ?? "entrada-" + novoId();
        const timestamp = mensagem.enviadaEm ?? relogio + deslocamentoMs;
        const citada = mensagem.citadaId ? entregas.find((e) => e.idMensagem === mensagem.citadaId) : null;
        if (mensagem.citadaId && !citada) throw Error("Mensagem citada fora desta conversa sintética.");
        const conversa = await fluxo.registrar({
          idConexao, idChat, idMensagem, telefone: cenario.telefone, nome,
          texto, direcao: "recebida", timestamp,
        });
        idConversa = conversa.id;
        conversaRef = conversa;
        if (cenario.etapaInicial && turno === 1 && !antes) {
          await supabase.from("conversas").update({ etapa: cenario.etapaInicial }).eq("id", idConversa);
          conversa.etapa = cenario.etapaInicial;
        }
        const recebida = { texto, idMensagem, tipo, enviadaEm: timestamp, ordemChegada: recebidas.length + 1 };
        recebidas.push(recebida);
        if (conversa.jaVista) {
          registrar({ ...recebida, fonte: "adaptador_lab", tipoMensagem: tipo, tipo: "entrada_deduplicada" });
          continue;
        }
        if (!tabelas.memoria.some((m) => m.id_conversa === idConversa)) {
          await supabase.from("memoria").insert({
            id_conversa: idConversa,
            ...(cenario.convenio ? { convenio: cenario.convenio } : {}),
            ...(simulacao ? { simulacao } : {}),
          });
          if (simulacao) registrar({ fonte: "fixture_lab", tipo: "simulacao_sintetica", idConversa });
        }
        if (tipo === "documento" && validarLimiteTemporalMensagem(timestamp).permitido) {
          docsNovos.push({ conversa, metadados: metadados || {} });
          operacao?.registrarDocumento({ tipo: metadados?.chave, nome: metadados?.nomeArquivo, id: idMensagem });
        } else if (tipo === "texto" || tipo === "audio") {
          textosNovos.push({ texto, deslocamentoMs, mensagemCitada: citada ? { id: citada.idMensagem, texto: citada.texto } : mensagem.mensagemCitada ?? null });
        }
      }

      if (textosNovos.length > 0 && conversaRef) {
        const agrupado = agruparMensagensConsecutivas(textosNovos);
        conversaRef.atrasoMs = atrasoMs;
        if (agrupado.mensagemCitada) conversaRef.mensagemCitada = agrupado.mensagemCitada;
        const livre = !conversaRef.opt_out && conversaRef.atender !== false && !conversaRef.so_voce &&
          (!redacaoPermitida || (!estado().pendenciasAbertas.length &&
            !["aguardando_voce", "aguardando_consultor"].includes(conversaRef.estagio) &&
            conversaRef.etapa !== "aguardando_consultor"));
        const temOptOut = identificarMultiplasIntencoes(agrupado.textoAgrupado).includes("opt_out");
        const ultima = recebidas.at(-1);
        const resposta = livre && !temOptOut ? await operacao?.receberMensagem({
          texto: textosNovos.map((m) => m.texto).join("\n"), id: ultima.idMensagem, conversa: conversaRef.id, citada: agrupado.mensagemCitada?.id,
        }) : null;
        if (resposta) {
          const atual = operacao.estado();
          if (atual.estado === "aguardando_documentos" && atual.confirmacao) {
            const a = atual.proposta.alternativas.find((opcao) => opcao.prazo === atual.confirmacao.prazo);
            simulacao = normalizarSimulacao(condicaoConferida(a, atual.proposta.alternativas));
            await supabase.from("memoria").update({ simulacao }).eq("id_conversa", idConversa);
          }
          registrar({ fonte: "operacao_homologacao", tipo: "transicao", estado: atual.estado });
          await fluxo.registrarAvisoHomologacao(conversaRef, resposta);
        } else await fluxo.processarRecebida(conversaRef, agrupado.textoAgrupado, nome);
      }

      for (const doc of docsNovos) {
        await fluxo.marcarDocumentoRecebido(doc.conversa, doc.metadados);
      }

      progresso("gerando_resposta");
      await rodarFilas();
      const tempoProcessamentoMs = DataReal.now() - inicioTurno;
      const telemetriaTurno = extrairTelemetriaTurno(deAcao, tempoProcessamentoMs, consumoAntes);
      const atual = estado();
      let motivoSemResposta;
      if (entregas.length === deEntrega) {
        if (atual?.opt_out) motivoSemResposta = "Contato descadastrado. O atendimento automático está suspenso.";
        else if (atual?.so_voce || atual?.pendenciasAbertas.length || ["aguardando_voce", "aguardando_consultor"].includes(atual?.estagio)) {
          motivoSemResposta = "O turno está aguardando atendimento humano.";
          progresso("aguardando_humano");
        } else if (atual?.atender === false) motivoSemResposta = "Atendimento encerrado. O cliente precisa pedir a retomada.";
        else if (acoes.slice(deAcao).some((item) => item.tipo === "entrada_deduplicada")) motivoSemResposta = "Mensagem já processada.";
        else motivoSemResposta = telemetriaTurno.decisaoComercial ?? "Nenhum envio foi liberado para este turno.";
      }
      progresso(null);
      progresso = null;
      return resultado(antes, deAcao, deEntrega, recebidas, { ...telemetriaTurno, etapas, motivoSemResposta });
    },

    async operar({ acao, versao, imagem, campos, contratos, documentosConferidos } = {}) {
      progresso = null;
      inicioResposta = performance.now();
      if (!operacao) throw Error("Operação de homologação indisponível nesta sessão.");
      if (acao === "aprovar") {
        const atual = estado();
        if (!atual?.atender || atual.opt_out || atual.so_voce) throw Error("A conversa está com atendimento suspenso.");
        const proposta = operacao.prepararProposta(versao);
        const a = proposta.alternativas[0];
        const resposta = await sessaoAtual.injetarSimulacao({ simulacao: condicaoConferida(a, proposta.alternativas), mensagemConsultor: proposta.texto });
        const entrega = resposta.respostas.find((r) => r.destino === idChat && r.texto === proposta.texto && r.resultadoGateway === "confirmado");
        if (entrega) operacao.registrarApresentacao(entrega.idMensagem);
        return { ...resposta, operacao: operacao.estado() };
      }
      if (acao === "simular_retorno") await operacao.simularRetorno();
      else if (acao === "ocr") {
        const pedido = operacao.estado().pedido;
        if (!pedido?.whatsappId || typeof imagem !== "string" || imagem.length > 2_666_668) throw Error("Imagem sintética ou pedido inválido.");
        await operacao.receberAllana({ id: novoId(), autor: "allana-lab", grupo: pedido.grupo, citada: pedido.whatsappId, imagem: Buffer.from(imagem, "base64") });
      } else if (acao === "conferir") operacao.conferirDossie({ campos, contratos, documentosConferidos });
      else throw Error("Ação de homologação desconhecida.");
      return resultado(estado(), acoes.length, entregas.length, []);
    },

    snapshot() {
      if (!operacao) throw Error("Snapshot indisponível fora da homologação.");
      return copiar({ sequencia, userId, idConexao, idConversa, turno, relogio, tabelas, entregas, simulacao, operacao: operacao.estado() });
    },

    async injetarSimulacao({ simulacao: novaSim, mensagemConsultor = null } = {}) {
      if (!idConversa) throw new Error("Inicie ao menos um turno antes de injetar simulação.");
      const antes = estado();
      const deAcao = acoes.length;
      const deEntrega = entregas.length;
      const consumoAntes = tabelas.consumo_ia.length;
      const norm = normalizarSimulacao(novaSim);
      simulacao = norm;
      const memExistente = tabelas.memoria.find((m) => m.id_conversa === idConversa);
      const coletadoAtual = memExistente?.coletado ? { ...memExistente.coletado } : {};
      if (norm?.banco && !coletadoAtual.banco) {
        coletadoAtual.banco = norm.banco;
      }
      const patchMem = { simulacao: norm, coletado: coletadoAtual };
      if (norm?.banco && !memExistente?.banco) {
        patchMem.banco = norm.banco;
      }
      if (memExistente) {
        await supabase.from("memoria").update(patchMem).eq("id_conversa", idConversa);
      } else {
        await supabase.from("memoria").insert({ id_conversa: idConversa, ...patchMem });
      }
      // Destrava pendências abertas simulando que o consultor inseriu os resultados
      await supabase.from("pendencias").update({ status: "concluida", respondida_em: agora() }).eq("id_conversa", idConversa).eq("status", "aberta");
      await supabase.from("conversas").update({ estagio: "aguardando_bot", etapa: "proposta_enviada", so_voce: false }).eq("id", idConversa);
      if (mensagemConsultor) {
        await supabase.from("rascunhos").insert({
          user_id: userId,
          id_conversa: idConversa,
          texto_sugerido: mensagemConsultor,
          categoria: "valor",
          status: "aprovado",
          origem: "consultor",
        });
      }
      registrar({ fonte: "fixture_lab", tipo: "simulacao_injetada_consultor", idConversa });
      await rodarFilas();
      return resultado(antes, deAcao, deEntrega, [], extrairTelemetriaTurno(deAcao, 0, consumoAntes));
    },

    async atualizarEtapa({ etapa, soVoce = false, estagio = "aguardando_bot" } = {}) {
      if (!idConversa || !etapa) return null;
      await supabase.from("conversas").update({ etapa, so_voce: soVoce, estagio }).eq("id", idConversa);
      return estado();
    },

    async consultor({ texto, idPendencia } = {}) {
      const pendencia = tabelas.pendencias.find((p) => p.status === "aberta" && (!idPendencia || p.id === idPendencia));
      if (!pendencia || typeof texto !== "string" || !texto.trim()) {
        throw new Error("A fixture de consultor exige uma pendência aberta e uma resposta explícita.");
      }
      const antes = estado();
      const deAcao = acoes.length;
      const deEntrega = entregas.length;
      const consumoAntes = tabelas.consumo_ia.length;
      await supabase.from("pendencias")
        .update({ status: "respondida", resposta: texto, respondida_em: agora() })
        .eq("id", pendencia.id);
      registrar({ fonte: "fixture_lab", tipo: "resposta_consultor_injetada", idPendencia: pendencia.id });
      await rodarFilas();
      return resultado(antes, deAcao, deEntrega, [], extrairTelemetriaTurno(deAcao, 0, consumoAntes));
    },

    async aprovarFollowup({ id } = {}) {
      const solicitacao = tabelas.solicitacoes_followup.find((f) => f.id === id && f.status === "pendente");
      if (!solicitacao) throw new Error("Follow-up sintético pendente não encontrado.");
      const antes = estado();
      const deAcao = acoes.length;
      const deEntrega = entregas.length;
      const texto = solicitacao.mensagem_sugerida.trim();
      await supabase.from("solicitacoes_followup").update({
        status: "aprovada", aprovado_em: agora(), mensagem_aprovada: texto,
        hash_aprovacao: createHash("sha256").update(texto).digest("hex"),
      }).eq("id", id);
      registrar({ fonte: "fixture_lab", tipo: "aprovacao_followup_injetada", id });
      await seguimento.varrerEnviosAprovados(new Date());
      return resultado(antes, deAcao, deEntrega, []);
    },

    evidencias() {
      return copiar({
        estado: estado(),
        mensagens: tabelas.mensagens,
        rascunhos: tabelas.rascunhos,
        pendencias: tabelas.pendencias,
        operacoes: tabelas.operacoes_envio,
        operacoesPagamento: tabelas.operacoes_pagamento,
        followups: tabelas.solicitacoes_followup,
        consumoIa: tabelas.consumo_ia,
        entregas,
        acoes,
        eventos,
        consentimentos: tabelas.consentimento_historico,
        memoria: tabelas.memoria[0] ?? null,
        simulacaoAutorizada: simulacao,
        erros,
        operacao: operacao?.estado() ?? null,
        chamadasModeloSimuladas: chamadasModelo,
        ultimoModeloGestor: gestorMultiprovedor?.obterUltimoResultado?.() ?? null,
      });
    },
  };
  return sessaoAtual;
}

let sessao;
let idAtivo;
let pedidoRedacao;
let sequenciaRedacao = 0;
function pedirRedacao(pedido, progresso) {
  if (pedido.modo !== "deterministico" && pedido.restanteMs < 25) return Promise.resolve(null);
  return new Promise((resolve) => {
    const numero = ++sequenciaRedacao;
    const fim = (resposta) => {
      clearTimeout(timer);
      if (pedidoRedacao?.numero !== numero) return;
      pedidoRedacao = null;
      resolve(resposta);
    };
    const timer = setTimeout(() => fim(null), Math.max(100, pedido.restanteMs + 50));
    pedidoRedacao = { fim, progresso, numero };
    process.send?.({ id: idAtivo, numero, tipo: "redacao", pedido }, (erro) => { if (erro) fim(null); });
  });
}
let emOrdem = Promise.resolve();
process.on("message", ({ id, operacao, dados, tipo, numero, resposta, etapa }) => {
  if (tipo) {
    if (id !== idAtivo || pedidoRedacao?.numero !== numero) return;
    if (tipo === "progresso_redacao") pedidoRedacao.progresso?.(etapa, dados);
    if (tipo === "resultado_redacao") pedidoRedacao.fim(resposta);
    return;
  }
  emOrdem = emOrdem.then(async () => {
    try {
      idAtivo = id;
      let resultado;
      if (operacao === "iniciar") sessao = await iniciar(dados);
      else if (sessao && Object.hasOwn(sessao, operacao)) resultado = await sessao[operacao](dados);
      else throw new Error("Operação desconhecida na sessão sintética.");
      if (process.connected) process.send({ id, resultado });
    } catch (erro) {
      if (process.connected) process.send({ id, erro: erro.message });
    } finally {
      idAtivo = null;
    }
  });
});
