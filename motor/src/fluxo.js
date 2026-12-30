import { classificar } from "./classificar.js";
import { escreverResposta, escreverComResposta, escreverPedido } from "./redator.js";
import { criarMemoria } from "./memoria.js";
import { REQUISITOS, queFalta } from "./requisitos.js";
import { decidir, podeAgirSozinho, ACOES } from "./agente/decidir.js";
import { validarDecisao, validarAntesDeEnviar } from "./agente/validar.js";
import { criarExecutor } from "./agente/executor.js";
import { planejarConsultas, consultasEmTexto } from "./agente/planejar.js";
import { EVENTOS, observadorMudo } from "./observar.js";
import { criarTravas } from "./travas.js";
import { criarLista, comoNumero, comoDinheiro, calcularReducaoCapitalCred } from "./lista.js";
import { numerosDeRisco, extrairCamposFinanceirosEstruturados } from "./numeros.js";
import * as respostas from "./respostas.js";
import {
  resolver,
  comoResponderSemTer,
  tirarOQueJaSei,
  oQueJaSei,
  interpretarMensagemCurtaContextual,
} from "./referencias.js";
import { comoChamarAFonte, jaFoiDito, valorConfiavel } from "./valores.js";
import { ehAbordagem, ehQuebraGeloIdentidade, aceitouAAbordagem, primeiroNome } from "./abordagem.js";
import { estaPausado } from "./operacao/pausa_emergencia.js";
import { respostaBreve } from "./conversacional/atendimento_breve.js";
import { exemplosComBase } from "./estilo.js";
import {
  identificarObjecao,
  criarObjetoAcordoFechamento,
  TIPOS_OBJECAO,
  PADROES_OBJECAO,
} from "./comercial/objecoes.js";
import { diagnosticarNecessidade } from "./comercial/spin.js";
import { classificarTemperaturaLead } from "./comercial/qualificador.js";
import { obterManualCapitalCred } from "./comercial/playbook.js";
import { proximasFalasEtapa1 } from "./comercial/roteiro_capitalcred.js";
import {
  analisarContextoComercial,
  escolherEstrategiaComercial,
} from "./comercial/estrategia.js";
import { avaliarDecisaoComercial } from "./comercial/decisao_comercial.js";
import { analisarEstadoConversacional, corrigirErrosDigitacao } from "./conversacional/inteligencia.js";
import {
  criarChecklistDinamica,
  avaliarDocumentoRecebido,
  obterTutorialDocumento,
  documentosPendentes,
  STATUS_DOCUMENTO,
} from "./dossie/checklist_inteligente.js";
import { gerarCodigoOperacao } from "./dossie/identificador.js";
import { verificarBloqueioPiloto } from "./piloto.js";
import { buscarContextoCampanha } from "./integracoes/botzapzap.js";
import { criarPortaoBotMaster } from "./integracoes/portao_bot_master.js";
import { validarLimiteTemporalMensagem } from "./marco_ativacao.js";
import { obterConhecimentoPorTopicos } from "./comercial/base_conhecimento.js";
import { criarBibliotecaExperiencias } from "./sales_intelligence/memoria_experiencias.js";
import { classificarAberturaComercial, extrairPerguntasPendentes } from "./sales_intelligence/compreensao_semantica.js";
import { analisarObjecaoSemantica } from "./sales_intelligence/especialista_objecoes.js";
import { detectarSinalFechamento } from "./sales_intelligence/motor_fechamento.js";
import { planejarMelhorEstrategia } from "./sales_intelligence/planejador_estrategias.js";
import { log } from "./log.js";

const _bibliotecaExperienciasViva = criarBibliotecaExperiencias({ seedSintetica: true });

/* Quantas mensagens vao no contexto que a IA le e que aparece no painel. */
const TAMANHO_DO_CONTEXTO = Number(process.env.VEZ_TAMANHO_DO_CONTEXTO) || 6;

/* Quantos exemplos do "Meu jeito" entram no prompt. Mais que isso, o modelo
   pequeno perde o fio e comeca a copiar o exemplo em vez de imitar o tom. */
const EXEMPLOS_NO_PROMPT = 3;

export function criarFluxo(supabase, userId, { observador = observadorMudo(), autorizarAtendimento = null, redacaoPermitida = null, portaoBotMaster = null } = {}) {
  const originalDe = (idConversa, texto) => redacaoPermitida?.originalDe(idConversa, texto) ?? texto;
  const memoria = criarMemoria(supabase, userId);
  const portao = portaoBotMaster || criarPortaoBotMaster({ supabase, userId });

  /* A planilha que o consultor subiu — a única fonte de valor que existe. */
  const lista = criarLista(supabase, userId);

  /*
    Uma fila por conversa. Cliente ansioso manda três mensagens em três
    segundos: sem isto o motor classifica as três em paralelo e ele recebe
    três respostas. Com isto, uma de cada vez — e as outras conversas
    seguem em paralelo, sem esperar esta.
  */
  const travas = criarTravas();

  /* O bot mandou a lista de documentos: a bola passa pro cliente. */
  async function marcarEsperandoDocumentos(idConversa, conversaObj = null) {
    await supabase
      .from("conversas")
      .update({ etapa: "aguardando_documentos", followups_enviados: 0 })
      .eq("id", idConversa)
      .in("etapa", [
        "novo",
        "novo_contato",
        "primeiro_atendimento",
        "em_qualificacao",
        "qualificado",
        "conversando",
        "simulacao",
        "simulacao_apresentada",
        "proposta_enviada",
        "em_negociacao",
      ]);
    if (conversaObj) {
      conversaObj.etapa = "aguardando_documentos";
    }
  }

  /* ------------------------------------------------------------------
     Conversa
  ------------------------------------------------------------------ */

  /*
    A conversa e identificada por (numero do consultor, telefone do cliente).
    O mesmo cliente escrevendo pro seu numero comercial e pro seu numero
    antigo sao duas conversas — historicos diferentes, etapas diferentes.
  */
  async function garantirConversa({
    idConexao,
    idChat,
    telefone,
    nome,
    ultimaMensagem,
    direcao,
  }) {
    let query = supabase
      .from("conversas")
      .select("id, telefone, nome, estagio, atender, etapa, seguir, id_chat, escalonamentos, so_voce, opt_out, qualificacao, ultima_mensagem")
      .eq("telefone", telefone);

    if (idConexao && typeof query.eq === "function") {
      query = query.eq("id_conexao", idConexao);
    } else if (typeof query.is === "function") {
      query = query.is("id_conexao", null);
    } else if (typeof query.eq === "function") {
      query = query.eq("id_conexao", null);
    }

    if (userId && typeof query.eq === "function") {
      query = query.eq("user_id", userId);
    }

    const { data: existente, error: erroDaBusca } = await query.maybeSingle();

    if (erroDaBusca) throw new Error(`buscar conversa: ${erroDaBusca.message}`);

    if (!existente) {
      const { data: nova, error } = await supabase
        .from("conversas")
        .insert({
          user_id: userId,
          id_conexao: idConexao,
          id_chat: idChat ?? null,
          telefone,
          nome: nome ?? null,
          estagio: "aguardando_bot",
          etapa: "novo_contato",
          opt_out: false,
          qualificacao: "indefinida",
          ultima_mensagem: ultimaMensagem,
          ultima_direcao: direcao ?? null,
          atualizado_em: new Date().toISOString(),
        })
        .select("id, telefone, nome, estagio, atender, etapa, seguir, escalonamentos, so_voce, opt_out, qualificacao")
        .single();

      if (error) throw new Error(`criar conversa: ${error.message}`);
      log.info(`Cliente novo: ${nome ?? telefone}`);
      return nova;
    }

    const ultimaMensagemAnterior = existente.ultima_mensagem ?? null;

    const { error } = await supabase
      .from("conversas")
      .update({
        // So preenche o nome se ainda nao tem: o que o consultor salvou
        // na agenda vale mais que o pushname do WhatsApp.
        nome: existente.nome ?? nome ?? null,
        // Conversa antiga, gravada antes do @lid, ganha o id agora.
        id_chat: existente.id_chat ?? idChat ?? null,
        ultima_mensagem: ultimaMensagem,
        ultima_direcao: direcao,
        atualizado_em: new Date().toISOString(),
      })
      .eq("id", existente.id);

    if (error) throw new Error(`atualizar conversa: ${error.message}`);
    existente.ultima_mensagem_anterior = ultimaMensagemAnterior;
    return existente;
  }

  async function mudarEstagio(idConversa, estagio) {
    await supabase
      .from("conversas")
      .update({ estagio, atualizado_em: new Date().toISOString() })
      .eq("id", idConversa);
  }

  /* ------------------------------------------------------------------
     Leituras auxiliares
  ------------------------------------------------------------------ */

  /* Ultimas mensagens da conversa, em texto corrido, mais velha primeiro. */
  async function contextoDaConversa(idConversa, tamanho = TAMANHO_DO_CONTEXTO) {
    const { data } = await supabase
      .from("mensagens")
      .select("direcao, texto")
      .eq("id_conversa", idConversa)
      .order("criado_em", { ascending: false })
      .limit(tamanho);

    if (!data?.length) return null;

    return data
      .reverse()
      .map((m) => `${m.direcao === "recebida" ? "Cliente" : "Você"}: ${m.texto}`)
      .join("\n");
  }

  /*
    O coracao do few-shot: as respostas que ELE aprovou, da mesma gaveta.
    Se a gaveta ainda estiver vazia — dia 1 de uso — completa com o estilo
    de fabrica, senao o bot escreve como robo de banco na primeira semana.
  */
  async function exemplosDaCategoria(categoria) {
    let query = supabase
      .from("respostas_boas")
      .select("mensagem_cliente, resposta_ryan")
      .eq("categoria", categoria);

    if (userId) {
      query = query.eq("user_id", userId);
    }

    const { data } = await query
      .order("criado_em", { ascending: false })
      .limit(EXEMPLOS_NO_PROMPT);

    return exemplosComBase(data, categoria, EXEMPLOS_NO_PROMPT);
  }

  /*
    O que o bot sabe sobre a operacao. Entra em todo prompt, entao vale
    guardar por alguns minutos em vez de consultar o banco a cada mensagem —
    isso muda uma vez por mes, nao uma vez por segundo.
  */
  let manualGuardado = null;
  let manualEm = 0;
  const VALIDADE_DO_MANUAL = 5 * 60 * 1000;

  async function manualDaOperacao() {
    if (manualGuardado !== null && Date.now() - manualEm < VALIDADE_DO_MANUAL) {
      return manualGuardado;
    }

    const manualBase = obterManualCapitalCred();

    let query = supabase
      .from("conhecimento")
      .select("assunto, conteudo");

    if (userId) {
      query = query.eq("user_id", userId);
    }

    const { data, error } = await query
      .order("ordem")
      .order("criado_em");

    const custom = error
      ? ""
      : (data ?? []).map((f) => `${f.assunto}: ${f.conteudo}`).join("\n");

    manualGuardado = custom ? `${manualBase}\n\n${custom}` : manualBase;
    manualEm = Date.now();
    return manualGuardado;
  }

  /*
    ==================================================================
    O QUE EU JÁ DISSE, MAIS O QUE ESTÁ SAINDO

    `contextoDaConversa` lê da tabela `mensagens`, e ela só recebe a
    linha de saída DEPOIS que a escuta enviou de fato. Entre decidir e
    registrar existe uma janela, e cliente ansioso escreve dentro dela.

    Medido: o Ademar mandou "aquele valor" e, em seguida, "você já me
    disse o valor". A segunda entrou antes de a primeira resposta ficar
    registrada — o agente olhou o histórico, não viu o número, e mandou
    o mesmo texto de novo. Exatamente o que o cliente estava dizendo que
    não precisava.

    A trava por conversa serializa o PROCESSAMENTO, não o envio, então
    ela não resolve isto.

    O rascunho resolve: ele é criado no instante da decisão. Se existe
    rascunho com aquele número, o número já foi dito ou está a caminho —
    e nos dois casos repetir é errado.
    ==================================================================
  */
  async function oQueJaFalei(idConversa) {
    const [contexto, { data: rascunhos }] = await Promise.all([
      contextoDaConversa(idConversa),
      supabase
        .from("rascunhos")
        .select("texto_sugerido")
        .eq("id_conversa", idConversa)
        .order("criado_em", { ascending: false })
        .limit(TAMANHO_DO_CONTEXTO),
    ]);

    const meus = (rascunhos ?? []).map((r) => r.texto_sugerido ?? "");

    return {
      tudo: [contexto ?? "", ...meus].join("\n"),
      /*
        Quantas vezes eu já confirmei "é essa mesma" sem trazer nada
        novo. Passa da conta e o assunto deixa de ser o número: vira o
        cliente não conseguindo seguir, e isso é caso de gente.
      */
      confirmacoes: meus.filter((t) => respostas.ehConfirmacaoDeQueJaFalei(t)).length,
    };
  }

  async function jaTemPendenciaAberta(idConversa) {
    const { count } = await supabase
      .from("pendencias")
      .select("id", { count: "exact", head: true })
      .eq("id_conversa", idConversa)
      .eq("status", "aberta");

    return (count ?? 0) > 0;
  }

  /* ------------------------------------------------------------------
     Escrita
  ------------------------------------------------------------------ */

  /*
    O consultor abre a Fila entre dois atendimentos. "Cliente precisa de
    você" não serve: ele teria que abrir a conversa, ler tudo e reconstruir
    o caso na cabeça. O que ele precisa é do dossiê pronto e da pergunta
    exata — pra responder só o número e voltar ao que estava fazendo.
  */
  function montarDossie(memoriaDoCliente, contexto) {
    const linhas = [];

    if (memoriaDoCliente) {
      const m = memoriaDoCliente;
      if (m.convenio) linhas.push(`Convênio: ${m.convenio}`);
      if (m.banco) linhas.push(`Banco: ${m.banco}`);
      if (m.objetivo) linhas.push(`Quer: ${m.objetivo.replace(/_/g, " ")}`);

      const entregues = Object.entries(m.coletado ?? {})
        .filter(([, v]) => v?.confirmado)
        .map(([k]) => REQUISITOS[k]?.rotulo ?? k);
      if (entregues.length) linhas.push(`Já enviou: ${entregues.join(", ")}`);
    }

    const cabecalho = linhas.length ? `${linhas.join("\n")}\n\n` : "";
    return `${cabecalho}${contexto ?? ""}`.trim() || null;
  }

  async function abrirPendencia({
    idConversa,
    pergunta,
    contexto,
    categoria,
    motivo,
    memoria: memoriaDoCliente = null,
  }) {
    // Cliente ansioso manda tres mensagens seguidas. Isso e uma pessoa na
    // fila, nao tres — senao a ordem de chegada vira mentira.
    if (await jaTemPendenciaAberta(idConversa)) {
      log.info("Já tinha pendência aberta nessa conversa; não dupliquei.");
      return null;
    }

    const { data, error } = await supabase
      .from("pendencias")
      .insert({
        user_id: userId,
        id_conversa: idConversa,
        pergunta,
        contexto: montarDossie(memoriaDoCliente, contexto),
        categoria,
        motivo,
        status: "aberta",
      })
      .select("id")
      .single();

    if (error) throw new Error(`abrir pendencia: ${error.message}`);

    // Congela: daqui pra frente o bot nao toca nesta conversa ate voce responder.
    await mudarEstagio(idConversa, "aguardando_voce");

    // Atualiza etapa do funil comercial para 'aguardando_consultor' e anexa dossiê
    try {
      const dossieTexto = montarDossie(memoriaDoCliente, contexto);
      await supabase
        .from("conversas")
        .update({
          etapa: "aguardando_consultor",
          observacoes: dossieTexto,
          atualizado_em: new Date().toISOString(),
        })
        .eq("id", idConversa);
    } catch {}

    return data.id;
  }

  /*
    Modo autonomo. Guardado por alguns minutos como o manual: muda raramente
    e seria uma consulta por mensagem.
  */
  let prefsGuardadas = null;
  let prefsEm = 0;

  async function preferencias() {
    if (prefsGuardadas && Date.now() - prefsEm < VALIDADE_DO_MANUAL) {
      return prefsGuardadas;
    }

    let query = supabase
      .from("preferencias")
      .select("modo, modo_autonomo, categorias");

    if (userId) {
      query = query.eq("user_id", userId);
    }

    const { data, error } = await query.maybeSingle();

    // Tabela nao criada ou linha inexistente: modo manual, o seguro.
    if (error || !data) {
      prefsGuardadas = { modo: "manual", categorias: [] };
    } else {
      prefsGuardadas = {
        // Banco sem o 15_modos ainda: deriva do interruptor antigo.
        modo: data.modo ?? (data.modo_autonomo ? "autonomo" : "manual"),
        categorias: data.categorias ?? [],
      };
    }

    prefsEm = Date.now();
    return prefsGuardadas;
  }

  /* Últimas mensagens só com a direção: é o que o anti-loop precisa. */
  async function ultimasDirecoes(idConversa) {
    const { data } = await supabase
      .from("mensagens")
      .select("direcao")
      .eq("id_conversa", idConversa)
      .order("criado_em", { ascending: false })
      .limit(6);

    return (data ?? []).reverse();
  }

  /*
    Pode sair sem passar por voce?

    'valor' NUNCA, mesmo que apareca na lista — e a ultima barreira antes do
    envio, depois da regra rigida, do redator e da conferencia de numeros.
    Defesa em profundidade: cada camada assume que a anterior falhou.
  */
  async function podeSairSozinho(categoria, confianca = 1) {
    const p = await preferencias();
    return podeAgirSozinho(
      { categoria, confianca },
      { modo: p.modo, categoriasLiberadas: p.categorias }
    );
  }

  /*
    Pede ao cliente o que falta. A mensagem é escrita pelo redator para sair
    no tom do consultor, mas o CONTEÚDO do pedido vem de requisitos.js —
    código, não modelo. Assim o bot nunca pede algo que já tem, nem inventa
    um documento que a operação não usa.
  */
  async function pedirAoCliente({ conversa, nomeCliente, pedido, contexto, porque }) {
    const lembrado = await memoria.ler(conversa.id);

    const texto = await escreverPedido({
      pedido: pedido.texto,
      mensagemCliente: porque,
      nomeCliente: primeiroNome(lembrado?.nome ?? nomeCliente),
      contexto,
      exemplos: await exemplosDaCategoria("documentos"),
      manual: await manualDaOperacao(),
      memoria: memoria.emTexto(lembrado),
    });

    /*
      A IA aqui é enfeite, não estrutura. O QUE pedir vem de
      `requisitos.js`, que é código; o modelo só deixa a frase mais
      natural. Falhou, sai a versão determinística — mesma informação,
      escrita à mão, sem esperar ninguém.
    */
    const mensagem =
      texto ??
      respostas.pedirOQueFalta(pedido, lembrado?.nome ?? nomeCliente) ??
      `Oi! Pra eu continuar, ${pedido.texto}.`;

    await memoria.registrarPergunta(conversa.id, pedido.chaves, mensagem);
    await memoria.registrarAcao(
      conversa.id,
      "ask_customer",
      `falta ${pedido.chaves.join(", ")}`
    );

    const CHAVES_DOCUMENTO_REAL = new Set([
      "contracheque",
      "extrato_margem",
      "documento_foto",
      "comprovante_endereco",
      "dados_bancarios",
    ]);
    const pedeDocumentoReal = (pedido.chaves ?? []).some((c) => CHAVES_DOCUMENTO_REAL.has(c));

    const sozinho = await abrirRascunho({
      idConversa: conversa.id,
      texto: mensagem,
      categoria: pedeDocumentoReal ? "documentos" : "informacao",
    });

    if (pedeDocumentoReal) {
      await marcarEsperandoDocumentos(conversa.id, conversa);
    }

    log.destaque(
      `→ ${sozinho ? "PEDINDO AO CLIENTE" : "rascunho de pedido"}  ` +
        `${nomeCliente ?? ""} · falta ${pedido.chaves.join(", ")}`
    );
  }

  /*
    ==================================================================
    RESPONDER COM O QUE ESTÁ NA LISTA

    A planilha faz aqui o papel que a sua resposta na Fila faz no
    handoff: ela é o DADO, e o modelo só embrulha. Por isso reusa o
    mesmo redator — `escreverComResposta` já sabe copiar número exato
    sem acrescentar nenhum.

    O que sai daqui NUNCA vai sozinho, nem em modo autônomo. O dado é
    real, mas ninguém conferiu se é o dado DAQUELA pessoa: a planilha
    casa por telefone, e telefone trocado vira saldo de um cliente indo
    pro outro. Uma aprovação antes do primeiro número sair custa
    segundos; o contrário custa um cliente.

    Devolve false quando não deu pra escrever com segurança — e aí quem
    chamou manda pra Fila, que é o caminho de sempre.
    ==================================================================
  */
  /*
    ==================================================================
    QUEM PÔS O NÚMERO DECIDE QUEM CONFERE

    Esta função gravava `origem: "lista"` fixo, e isso custava caro: um
    valor que VOCÊ digitou na Fila virava rascunho esperando a sua
    aprovação. A sua, de novo, do mesmo número que você acabou de dar.

    Do lado do cliente isso é silêncio. Ele perguntou "aquele valor" e
    não recebeu nada, porque o produto estava pedindo autorização pra
    repetir o que o dono já tinha autorizado.

    `abrirRascunho` já sabia a diferença e ninguém contava pra ele:

      consultor   você olhou o caso e digitou. Sai sozinho.
      lista       planilha casada por telefone — ninguém conferiu se é o
                  número DESTA pessoa. Sempre espera seu OK.
      ferramenta  veio de sistema, pelo executor. Trata como lista:
                  correto na origem, não conferido pra este cliente.

    Note o que NÃO mudou: a conferência de procedência dos números
    continua acontecendo antes, e um número que não esteja na fonte
    continua sendo barrado. O que mudou é só quem precisa clicar depois.
    ==================================================================
  */
  async function responderComALista({
    conversa,
    nomeCliente,
    pergunta,
    contexto,
    lembrado,
    dados,
    categoria,
    origem = "lista",
  }) {
    const manual = await manualDaOperacao();
    const exemplos = await exemplosDaCategoria(categoria);
    const comecou = Date.now();

    const texto = await escreverComResposta({
      mensagemCliente: pergunta,
      respostaDoConsultor: dados.texto,
      nomeCliente: primeiroNome(lembrado?.nome ?? nomeCliente),
      exemplos,
      manual,
      memoria: memoria.emTexto(lembrado),
    });

    observador.registrar(EVENTOS.ESCREVEU, {
      idConversa: conversa.id,
      ok: !!texto,
      detalhe: `com valores da lista "${dados.de}"`,
      ms: Date.now() - comecou,
    });

    if (!texto) return false;

    /*
      A conferência de procedência com a lista como fonte. Todo número do
      rascunho tem que estar no que a planilha devolveu — e a planilha já
      devolveu tudo com a porcentagem aplicada. Se o modelo escrever o
      valor cheio, ele não bate com nada e o rascunho é recusado.
    */
    const porta = validarAntesDeEnviar(texto, {
      permitirNumeros: true,
      fontesPermitidas: [dados.texto],
      exemplos,
      manual,
      memoria: lembrado,
      nomeCliente: primeiroNome(lembrado?.nome ?? nomeCliente),
      contextoDaConversa: contexto,
      mensagemCliente: pergunta,
    });

    observador.registrar(EVENTOS.VALIDOU, {
      idConversa: conversa.id,
      ok: porta.ok,
      detalhe: porta.ok ? "aprovada (valores da lista)" : `${porta.codigo}: ${porta.motivo}`,
    });

    if (!porta.ok) {
      log.alerta(`Barrei o texto da lista (${porta.motivo}). Vai pra Fila.`);
      return false;
    }

    const sozinho = await abrirRascunho({
      idConversa: conversa.id,
      texto,
      categoria,
      origem,
    });

    log.destaque(
      sozinho
        ? `→ RESPONDENDO  ${nomeCliente ?? ""} · com o número que ${dados.de} passou`
        : `→ RASCUNHO  ${nomeCliente ?? ""} · valores de "${dados.de}" · esperando seu OK`
    );
    return true;
  }

  /*
    ==================================================================
    O CLIENTE NUNCA FICA NO SILÊNCIO

    Antes, quando a IA falhava, a conversa ia pra Fila e pronto: o
    cliente mandou uma pergunta e não recebia NADA até o consultor abrir
    o painel. Do lado dele, isso é indistinguível de ter sido ignorado —
    e é o que faz procurar outro consultor.

    Agora todo caminho que termina em Fila manda antes um aviso curto.
    Ele não responde a pergunta, não promete valor, não promete prazo:
    diz que a mensagem chegou e que alguém vai olhar. Que é a verdade.

    Sai em QUALQUER modo, inclusive manual, pela mesma razão que o
    follow-up sai: texto fixo, escrito à mão, sem número, sem IA no
    meio. Um aviso que espera aprovação não é aviso — quando o consultor
    aprovar, o cliente já foi embora.

    Uma vez por conversa por vez: se ele já está esperando, não precisa
    ouvir de novo a cada mensagem que manda.
  */
  async function avisarQueVaiVerificar({ conversa, nomeCliente, lembrado }) {
    /*
      Quantos avisos já saíram nesta conversa. `vouVerificar` usa isso
      como índice, então o segundo aviso nunca é igual ao primeiro — e
      depois do terceiro ele devolve null e nenhum aviso sai.

      Isto veio de conversa real: três "vou dar uma olhada" idênticos, e
      o cliente respondendo "mas você só fala isso?".
    */
    const { data: anteriores } = await supabase
      .from("rascunhos")
      .select("texto_sugerido")
      .eq("id_conversa", conversa.id)
      .order("criado_em", { ascending: false })
      .limit(10);

    const jaAvisei = (anteriores ?? []).filter((r) =>
      respostas.ehAvisoDeQueVaiVerificar(originalDe(conversa.id, r.texto_sugerido))
    ).length;

    const texto = respostas.conferido(
      respostas.vouVerificar(lembrado?.nome ?? nomeCliente, jaAvisei)
    );

    if (!texto) {
      log.info("   já avisei o suficiente; o caso está na Fila, não repito.");
      return false;
    }

    const redacao = await redacaoPermitida?.redigir({ plano: { finalidade: "verificacao" }, textoOriginal: texto });
    const { error } = await supabase.from("rascunhos").insert({
      user_id: userId,
      id_conversa: conversa.id,
      texto_sugerido: redacao?.texto ?? texto,
      categoria: "saudacao",
      status: "aprovado",
      // Não é exemplo do jeito dele de falar: é texto meu, fixo.
      automatico: true,
      origem: "bot",
    });

    if (error) {
      log.erro(`Não consegui avisar o cliente: ${error.message}`);
      return false;
    }
    if (redacao) redacaoPermitida.registrar(conversa.id, texto, redacao);

    observador.registrar(EVENTOS.ENVIADA, {
      idConversa: conversa.id,
      detalhe: "aviso de que vai verificar (fallback)",
    });

    return true;
  }

  /*
    Manda pra Fila SEMPRE avisando o cliente antes.

    Todo `solicitar_intervencao` do orquestrador passa por aqui. É o
    único jeito de garantir que não sobre um caminho em que a conversa
    congela em silêncio — se fosse opcional, o próximo caminho novo
    esqueceria.
  */
  async function mandarProConsultor({
    ciclo,
    conversa,
    nomeCliente,
    lembrado,
    pergunta,
    motivo,
    categoria,
    avisar = true,
  }) {
    const chamada = await ciclo.usar("solicitar_intervencao", {
      id_conversa: conversa.id,
      pergunta,
      motivo,
      categoria: categoria ?? "outro",
    });

    if (chamada?.ok) {
      conversa.estagio = "aguardando_voce";
    }

    /*
      ==================================================================
      O AVISO NÃO SAI NA HORA. SAI SE VOCÊ DEMORAR.

      Saía junto com a ida pra Fila, sempre. Numa conversa real isso
      virou isto, três vezes seguidas:

        23:32  bot     Vou confirmar isso certinho e já te retorno.
        23:32  bot     Me manda uma foto do seu documento...

      Duas mensagens do bot, com quinze segundos entre elas. Você tinha
      respondido a Fila em 14 segundos — e o cliente viu alguém anunciar
      que ia verificar e responder logo em seguida. Ninguém faz isso.
      Quem responde em quinze segundos só responde.

      O aviso existe pra um problema real: o cliente esperando em
      silêncio. Mas isso só é problema quando a espera é longa. Agora ele
      fica com a varredura da escuta, que o manda depois de
      `DEMORA_QUE_MERECE_AVISO` — e se você responder antes, o cliente
      recebe só a resposta.

      A pendência continua sendo criada na hora. O que mudou é quando o
      cliente ouve falar dela.
      ==================================================================
    */
    if (avisar && chamada.ok && chamada.dados?.id) {
      log.info("   na Fila. Aviso o cliente se você demorar.");
    }

    return chamada;
  }

  /*
    Você demorou nesta pendência? Então avisa o cliente — uma vez só.

    Chamada pela escuta, não pelo fluxo: quem sabe que o tempo passou é
    quem varre, não quem atendeu a mensagem.
  */
  async function avisarSeVoceDemorou({ idConversa }) {
    const { data: conversa } = await supabase
      .from("conversas")
      .select("id, nome")
      .eq("id", idConversa)
      .maybeSingle();

    if (!conversa) return false;

    const lembrado = await memoria.ler(idConversa);
    return await avisarQueVaiVerificar({ conversa, nomeCliente: conversa.nome, lembrado });
  }

  /*
    ==================================================================
    RESPONDER O QUE ELE ESTÁ REFERENCIANDO

    Devolve true quando resolveu — e aí o fluxo normal nem roda.

    Três caminhos, e nenhum deles é "recomeçar a investigação":

    1. Ele aponta pra simulação e eu TENHO o número → responde com ele.
       O número vem do estado, gravado com procedência, e o validador
       confere contra essa mesma fonte. Não é o modelo lembrando: é o
       banco de dados devolvendo o que VOCÊ disse.

    2. Ele aponta pra algo que eu NÃO tenho → pergunta só o que amarra a
       referência. Uma pergunta, sem número.

    3. Ele diz que já informou, e eu tenho o que ele diz → confirma em
       voz alta e segue. É o oposto de perguntar de novo.
    ==================================================================
  */
  async function responderReferencia({
    conversa,
    nomeCliente,
    lembrado,
    referencia,
    pergunta,
    contexto,
    ciclo,
  }) {
    const nome = lembrado?.nome ?? nomeCliente;

    /* ---- Aponta pro número: "aquele valor", "você já me disse o valor" ---- */
    if (referencia.alvo === "simulacao" || referencia.alvo === "valor_ja_dito") {
      if (!referencia.tenho) {
        /*
          Não tenho número de fonte confiável. Três coisas que NÃO faço:
          inventar, estimar, ou devolver a pergunta pro cliente.

          O que sai é o reconhecimento — "vou confirmar" — e ele sai
          SOZINHO, em qualquer modo. É texto fixo escrito à mão, sem
          número e sem IA no meio; um reconhecimento que espera aprovação
          não é reconhecimento, é o mesmo silêncio de antes.

          Em paralelo o caso vai pra Fila, que é onde o número existe.
        */
        const reconhece = respostas.conferido(comoResponderSemTer(referencia));

        if (reconhece) {
          await abrirRascunho({
            idConversa: conversa.id,
            texto: comNomeNaFrente(nome, reconhece),
            /*
              Categoria "saudacao", não "valor", e a diferença é o que a
              frase É: ela não carrega número nenhum e nunca vai carregar
              — é a admissão de que o número está sendo buscado. Marcá-la
              como "valor" a prendia atrás da barreira financeira e o
              cliente ficava sem resposta justamente no caso em que o
              agente não tem nada a dizer.

              O guarda de dinheiro roda em cima dela do mesmo jeito, logo
              acima, no `conferido()`.
            */
            categoria: "saudacao",
          });
        }

        await mandarProConsultor({
          ciclo,
          conversa,
          nomeCliente,
          lembrado,
          pergunta,
          motivo: referencia.expirada
            ? "simulação expirada; cliente perguntou se ainda vale e precisa de atualização do consultor"
            : referencia.alvo === "valor_ja_dito"
              ? "ele diz que eu já passei o valor e eu não tenho o número"
              : "ele cobrou o valor da simulação e eu não tenho o número",
          categoria: "valor",
          // Já reconheci; dois avisos seguidos é ruído.
          avisar: !reconhece,
        });

        log.destaque(
          `→ FILA  ${nomeCliente ?? ""} · ${referencia.porque ?? "não tenho o número"}, e ele é seu`
        );
        return true;
      }

      /*
        Tenho. O número sai do ESTADO, não do modelo — e a fonte que o
        validador vai conferir é exatamente ele.
      */
      const s = referencia.simulacao;

      /*
        Mas já contei? Então confirmo, não repito.

        Ele acabou de ler o número. Mandar de novo, palavra por palavra,
        é o que fazia o produto parecer máquina — ainda mais quando a
        mensagem dele é justamente "você já me disse". Um consultor
        responde "isso mesmo, é essa que te passei" e segue.

        Sem número nesta frase de propósito: ele já tem o número. O que
        falta é a confirmação de que os dois falam da mesma coisa.
      */
      const falado = await oQueJaFalei(conversa.id);

      if (jaFoiDito(s, falado.tudo)) {
        /*
          `jaTeFalei` devolve null quando acabam as variantes — sinal de
          que já confirmei duas vezes e ele continua voltando ao mesmo
          ponto. Aí o problema não é o número: é a conversa travada, e
          quem destrava é você. Caindo fora do `if`, segue pro caminho
          normal, que termina em Fila com aviso.
        */
        const texto = respostas.conferido(respostas.jaTeFalei(nome, falado.confirmacoes));

        if (texto) {
          const sozinho = await abrirRascunho({
            idConversa: conversa.id,
            texto,
            /*
              Não é categoria "valor": a frase não carrega número e nunca
              vai carregar. Marcar como "valor" a prenderia atrás da
              barreira financeira e o cliente ficaria sem resposta no
              caso em que o agente não tem nada de novo a dizer.
            */
            categoria: "acompanhamento",
          });

          log.destaque(
            `→ ${sozinho ? "RESPONDENDO" : "rascunho"}  ${nomeCliente ?? ""} · já tinha passado esse número`
          );
          return true;
        }
      }
      const comoTexto = [
        s.valor ? `valor ${s.valor}` : null,
        s.parcela ? `parcela ${s.parcela}` : null,
        s.taxa ? `taxa ${s.taxa}` : null,
      ]
        .filter(Boolean)
        .join(", ");

      const respondeu = await responderComALista({
        conversa,
        nomeCliente,
        pergunta,
        contexto,
        lembrado,
        dados: { texto: comoTexto, de: comoChamarAFonte(s.de) },
        categoria: "valor",
        /*
          A procedência viaja junto. Número que VOCÊ deu sai sozinho —
          você já conferiu quando digitou. Número de lista ou de
          ferramenta continua esperando seu OK, porque ninguém confirmou
          que aquela linha é desta pessoa.
        */
        origem: s.de === "consultor" ? "consultor" : "lista",
      });

      if (respondeu) return true;

      // Não deu pra escrever com segurança: segue o caminho normal.
      return false;
    }

    /*
      ---- Ele contesta o pedido: "mas você nem pediu isso" ----

      Isto é correção, não pergunta. O bot pediu documento numa etapa em
      que documento não era o assunto, e ele reclamou — com razão.

      Repetir o pedido aqui é a pior resposta possível: confirma que
      ninguém está lendo. Recuar custa uma frase.
    */
    if (referencia.alvo === "contesta_pedido") {
      const texto = respostas.conferido(respostas.meAdiantei(nome, Date.now()));
      if (!texto) return false;

      /*
        Recuar de verdade significa parar de pedir. O contador de pedidos
        volta ao ponto em que ele estava, senão o próximo pedido sai igual
        e a desculpa não valeu nada.
      */
      await memoria.mudarEtapaComercial(conversa.id, "interesse", null);

      const sozinho = await abrirRascunho({
        idConversa: conversa.id,
        texto,
        categoria: "saudacao",
      });

      log.info(
        `→ ${sozinho ? "RESPONDENDO" : "rascunho"}  ${nomeCliente ?? ""} · recuei, ele tinha razão`
      );
      return true;
    }

    /* ---- Ele diz que já informou ---- */
    if (referencia.alvo === "ja_informado") {
      if (!referencia.tenho) return false;

      /*
        Ele tem razão: eu tenho o que ele diz ter dado. Confirmar em voz
        alta é o que faz a memória valer pra ele — e é o oposto exato de
        perguntar de novo.
      */
      const sabidos = referencia.jaSei
        .filter((s) => s.campo !== "simulacao")
        .map((s) => rotuloDoQueSei(s))
        .filter(Boolean);

      if (sabidos.length === 0) return false;

      const texto = respostas.conferido(
        comNomeNaFrente(
          nome,
          `isso mesmo, já tenho aqui: ${juntar(sabidos)}. Deixa eu seguir daqui.`
        )
      );

      if (!texto) return false;

      const sozinho = await abrirRascunho({
        idConversa: conversa.id,
        texto,
        categoria: "saudacao",
      });

      log.info(
        `→ ${sozinho ? "RESPONDENDO" : "rascunho"}  ${nomeCliente ?? ""} · confirmei o que já sei`
      );
      return true;
    }

    /* ---- Aponta pro contrato ---- */
    if (referencia.alvo === "contrato" && referencia.tenho) {
      // Sei o banco. Não é motivo pra responder sozinho, mas é motivo
      // pra NÃO perguntar qual é — e disso o `tirarOQueJaSei` cuida.
      return false;
    }

    /* ---- Ele diz que já mandou documento ---- */
    if (referencia.alvo === "documento_enviado") {
      const confSim = valorConfiavel(lembrado);
      if (!confSim.tem) {
        log.info(
          `[Documentos] Cliente informou envio de documento, mas simulação não é confiável (${confSim.porque}). Encaminhando para consultor.`
        );
        await mandarProConsultor({
          ciclo,
          conversa,
          nomeCliente: nome,
          lembrado,
          pergunta: `Cliente informou envio de documento ("${texto}"), mas não há simulação vigente registrada no sistema.`,
          motivo: "documento_sem_simulacao_vigente",
          categoria: "documentos",
        });
        return true;
      }

      if (!referencia.tenho) {
        const amarra = respostas.conferido(comoResponderSemTer(referencia));
        if (!amarra) return false;

        await abrirRascunho({
          idConversa: conversa.id,
          texto: comNomeNaFrente(nome, amarra),
          categoria: "documentos",
        });
        return true;
      }

      const textoDoc = respostas.conferido(
        respostas.documentoRecebido(nome, queFalta(lembrado, { para: "fechar" }))
      );
      if (!textoDoc) return false;

      await abrirRascunho({ idConversa: conversa.id, texto: textoDoc, categoria: "documentos" });
      return true;
    }

    return false;
  }

  function comNomeNaFrente(nome, frase) {
    const curto = primeiroNome(nome);
    if (!curto) return frase.charAt(0).toUpperCase() + frase.slice(1);
    return `${curto}, ${frase.charAt(0).toLowerCase()}${frase.slice(1)}`;
  }

  function juntar(lista) {
    if (lista.length === 1) return lista[0];
    return `${lista.slice(0, -1).join(", ")} e ${lista.at(-1)}`;
  }

  const COMO_DIZER = {
    convenio: { inss: "que você é do INSS", servidor: "que você é servidor", militar: "que você é militar" },
  };

  function rotuloDoQueSei({ campo, valor }) {
    if (campo === "convenio") return COMO_DIZER.convenio[valor] ?? null;
    if (campo === "banco") return `seu contrato no ${valor}`;
    if (campo === "nome") return null;
    if (campo === "objetivo") return null;
    return REQUISITOS[campo] ? `seu ${REQUISITOS[campo].rotulo}` : null;
  }

  async function abrirRascunho({
    idConversa,
    texto,
    categoria,
    idPendencia = null,
    origem = "bot",
    confianca = 1,
    planoRedacao = null,
  }) {
    /*
      Três procedências, três regras — e a diferença entre elas é quem já
      olhou aquele dado:

        'consultor'  você respondeu na Fila. Sai sem segunda aprovação:
                     você já aprovou quando respondeu, e pedir duas
                     confirmações pro mesmo dado é o atrito que faz largar
                     a ferramenta.

        'lista'      o número é real, mas ninguém conferiu se é o número
                     DAQUELA pessoa — a planilha casa por telefone. Sempre
                     espera seu OK, em qualquer modo.

        'bot'        depende do modo e da categoria.
    */
    // Deduplicação estrita de rascunhos para a mesma conversa
    let queryRascunhos = supabase
      .from("rascunhos")
      .select("id, texto_sugerido")
      .eq("id_conversa", idConversa);
    if (typeof queryRascunhos?.in === "function") {
      queryRascunhos = queryRascunhos.in("status", ["pendente", "aprovado"]);
    }
    const { data: rascunhosNaFila } = await queryRascunhos;

    if (rascunhosNaFila?.some((r) => originalDe(idConversa, r.texto_sugerido)?.trim() === texto.trim())) {
      log.info(`[Rascunho] Texto idêntico já enfileirado para conversa ${idConversa}; suprimindo duplicata.`);
      return false;
    }

    // Deduplicação contra a última mensagem enviada nesta conversa
    let ultimasEnviadas = null;
    try {
      let qUltimas = supabase
        .from("mensagens")
        .select("texto")
        .eq("id_conversa", idConversa);
      if (typeof qUltimas?.eq === "function") {
        qUltimas = qUltimas.eq("direcao", "enviada");
      }
      if (typeof qUltimas?.order === "function") {
        qUltimas = qUltimas.order("criado_em", { ascending: false });
      }
      if (typeof qUltimas?.limit === "function") {
        qUltimas = qUltimas.limit(1);
      }
      const res = await qUltimas;
      ultimasEnviadas = res?.data;
    } catch {}

    if (ultimasEnviadas?.[0]?.texto && originalDe(idConversa, ultimasEnviadas[0].texto).trim() === texto.trim()) {
      log.info(`[Rascunho] Texto idêntico acabou de ser enviado para conversa ${idConversa}; suprimindo repetição.`);
      return false;
    }

    const automatico =
      origem === "consultor"
        ? true
        : origem === "lista"
          ? false
          : await podeSairSozinho(categoria, confianca);

    const redacao = automatico && origem === "bot" && planoRedacao
      ? await redacaoPermitida?.redigir({ plano: planoRedacao, textoOriginal: texto })
      : null;
    const textoFinal = redacao?.texto ?? texto;
    if (textoFinal !== texto && (ultimasEnviadas?.[0]?.texto?.trim() === textoFinal.trim() ||
        rascunhosNaFila?.some((r) => r.texto_sugerido?.trim() === textoFinal.trim()))) return false;

    const { error } = await supabase.from("rascunhos").insert({
      user_id: userId,
      id_conversa: idConversa,
      texto_sugerido: textoFinal,
      categoria,
      id_pendencia: idPendencia,
      // Aprovado de saida: a escuta pega e envia no proximo ciclo.
      status: automatico ? "aprovado" : "pendente",
      // "automatico" = saiu sem ninguem ler. Resposta do consultor sai
      // sozinha mas NAO e automatica: ele leu o caso e deu o dado. Por isso
      // ela vira exemplo em "Meu jeito" e a do bot nao.
      automatico: automatico && origem === "bot",
      origem,
    });

    if (error) throw new Error(`abrir rascunho: ${error.message}`);
    if (redacao) redacaoPermitida.registrar(idConversa, texto, redacao);
    await mudarEstagio(idConversa, "rascunho_pronto");
    return automatico;
  }

  /*
    As ferramentas do agente. Elas recebem tudo que precisam por aqui —
    nenhuma delas conhece o Supabase por conta própria, e é isso que faz
    cada uma ser testável com um banco de mentira.
  */
  const executor = criarExecutor({
    supabase,
    userId,
    memoria,
    abrirPendencia,
    contextoDaConversa,
    observador,
    lista,
  });

  return {
    memoria,
    executor,
    travas,
    observador,
    lista,
    analisarContextoComercial,
    escolherEstrategiaComercial,

    /* Grava a mensagem crua. Vale pros dois lados da conversa. */
    async registrar({ idConexao, idChat, idMensagem, telefone, nome, texto, direcao, timestamp }) {
      const conversa = await garantirConversa({
        idConexao,
        idChat,
        telefone,
        nome,
        ultimaMensagem: texto,
        direcao,
      });

      conversa.ultimaMensagemTimestamp = timestamp
        ? typeof timestamp === "number" && timestamp < 10000000000
          ? timestamp * 1000
          : timestamp
        : Date.now();

      const { error } = await supabase.from("mensagens").insert({
        user_id: userId,
        id_conversa: conversa.id,
        id_whatsapp: idMensagem ?? null,
        direcao,
        texto,
      });

      /*
        23505 = o indice unico em id_whatsapp barrou. O WhatsApp reentrega
        evento — reconexao, aba recarregada, sincronia do celular — e sem
        isto o bot responderia duas vezes a mesma pergunta. Quem chamou ve
        `jaVista` e para aqui.
      */
      if (error?.code === "23505") {
        log.info("Mensagem repetida do WhatsApp; ignorei.");
        return { ...conversa, jaVista: true };
      }

      if (error) throw new Error(`salvar mensagem: ${error.message}`);

      /*
        Cliente falou: o relogio do follow-up zera e as cobrancas anteriores
        sao perdoadas. Quem respondeu nao esta sumido, mesmo que tenha
        demorado tres dias.
      */
      if (direcao === "recebida") {
        const agoraIso = new Date().toISOString();
        const mudanca = {
          ultima_recebida_em: agoraIso,
          followups_enviados: 0,
        };
        if (conversa.etapa === "novo") mudanca.etapa = "conversando";

        await supabase.from("conversas").update(mudanca).eq("id", conversa.id);
        Object.assign(conversa, mudanca);

        // Cliente respondeu: cancela automaticamente solicitações de follow-up que estavam aguardando
        try {
          await supabase
            .from("solicitacoes_followup")
            .update({
              status: "cancelada",
              rejeicao_motivo: "Cliente respondeu antes do envio",
              atualizado_em: agoraIso,
            })
            .eq("id_conversa", conversa.id)
            .in("status", ["pendente", "aprovada"]);
        } catch {
          // Tabela pode não existir em testes unitários offline isolados; ignora suavemente
        }
      }

      /*
        ================================================================
        O BOT APRENDE COM AS PRÓPRIAS MENSAGENS

        A abordagem diz "Oi Ademar, seu contrato Santander…". Isso é nome
        e banco, ditos na conversa, e se perdiam inteiros — duas mensagens
        depois o bot perguntava o banco que ele mesmo tinha citado.

        A informação não passa a existir porque o cliente a repetiu.
        ================================================================
      */
      if (direcao === "enviada" && ehAbordagem(texto)) {
        await memoria.garantir(conversa.id);
        await memoria.aprenderDaAbordagem(conversa.id, texto);
      }

      return conversa;
    },

    /*
      Chegou arquivo. Nao classifica: foto de contracheque nao tem texto pra
      classificar, e o que importa aqui e avisar o consultor de que a bola
      voltou pra ele.
    */
    async marcarDocumentoRecebido(conversa, metadados = {}) {
      if (verificarBloqueioPiloto(conversa?.telefone, "recebimento de documento").bloqueado) {
        return;
      }

      const temMetadadosInteligentes =
        metadados &&
        typeof metadados === "object" &&
        (metadados.chave ||
          metadados.contemPrintTelaInicial === true ||
          metadados.correspondeAoSolicitado === false ||
          metadados.legivel === false ||
          metadados.validarChecklist === true);

      if (temMetadadosInteligentes && !conversa.opt_out && conversa.so_voce !== true) {
        const lembradoDoc = await memoria.garantir(conversa.id);
        const chaveDoc = metadados.chave || "extrato_margem";
        const avaliacaoDoc = avaliarDocumentoRecebido({
          chave: chaveDoc,
          convenio: lembradoDoc?.convenio || "padrao",
          nomeCliente: lembradoDoc?.nome ?? conversa.nome,
          legivel: metadados.legivel !== false,
          correspondeAoSolicitado: metadados.correspondeAoSolicitado !== false,
          contemPrintTelaInicial: metadados.contemPrintTelaInicial === true,
        });

        const coletadoAtual = { ...(lembradoDoc?.coletado ?? {}) };
        coletadoAtual[chaveDoc] = {
          ...(coletadoAtual[chaveDoc] ?? {}),
          confirmado: avaliacaoDoc.status === STATUS_DOCUMENTO.VALIDADO,
          recebido: true,
          status: avaliacaoDoc.status,
          motivo: avaliacaoDoc.motivo,
          atualizado_em: new Date().toISOString(),
        };
        await supabase
          .from("memoria")
          .update({ coletado: coletadoAtual, atualizado_em: new Date().toISOString() })
          .eq("id_conversa", conversa.id);

        const memAtualizada = { ...(lembradoDoc ?? {}), coletado: coletadoAtual };
        const checklist = criarChecklistDinamica({
          convenio: memAtualizada?.convenio || "padrao",
          operacao: memAtualizada?.operacao || "refinanciamento",
          memoria: memAtualizada,
        });
        const faltam = documentosPendentes(checklist);

        let textoDoc = avaliacaoDoc.mensagem;
        if (avaliacaoDoc.status === STATUS_DOCUMENTO.VALIDADO) {
          if (faltam.length > 0) {
            const proximo = faltam[0];
            textoDoc = `${avaliacaoDoc.mensagem} Agora só falta ${proximo.rotulo} pra seguirmos. Se tiver dificuldade, me chama que te ajudo!`;
          } else {
            textoDoc = `${avaliacaoDoc.mensagem} Chegou tudo que precisávamos — vou encaminhar pra conferência final com o gerente e te mantenho informado de tudo.`;
          }
        }

        await abrirRascunho({
          idConversa: conversa.id,
          texto: textoDoc,
          categoria: "documentos",
          origem: "bot",
        });

        if (avaliacaoDoc.precisaConsultor || (avaliacaoDoc.status === STATUS_DOCUMENTO.VALIDADO && faltam.length === 0)) {
          await supabase
            .from("conversas")
            .update({
              etapa: faltam.length === 0 && avaliacaoDoc.status === STATUS_DOCUMENTO.VALIDADO ? "documentos_recebidos" : conversa.etapa,
              estagio: "aguardando_bot",
              so_voce: false,
              atualizado_em: new Date().toISOString(),
            })
            .eq("id", conversa.id);
          if (faltam.length === 0 && avaliacaoDoc.status === STATUS_DOCUMENTO.VALIDADO) {
            conversa.etapa = "documentos_recebidos";
          }
          if (avaliacaoDoc.precisaConsultor) {
            await abrirPendencia({
              idConversa: conversa.id,
              pergunta: `[DOCUMENTO ILEGÍVEL] Cliente enviou ${chaveDoc} que não pôde ser validado automaticamente.`,
              contexto: null,
              categoria: "documentos",
              motivo: avaliacaoDoc.motivo,
              memoria: memAtualizada,
            });
          }
        }
        return avaliacaoDoc;
      }

      const temPendencia = await jaTemPendenciaAberta(conversa.id);
      const jaComHumano =
        conversa.so_voce === true ||
        conversa.etapa === "aguardando_consultor" ||
        conversa.etapa === "aguardando_voce" ||
        conversa.estagio === "aguardando_voce" ||
        conversa.estagio === "aguardando_consultor" ||
        temPendencia;

      if (jaComHumano) {
        await memoria.confirmarPeloUltimoPedido(conversa.id);
        await supabase
          .from("conversas")
          .update({
            so_voce: true,
            etapa: "documentos_recebidos",
            estagio: "aguardando_consultor",
            atualizado_em: new Date().toISOString(),
          })
          .eq("id", conversa.id);
        conversa.so_voce = true;
        conversa.etapa = "documentos_recebidos";
        conversa.estagio = "aguardando_consultor";
        log.info(
          `[Documento] ${conversa.nome ?? conversa.telefone} enviou arquivo enquanto a conversa já estava com o consultor; atualizei para documentos_recebidos sob controle humano.`
        );
        return;
      }

      const ciclo = executor.novoCiclo({ idConversa: conversa.id, quem: "documento" });

      /*
        Passa pela ferramenta em vez de escrever direto: assim chegar
        arquivo duas vezes (o WhatsApp reentrega evento) não marca duas
        vezes, e o que aconteceu fica registrado como qualquer outra ação.
      */
      const r = await ciclo.usar("registrar_documento_recebido", {
        id_conversa: conversa.id,
      });

      if (!r.ok) {
        log.erro(`Não consegui registrar o documento: ${r.erro}`);
        observador.registrar(EVENTOS.ERRO, {
          idConversa: conversa.id,
          ok: false,
          detalhe: `documento não registrado: ${r.erro}`,
        });
        return;
      }

      observador.registrar(EVENTOS.FUNIL, {
        idConversa: conversa.id,
        detalhe: "documentos recebidos",
      });

      conversa.etapa = "documentos_recebidos";

      /*
        Diretriz de Persuasão / Fechamento:
        Assim que o cliente enviar as fotos, responda de forma natural:
        "Beleza, recebi aqui. Vou validar com o gerente agora e já te aviso."
        APÓS ESSA MENSAGEM, VOCÊ PARA DE FALAR. O Ryan assume.
      */
      const textoFinal = respostas.documentoRecebido(conversa.nome, []);
      if (textoFinal) {
        await abrirRascunho({
          idConversa: conversa.id,
          texto: textoFinal,
          categoria: "documentos",
          origem: "consultor",
        });
      }

      await supabase
        .from("conversas")
        .update({
          etapa: "documentos_recebidos",
          estagio: "aguardando_consultor",
          so_voce: true,
          atualizado_em: new Date().toISOString(),
        })
        .eq("id", conversa.id);

      conversa.estagio = "aguardando_consultor";
      conversa.so_voce = true;

      // Integração com Dossiê Inteligente de Pagamento
      try {
        const { data: opExistente } = await supabase
          .from("operacoes_pagamento")
          .select("id, codigo_operacao")
          .eq("id_conversa", conversa.id)
          .maybeSingle();

        if (!opExistente) {
          const cod = gerarCodigoOperacao();
          await supabase.from("operacoes_pagamento").insert({
            user_id: userId,
            id_conversa: conversa.id,
            codigo_operacao: cod,
            status: "em_coleta",
          });
          log.destaque(`[Dossiê ${cod}] Nova operação de pagamento criada para ${conversa.nome ?? conversa.telefone}`);
        }
      } catch {
        // Tabela pode não estar provisionada em ambiente de teste mock
      }
    },

    marcarEsperandoDocumentos,
    memoria,

    /*
      O cerebro da Fase 3. Roda depois de gravar uma mensagem RECEBIDA.

      Ordem: congelada? -> classifica -> ou abre pendencia, ou escreve rascunho.
      Todo caminho de erro cai na fila. Nenhum caminho manda mensagem sozinho.
    */
    /*
      ====================================================================
      O ORQUESTRADOR

      Antes isto era uma escada de if/else. Agora tem três tempos separados:

        1. montar o retrato   — estado, memória, classificação, histórico
        2. decidir            — agente/decidir.js, função pura, testada
        3. executar           — só depois de o validador aprovar

      Separar importa porque a decisão passou a ser testável sem WhatsApp,
      sem banco e sem IA: 19 testes cobrem os caminhos, incluindo os que
      quase nunca acontecem em produção e por isso ninguém descobre a tempo.
      ====================================================================
    */
    async processarRecebida(conversa, texto, nomeCliente) {
      /*
        Tudo daqui pra baixo roda com a conversa travada. É o que impede
        duas mensagens do mesmo cliente de virarem duas respostas — e é
        por conversa, então o cliente A travado não segura o cliente B.
      */
      return travas.naVezDe(conversa.id, () =>
        this.decidirEExecutar(conversa, texto, nomeCliente)
      );
    },

    async decidirEExecutar(conversa, texto, nomeCliente) {
      /* ---- 1. retrato ---- */

      const textoNormalizado = (texto || "").toLowerCase().trim();
      const temNegacaoNaMensagem = /\b(?:n[aã]o|jamais|nunca|nem|sem)\b/i.test(textoNormalizado);

      // Padrão restrito de retomada explícita (rejeita frases negadas como "Não quero ver oferta de novo")
      const querRetomarExplicito =
        !temNegacaoNaMensagem &&
        /\b(?:quer[oa]\s+(?:faz(?:er)?|ver|simula|propost|atend|retom|volt|continuar)|wuero|volte?i(?:\s+a\s+ter\s+interesse)?|faz(?:er)?\s+dnv|de\s+novo|vamos\s+fazer|pode\s+fazer|bora\s+fazer|mudei\s+de\s+ideia|quero\s+sim)\b/i.test(
          textoNormalizado
        );

      // 0. Marco Temporal de Ativação: mensagens anteriores à ativação não acionam IA retroativamente
      const checagemTemporal = validarLimiteTemporalMensagem(
        conversa.ultimaMensagemTimestamp ?? Date.now()
      );
      if (!checagemTemporal.permitido) {
        log.info(
          `[Marco Temporal] Mensagem de ${conversa.telefone} ignorada pela governança: ${checagemTemporal.motivo}`
        );
        return;
      }

      // 0a. Detecção de PEDIDO EXPLÍCITO DE DESCADASTRAMENTO (LGPD) — processado ANTES do bloqueio de piloto!
      const temNegacaoDescadastro =
        /\b(?:n[aã]o|nunca|jamais)\s+(?:quero|vou|posso|precisa(?:\s+de)?|pedi|solicitei|autorizei)\s+(?:para\s+)?(?:me\s+)?(?:descadastr\w*|sair(?:\s+da\s+lista)?|cancelar\s+(?:o\s+)?(?:cadastro|contato|mensagens?))\b/i.test(textoNormalizado) ||
        /\b(?:quero|desejo|gostaria\s+de)\s+continuar\s+recebendo\b/i.test(textoNormalizado) ||
        /\bn[aã]o\s+quero\s+me\s+descadastr\w*\b/i.test(textoNormalizado) ||
        /\bsem\s+(?:descadastr\w*|sair(?:\s+da\s+lista)?)\b/i.test(textoNormalizado) ||
        /\bn[aã]o\s+(?:o\s+)?(?:meu\s+)?cadastro\b/i.test(textoNormalizado);

      const ehDuvidaOuCitacaoDescadastro =
        /\b(?:op[cç][aã]o|bot[aã]o|fun[cç][aã]o|termo|palavra|escreveram|mandaram|disseram|citou|citam|veio)\b.{0,30}\bdescadastr\w*\b/i.test(textoNormalizado) ||
        /\bdescadastr\w*\b.{0,30}\bcomo\s+exemplo\b/i.test(textoNormalizado) ||
        /["“'][^"“”']*descadastr[^"“”']*["”']/i.test(texto) ||
        /\bdescadastr\w*[,\s]+(?:o\s+que\s+(?:significa|[eé])|para\s+que\s+serve)\b/i.test(textoNormalizado) ||
        /\bo\s+que\s+(?:significa|[eé])\s+(?:esse\s+|a\s+op[cç][aã]o\s+)?descadastr\w*\b/i.test(textoNormalizado);

      const ehCancelamentoDeContratoOuDuvida =
        /\b(?:cancelar|cancelamento)\s+(?:d[oe]\s+|a\s+|o\s+)?(?:empr[eé]stimo|contrato|proposta|simula[cç][aã]o|opera[cç][aã]o|portabilidade|refin)\b/i.test(textoNormalizado) ||
        /\b(?:como|onde|qual|posso|consigo|tem\s+como)\s+(?:eu\s+)?(?:fa[cç]o\s+pra\s+)?cancelar\b/i.test(textoNormalizado);

      const temPedidoDescadastroExplicito =
        /\b(?:descadastr(?:ar|e|em|a|ou|amento|o)|desinscrev(?:er|a|am|o))\b/i.test(textoNormalizado) ||
        /\bn[aã]o\s+(?:me\s+)?(?:mande|manda|chame|chama|envie|envia)\s+mais\s+(?:mensagens?|msgs?|zaps?)\b/i.test(textoNormalizado) ||
        /\bn[aã]o\s+quero\s+(?:mais\s+)?(?:receber\s+)?(?:mensagens?|msgs?|zaps?|contato)\b/i.test(textoNormalizado) ||
        /\b(?:tire|tira|tirem|tirar|remover?|remova|removam)\s+(?:(?:o\s+)?(?:meu\s+)?(?:n[uú]mero|contato|telefone|zap)|da\s+(?:base|lista|cadastro|sistema))\b/i.test(textoNormalizado);

      const regexDescadastroEstrito =
        /^(?:pare|para|parar|sair|descadastrar|descadastre|descadastrem|stop)[.!?]*$|\b(?:(?:favor\s+)?(?:pare|para|parar|parem)\s+de\s+(?:me\s+)?(?:mandar|enviar|chamar|ligar|procurar|contatar|incomodar|perturbar)|(?:pare|para|parar|parem)\s+de\s+(?:mandar|enviar)\s+(?:msg|msgs|mensagem|mensagens|zap)|n[aã]o\s+me\s+(?:mande|manda|chame|chama|envie|envia|procure|procura|ligue|liga|contate|contata|incomode|incomoda|perturbe|perturba)(?:\s+mais)?|n[aã]o\s+autorizo\s+(?:que\s+(?:usem|utilizem)\s+)?(?:meu\s+)?(?:telefone|n[uú]mero|contato)|remover?\s+(?:o\s+)?(?:meu\s+)?(?:n[uú]mero|contato)|descadastr(?:ar|e|em|a|ou|amento|o)|desinscrev(?:er|a|am|o)|(?:excluir?|exclua|excluam|apagar?|apague|apaguem|tire|tira|tirem|tirar|remover?|remova|removam)\s+(?:(?:o\s+|de\s+)?(?:meu\s+)?)?(?:n[uú]mero|contato|telefone|zap|whatsapp)\s*(?:da\s+(?:base|lista|cadastro|sistema))?|(?:excluir?|exclua|excluam|apagar?|apague|apaguem|tire|tira|tirem|tirar|remover?|remova|removam)\s+da\s+(?:base|lista|cadastro|sistema)|sair\s+da\s+lista|lista\s+negra|bloquear?\s+contatos?|n[aã]o\s+quero\s+(?:mais\s+)?(?:receber|mensagens?|msgs?|zaps?)|opt[\s-]?out)\b/i;

      const ehPedidoOptOut =
        !temNegacaoDescadastro &&
        !ehDuvidaOuCitacaoDescadastro &&
        (!ehCancelamentoDeContratoOuDuvida || temPedidoDescadastroExplicito) &&
        regexDescadastroEstrito.test(textoNormalizado);

      if (ehPedidoOptOut) {
        if (conversa.opt_out === true) {
          log.info(`[LGPD Opt-Out] Cliente ${conversa.telefone} já está com opt-out ativo. Requisição duplicada ignorada idempotentemente.`);
          return;
        }

        log.destaque(`[LGPD Opt-Out] Cliente ${conversa.telefone} solicitou descadastramento explícito.`);
        const agoraIso = new Date().toISOString();

        // Cancela solicitações de follow-up imediatamente como medida de contenção
        try {
          await supabase
            .from("solicitacoes_followup")
            .update({
              status: "cancelada",
              rejeicao_motivo: "Cliente solicitou opt-out LGPD",
              atualizado_em: agoraIso,
            })
            .eq("id_conversa", conversa.id)
            .in("status", ["pendente", "aprovada"]);
        } catch {}

        // CAS atômico estrito: só ganha quem atualizar de opt_out = false para opt_out = true
        let updateBuilder = supabase
          .from("conversas")
          .update({
            opt_out: true,
            opt_out_em: agoraIso,
            motivo_opt_out: "solicitado_pelo_cliente",
            atender: false,
            seguir: false,
            etapa: "perdido",
            motivo_perda: "opt_out_lgpd",
            atualizado_em: agoraIso,
          })
          .eq("id", conversa.id);

        if (typeof updateBuilder?.eq === "function") {
          updateBuilder = updateBuilder.eq("opt_out", false);
        }
        if (typeof updateBuilder?.select === "function") {
          updateBuilder = updateBuilder.select("id");
        }

        const { data: convOptOut, error: erroOptOut } = await updateBuilder;

        if (erroOptOut) {
          log.erro(
            `[LGPD Opt-Out] Falha ao gravar opt_out no banco para ${conversa.id}: ${erroOptOut.message}. Não confirmarei descadastramento falso.`
          );
          return;
        }

        conversa.opt_out = true;
        conversa.atender = false;
        conversa.seguir = false;
        conversa.etapa = "perdido";
        conversa.motivo_perda = "opt_out_lgpd";

        // Se 0 linhas foram atualizadas pelo CAS, outro processo concorrente já efetuou o opt-out
        const linhasAtualizadas = Array.isArray(convOptOut) ? convOptOut.length : 1;
        if (linhasAtualizadas === 0) {
          log.info(`[LGPD Opt-Out] Outro processo concorrente já efetuou o opt-out para ${conversa.id}. Ignorando duplicidade idempotentemente.`);
          return;
        }

        try {
          await supabase.from("consentimento_historico").insert({
            user_id: userId,
            id_conversa: conversa.id,
            telefone: conversa.telefone,
            tipo_evento: "opt_out_solicitado",
            canal: "whatsapp",
            mensagem_gatilho: texto,
            criado_em: agoraIso,
          });
        } catch {}

        // Enfileira confirmação formal de descadastramento (sem novas ofertas) somente após persistência confirmada
        const confirmacaoOptOut =
          "Entendido perfeitamente. Seu número foi descadastrado e você não receberá mais mensagens da CapitalCred. Agradecemos sua atenção!";
        await supabase.from("rascunhos").insert({
          user_id: userId,
          id_conversa: conversa.id,
          texto_sugerido: confirmacaoOptOut,
          status: "aprovado",
          categoria: "opt_out",
        });
        return;
      }

      // Modo Piloto Controlado: se configurado, o robô só interage com os números explicitamente autorizados
      const checagemPiloto = verificarBloqueioPiloto(conversa.telefone, "atendimento");
      if (checagemPiloto.bloqueado) {
        return;
      }

      // Enriquecimento com contexto de campanha do Botzapzap (se houver)
      // IMPORTANTE: dados de campanha são salvos apenas como contexto de campanha, NUNCA como simulação financeira verificada.
      const contextoCampanha = buscarContextoCampanha(conversa.telefone);
      if (contextoCampanha && contextoCampanha.pertenceCampanha) {
        try {
          await memoria.garantir(conversa.id);
          const fatos = await memoria.ler(conversa.id);
          if (contextoCampanha.cliente?.nome && !fatos?.nome) {
            await memoria.aprender(conversa.id, { nome: contextoCampanha.cliente.nome });
          }
          await memoria.guardarContextoCampanha(conversa.id, {
            campanha: contextoCampanha.campanha,
            cliente: contextoCampanha.cliente,
            telefoneCampanha: contextoCampanha.telefoneCampanha,
          });
        } catch (err) {
          log.alerta(`[Botzapzap] Falha ao enriquecer contexto de campanha: ${err.message}`);
        }
      }

      // 0b. LGPD Opt-out estrito: cliente descadastrado só é respondido se houver consentimento explícito de contato (P0-05)
      if (conversa.opt_out === true) {
        const ehReclamacaoDeNovoEnvio =
          /\b(?:mandar(?:am)?|enviar(?:am)?|recebi|chamando|procurando)\b[^?.!]{0,35}\bde\s+novo\b/i.test(textoNormalizado);
        const ehConsultaTerceiroOuPrivacidade =
          /\b(?:pol[ií]tica\s+de\s+privacidade|outra\s+pessoa|de\s+outro|terceir[oa])\b/i.test(textoNormalizado);
        const ehPergunta = /\?|\b(?:como|onde|quando|posso|tem\s+como)\b/i.test(textoNormalizado);
        const ehAutorizacaoParar = /\b(?:interromp|parar?|cancel|cess|bloque)\w*\b/i.test(textoNormalizado);
        const ehAutorizacaoBancoOuTerceiro = /\b(?:o\s+)?banco\b/i.test(textoNormalizado);

        const querRetomarOptOut =
          !temNegacaoNaMensagem &&
          !ehPergunta &&
          !ehAutorizacaoParar &&
          !ehAutorizacaoBancoOuTerceiro &&
          !ehReclamacaoDeNovoEnvio &&
          !ehConsultaTerceiroOuPrivacidade &&
          (/\b(?:autorizo|permito|dou\s+consentimento)\b.{0,35}\b(?:contato|mensagens?)\b.{0,30}\b(?:capitalcred|empresa|voc[eê]s)?\b/i.test(textoNormalizado) ||
            /\b(?:quero|gostaria\s+de)\s+(?:voltar\s+a\s+conversar|fazer\s+de\s+novo\s+a\s+simula[cç][aã]o|retomar\s+o\s+atendimento)\b/i.test(textoNormalizado));

        if (querRetomarOptOut) {
          log.destaque(`[LGPD Opt-Out] Cliente ${conversa.telefone} (${nomeCliente ?? "contato"}) retomou contato voluntariamente com consentimento explícito.`);
          const agoraIso = new Date().toISOString();

          let erroOptIn = null;
          let linhasOptIn = 0;
          if (globalThis.falharAtualizacaoOptIn) {
            erroOptIn = { message: "Falha simulada de banco ao reativar opt-in" };
          } else {
            let updateBuilder = supabase
              .from("conversas")
              .update({
                opt_out: false,
                opt_out_em: null,
                motivo_opt_out: null,
                atender: true,
                seguir: true,
                so_voce: false,
                etapa: "conversando",
                motivo_perda: null,
                atualizado_em: agoraIso,
              })
              .eq("id", conversa.id);

            if (typeof updateBuilder?.eq === "function") {
              updateBuilder = updateBuilder.eq("opt_out", true);
            }
            if (typeof updateBuilder?.select === "function") {
              updateBuilder = updateBuilder.select("id");
            }

            const resOptIn = await updateBuilder;
            if (resOptIn?.error) erroOptIn = resOptIn.error;
            linhasOptIn = Array.isArray(resOptIn?.data) ? resOptIn.data.length : 1;
          }

          if (erroOptIn) {
            log.erro(`[LGPD Opt-In] Falha ao persistir reativação no banco: ${erroOptIn.message}`);
            return;
          }

          conversa.opt_out = false;
          conversa.atender = true;
          conversa.seguir = true;
          conversa.so_voce = false;
          conversa.etapa = "conversando";
          conversa.motivo_perda = null;

          if (linhasOptIn > 0) {
            try {
              await supabase.from("consentimento_historico").insert({
                user_id: userId,
                id_conversa: conversa.id,
                telefone: conversa.telefone,
                tipo_evento: "opt_in_reativacao",
                canal: "whatsapp",
                mensagem_gatilho: texto,
                criado_em: agoraIso,
              });
              // Destrava pendências abertas anteriores à desistência
              await supabase
                .from("pendencias")
                .update({
                  status: "respondida",
                  resposta: "Reativação de atendimento",
                  respondida_em: agoraIso,
                })
                .eq("id_conversa", conversa.id)
                .eq("status", "aberta");
            } catch {}
          }
        } else {
          log.info(`[LGPD Opt-Out] ${conversa.telefone} (${nomeCliente ?? "contato"}) está com opt-out ativo. Mensagem sem autorização explícita de contato bloqueada.`);
          return;
        }
      }

      // Portão Bot Master / Listas (P0-6): ativo independentemente de VEZ_ALLANA_ATIVA
      const avaliacaoMaster = await portao.avaliarEntradaCliente({
        telefone: conversa.telefone,
        idChat: conversa.id_chat || "",
        conversa,
      });
      if (!avaliacaoMaster.autorizado) {
        log.info(`[Portão Bot Master] ${conversa.telefone} bloqueado (${avaliacaoMaster.motivo}); sem resposta automática.`);
        return;
      }
      if (avaliacaoMaster.abordagemAtual?.id_lista) {
        await portao.registrarHandoffVez({
          telefone: conversa.telefone,
          idConversa: conversa.id,
          idLista: avaliacaoMaster.abordagemAtual.id_lista,
        }).catch(() => {});
      }

      if (autorizarAtendimento && !(await autorizarAtendimento(conversa.id))) return;

      // Transição automática para primeiro_atendimento se estiver no início
      if (conversa.etapa === "novo_contato" || conversa.etapa === "novo") {
        await supabase
          .from("conversas")
          .update({ etapa: "primeiro_atendimento", atualizado_em: new Date().toISOString() })
          .eq("id", conversa.id);
        conversa.etapa = "primeiro_atendimento";
      }

      // Se a conversa está sob controle exclusivo do consultor (so_voce === true), o bot NUNCA reativa sozinho
      if (conversa.so_voce === true) {
        log.info(`${nomeCliente ?? conversa.telefone} está sob atendimento humano exclusivo (so_voce). Só gravei.`);
        return;
      }

      // Reativação de cliente silenciado ou perdido SOMENTE quando houver intenção explícita de retomar (e sem opt-out)
      if ((conversa.atender === false || conversa.etapa === "perdido") && !conversa.opt_out) {
        if (querRetomarExplicito) {
          log.destaque(`[Reativação] Cliente ${nomeCliente ?? conversa.telefone} pediu explicitamente para retomar: liberando atendimento.`);
          await supabase
            .from("conversas")
            .update({
              atender: true,
              seguir: true,
              so_voce: false,
              etapa: "conversando",
              motivo_perda: null,
              atualizado_em: new Date().toISOString(),
            })
            .eq("id", conversa.id);
          conversa.atender = true;
          conversa.seguir = true;
          conversa.so_voce = false;
          conversa.etapa = "conversando";
          conversa.motivo_perda = null;
        } else {
          log.info(`${nomeCliente ?? "contato"} está encerrado/silenciado e não pediu retomada explícita. Só gravei.`);
          return;
        }
      }

      observador.registrar(EVENTOS.RECEBIDA, {
        idConversa: conversa.id,
        detalhe: `${texto.length} caracteres`,
      });

      const [temPendencia, ultimasMensagens] = await Promise.all([
        jaTemPendenciaAberta(conversa.id),
        ultimasDirecoes(conversa.id),
      ]);

      /*
        Só classifica se a conversa está de fato livre. Classificar custa
        segundos de CPU: cliente ansioso mandando três mensagens gerava três
        chamadas de IA que a máquina atende uma por vez, e as duas últimas
        estouravam o tempo esperando a primeira.
      */
      const travada =
        conversa.estagio === "aguardando_voce" ||
        conversa.estagio === "aguardando_consultor" ||
        conversa.etapa === "aguardando_consultor" ||
        temPendencia ||
        conversa.so_voce === true;

      const rotina = !travada ? respostaBreve(texto) : null;
      if (rotina && (redacaoPermitida || rotina.categoria === "informacao")) {
        const historicoBreve = await contextoDaConversa(conversa.id, 24);
        const breve = respostaBreve(texto, historicoBreve);
        observador.registrar(EVENTOS.DECIDIU, { idConversa: conversa.id, detalhe: breve.motivo });
        await abrirRascunho({ idConversa: conversa.id, texto: breve.texto, categoria: breve.categoria });
        return;
      }

      const contexto = await contextoDaConversa(conversa.id);

      /*
        Lê a mensagem e guarda o que der: nome, convênio, banco, objetivo.
        Só chama a IA se ainda falta algo — quem já disse que é do INSS não
        precisa ser interpretado de novo.
      */
      let lembrado = await memoria.garantir(conversa.id);

      /*
        Um ciclo de ferramentas por mensagem. O limite e a proteção contra
        repetição valem dentro dele: duas mensagens do mesmo cliente são
        dois ciclos, e a segunda pode legitimamente refazer o que a
        primeira fez.
      */
      const ciclo = executor.novoCiclo({
        idConversa: conversa.id,
        quem: nomeCliente ?? conversa.telefone,
      });

      // Mesmo travada, vale aprender: o cliente pode ter dito o banco dele
      // enquanto esperava você. Extrair é barato e não gera ação nenhuma.
      const novosFatos = await memoria.extrairDaMensagem(texto, lembrado);
      if (Object.values(novosFatos).some(Boolean)) {
        /*
          A extração é da IA; a gravação passa pela ferramenta. É ali que
          um "banco: 4200" — que o modelo já tentou inventar em teste — é
          barrado antes de virar memória do cliente.
        */
        const gravou = await ciclo.usar("atualizar_memoria", {
          id_conversa: conversa.id,
          ...Object.fromEntries(
            Object.entries(novosFatos).filter(([, v]) => v)
          ),
        });

        if (gravou.ok) {
          lembrado = await memoria.ler(conversa.id);
          if (gravou.dados?.gravou) {
            observador.registrar(EVENTOS.MEMORIA, {
              idConversa: conversa.id,
              detalhe: `aprendi ${gravou.dados.campos.join(", ")}`,
            });
          }
        }
      }

      if (texto && texto.includes("?")) {
        lembrado = await memoria.registrarUltimaPerguntaCliente(conversa.id, texto);
      }

      /*
        ================================================================
        RESOLUÇÃO DE MENSAGENS CURTAS DEPENDENTES DE CONTEXTO
        ("Não", "Oi?", "Que?", "Como assim?")
        ================================================================
      */
      const contextoCurto = interpretarMensagemCurtaContextual(texto, lembrado, {
        ...conversa,
        temPendenciaAberta: temPendencia,
      });

      if (contextoCurto) {
        if (contextoCurto.tipo === "recusa_contextual") {
          lembrado = await memoria.registrarRecusa(conversa.id, contextoCurto.chaveRecusada, texto);
          await memoria.registrarObjecao(conversa.id, "recusa_documento", texto);

          if (travada) {
            return;
          }

          const textoRecusa = respostas.conferido(
            respostas.respostaRecusaContextual(
              contextoCurto.rotuloRecusado,
              lembrado?.nome ?? nomeCliente
            )
          );

          if (textoRecusa) {
            await abrirRascunho({
              idConversa: conversa.id,
              texto: textoRecusa,
              categoria: "objecao",
              origem: "bot",
            });
          }

          await mandarProConsultor({
            ciclo,
            conversa,
            nomeCliente,
            lembrado,
            pergunta: `Cliente recusou enviar ${contextoCurto.rotuloRecusado}: "${texto}"`,
            motivo: `cliente recusou fornecer ${contextoCurto.rotuloRecusado}`,
            categoria: "documentos",
            avisar: false,
          });
          return;
        }

        if (contextoCurto.tipo === "pedido_esclarecimento" && !travada) {
          const textoEsclarecimento = respostas.conferido(
            respostas.respostaEsclarecimentoContextual(
              contextoCurto,
              lembrado?.nome ?? nomeCliente
            )
          );
          if (textoEsclarecimento) {
            await abrirRascunho({
              idConversa: conversa.id,
              texto: textoEsclarecimento,
              categoria: "saudacao",
              origem: "bot",
              planoRedacao: { finalidade: "esclarecimento", tema: "entendimento", fragmentada: true },
            });
            return;
          }
        }

        if (contextoCurto.tipo === "cobranca_ou_oi_contextual" && !travada) {
          const textoCobranca = respostas.conferido(
            respostas.respostaCobrancaContextual(
              contextoCurto,
              lembrado?.nome ?? nomeCliente
            )
          );
          if (textoCobranca) {
            await abrirRascunho({
              idConversa: conversa.id,
              texto: textoCobranca,
              categoria: "saudacao",
              origem: "bot",
              planoRedacao: { finalidade: "retorno", fragmentada: true },
            });
            return;
          }
        }

        if (contextoCurto.tipo === "esclarecimento_numero_ambiguo" && !travada) {
          const textoEsclarecimento = respostas.conferido(
            respostas.respostaEsclarecimentoNumero(
              contextoCurto,
              lembrado?.nome ?? nomeCliente
            )
          );
          if (textoEsclarecimento) {
            await abrirRascunho({
              idConversa: conversa.id,
              texto: textoEsclarecimento,
              categoria: "esclarecimento",
              origem: "bot",
            });
            return;
          }
        }

        if (contextoCurto.tipo === "numero_declarado_contextual") {
          const campoChave = `declarado_${contextoCurto.tipoDado}`;
          await memoria.aprender(conversa.id, {
            [campoChave]: contextoCurto.formatado || contextoCurto.valor,
            ultima_declaracao_cliente: contextoCurto.rotulo,
          });
          lembrado = await memoria.ler(conversa.id);
        }

        if (contextoCurto.tipo === "identidade_confirmada" && !travada) {
          const pNome = primeiroNome(lembrado?.nome ?? nomeCliente);
          await abrirRascunho({
            idConversa: conversa.id,
            texto: pNome
              ? `Obrigado por confirmar, ${pNome}! Aqui é o atendimento automatizado do Ryan, da Capital Cred. Posso te explicar rapidinho o motivo do contato?`
              : `Obrigado por confirmar! Aqui é o atendimento automatizado do Ryan, da Capital Cred. Posso te explicar rapidinho o motivo do contato?`,
            categoria: "saudacao",
            origem: "bot",
          });
          return;
        }

        if (contextoCurto.tipo === "explicacao_permitida" && !travada) {
          await abrirRascunho({
            idConversa: conversa.id,
            texto:
              "Vou te explicar! A gente verifica as condições atuais do contrato e compara com as opções disponíveis. Dependendo da análise, pode existir redução da taxa ou algum valor pra receber. Quer que eu solicite uma simulação pra você analisar?",
            categoria: "explicacao",
            origem: "bot",
          });
          return;
        }

        if (contextoCurto.tipo === "confirmar_finalidade_antes_de_simular" && !travada) {
          await abrirRascunho({
            idConversa: conversa.id,
            texto:
              "Só confirmando antes de solicitar qualquer simulação: você prefere que eu te explique como funciona primeiro ou já autoriza solicitar a simulação?",
            categoria: "explicacao",
            origem: "bot",
          });
          return;
        }

        if (
          (contextoCurto.tipo === "autorizacao_simulacao" ||
            (contextoCurto.tipo === "aceite_contextual" && contextoCurto.autorizouSimulacao)) &&
          !travada &&
          !contextoCurto.emProposta
        ) {
          // O cliente autorizou EXPLICITAMENTE a simulação ("Sim" após pergunta AUTORIZAR_SIMULACAO)
          const daLista = await ciclo.usar("consultar_simulacao", { id_conversa: conversa.id });
          if (daLista?.ok && daLista.dados?.disponivel) {
            const respondeu = await responderComALista({
              conversa,
              nomeCliente,
              pergunta: texto,
              contexto,
              lembrado,
              dados: daLista.dados,
              categoria: "valor",
            });
            if (respondeu) return;
          }

          const primeiroNomeCliente = primeiroNome(lembrado?.nome ?? nomeCliente);
          const avisoSimulacao = primeiroNomeCliente
            ? `Perfeito, ${primeiroNomeCliente}! Vou verificar sua simulação oficial no sistema e já te passo as condições certinho, tá bom?`
            : "Perfeito! Vou verificar sua simulação oficial no sistema e já te passo as condições certinho, tá bom?";

          await abrirRascunho({
            idConversa: conversa.id,
            texto: avisoSimulacao,
            categoria: "humano",
            origem: "bot",
          });

          await mandarProConsultor({
            ciclo,
            conversa,
            nomeCliente,
            lembrado,
            pergunta: `Cliente autorizou a simulação ("${texto}"). Quanto libera para ${nomeCliente ?? "o cliente"} no Santander?`,
            motivo: "cliente autorizou proposta de simulação",
            categoria: "valor",
            avisar: false,
          });
          return;
        }
      }

      /*
        ================================================================
        "EU JÁ SEI ISSO?" — ANTES DE PERGUNTAR QUALQUER COISA

        O cliente escreve "aquele valor", "você já me disse", "já mandei".
        Isso não é uma pergunta nova: é um ponteiro pra trás.

        Antes, cada mensagem chegava como se fosse a primeira. O cliente
        dizia "preciso saber se ainda libera pra mim" e recebia "você é
        aposentado do INSS ou servidor? em qual banco…" — a investigação
        recomeçando do zero, sobre um contrato que o próprio bot tinha
        citado na mensagem de abertura.

        Quem responde "eu já sei isso?" é o ESTADO, nunca o modelo. Modelo
        perguntado se já sabe algo responde o que soar plausível. Aqui é
        leitura de banco: ou o campo tem valor, ou não tem.
        ================================================================
      */
      const referencia = resolver(texto, lembrado);

      if (referencia) {
        observador.registrar(EVENTOS.CLASSIFICOU, {
          idConversa: conversa.id,
          detalhe: `referência a "${referencia.alvo}" · ${referencia.tenho ? "eu tenho" : "não tenho"}`,
        });
      }

      const textoParaAnalise = corrigirErrosDigitacao(texto);
      const classificacao = travada
        ? null
        : await classificar({ texto: textoParaAnalise, contexto });

      if (classificacao) {
        observador.registrar(EVENTOS.CLASSIFICOU, {
          idConversa: conversa.id,
          detalhe:
            `${classificacao.categoria}` +
            (classificacao.precisaDoRyan ? " · precisa de você" : "") +
            (classificacao.decidiuNaRegra ? " (regra rígida)" : ""),
        });
      }

      /*
        Inteligência Comercial CapitalCred: Objeções e Qualificação SPIN
      */
      let objecaoDetectada = identificarObjecao(textoParaAnalise) || identificarObjecao(texto);
      if (classificacao?.motivo === "pediu atendimento humano") {
        objecaoDetectada = null;
      }
      const jaTemPropostaApresentada =
        Boolean(
          lembrado?.simulacao?.valor ||
            lembrado?.simulacao?.parcela ||
            lembrado?.simulacao?.expiraEm
        ) ||
        [
          "proposta_apresentada",
          "proposta_enviada",
          "simulacao_apresentada",
          "em_negociacao",
          "fechamento",
          "documentos",
          "aguardando_documentos",
        ].includes(conversa.etapa);
      const ultimaEnviadaDaConversa =
        Array.isArray(contexto)
          ? [...contexto].reverse().find((m) => m?.direcao === "enviada")?.texto ?? ""
          : "";
      const veioDeQuebraGeloIdentidade = ehQuebraGeloIdentidade(ultimaEnviadaDaConversa);

      // REGRA INVIOLAVEL: "sim" / "sou eu" logo apos confirmacao de identidade
      // NUNCA vira autorizacao para simulacao nem acordo de fechamento.
      if (!objecaoDetectada && jaTemPropostaApresentada && !veioDeQuebraGeloIdentidade && aceitouAAbordagem(texto)) {
        objecaoDetectada = criarObjetoAcordoFechamento();
      }
      if (objecaoDetectada) {
        observador.registrar(EVENTOS.CLASSIFICOU, {
          idConversa: conversa.id,
          detalhe: `objeção detectada: ${objecaoDetectada.tipo}`,
        });

        if (objecaoDetectada.tipo === "numero_incorreto") {
          const desculpa = respostas.respostaObjecao("numero_incorreto", null);
          if (desculpa) {
            await abrirRascunho({ idConversa: conversa.id, texto: desculpa, categoria: "objecao", origem: "bot" });
          }
          const agoraIso = new Date().toISOString();
          try {
            await supabase
              .from("conversas")
              .update({
                seguir: false,
                atender: false,
                etapa: "perdido",
                motivo_perda: "numero_incorreto",
                atualizado_em: agoraIso,
              })
              .eq("id", conversa.id);
            conversa.seguir = false;
            conversa.atender = false;
            conversa.etapa = "perdido";

            await supabase
              .from("solicitacoes_followup")
              .update({
                status: "cancelada",
                rejeicao_motivo: "Destinatário informou número incorreto",
                atualizado_em: agoraIso,
              })
              .eq("id_conversa", conversa.id)
              .in("status", ["pendente", "aprovada"]);
          } catch {}
          return;
        }

        if (objecaoDetectada.tipo === "nao_envia_documentos") {
          lembrado = await memoria.registrarRecusa(conversa.id, null, texto);
        }

        const querReduzirParcelaNaEntrada =
          /\b(?:baixar|reduzir|diminuir|abaixar)\s+(?:o\s+valor\s+)?(?:d[ae]\s+)?(?:parcela|presta[cç][aã]o)\b/i.test(texto) ||
          /\b(?:s[oó]\s+quero|s[oó]\s+tenho\s+interesse\s+em|meu\s+interesse\s+[eé]\s+(?:s[oó]\s+)?)\s*(?:baixar|reduzir|diminuir|abaixar)\b/i.test(texto) ||
          (/\b(?:n[aã]o\s+quero|n[aã]o\s+preciso\s+de)\s+(?:dinheiro(?:\s+extra|\s+na\s+conta)?|troco)\b/i.test(texto) &&
            /\b(?:parcela|presta[cç][aã]o|redu[cç][aã]o|reduzir|baixar|diminuir)\b/i.test(texto));

        if (objecaoDetectada.tipo === "nao_tem_interesse" && !querReduzirParcelaNaEntrada) {
          const despedida = respostas.respostaObjecao("nao_tem_interesse", lembrado?.nome ?? nomeCliente);
          if (despedida) {
            await abrirRascunho({ idConversa: conversa.id, texto: despedida, categoria: "objecao", origem: "bot" });
          }
          const agoraIso = new Date().toISOString();
          try {
            await supabase
              .from("conversas")
              .update({
                seguir: false,
                atender: false,
                etapa: "perdido",
                motivo_perda: "sem_interesse",
                atualizado_em: agoraIso,
              })
              .eq("id", conversa.id);
            conversa.seguir = false;
            conversa.atender = false;
            conversa.etapa = "perdido";

            await supabase
              .from("solicitacoes_followup")
              .update({
                status: "cancelada",
                rejeicao_motivo: "Cliente recusou a oferta (sem interesse)",
                atualizado_em: agoraIso,
              })
              .eq("id_conversa", conversa.id)
              .in("status", ["pendente", "aprovada"]);
          } catch {}
          return;
        }

        const objecoesJaRegistradas = Array.isArray(lembrado?.objecoes_identificadas)
          ? [...lembrado.objecoes_identificadas]
          : [];
        lembrado = await memoria.registrarObjecao(conversa.id, objecaoDetectada.tipo, texto);

        if (objecaoDetectada.tipo === "encerrar_conversa") {
          log.info(`[Atendimento] Cliente pediu encerramento direto. Respeitando e encerrando.`);
          const agoraIso = new Date().toISOString();
          try {
            await supabase
              .from("conversas")
              .update({
                atender: false,
                seguir: false,
                etapa: "perdido",
                motivo_perda: "encerrado_pelo_cliente",
                atualizado_em: agoraIso,
              })
              .eq("id", conversa.id);
          } catch {}
          conversa.atender = false;
          conversa.seguir = false;
          conversa.etapa = "perdido";

          const textoEncerrar = respostas.conferido(
            respostas.respostaObjecao("encerrar_conversa", lembrado?.nome ?? nomeCliente)
          );
          if (textoEncerrar) {
            await abrirRascunho({
              idConversa: conversa.id,
              texto: textoEncerrar,
              categoria: "humano",
              origem: "bot",
            });
          }
          return;
        }

        if (objecaoDetectada.tipo === "opt_out_explicito") {
          try {
            await supabase
              .from("conversas")
              .update({
                opt_out: true,
                opt_out_em: new Date().toISOString(),
                motivo_opt_out: "solicitado_pelo_cliente",
                atender: false,
                seguir: false,
                etapa: "perdido",
                motivo_perda: "opt_out_explicito",
                atualizado_em: new Date().toISOString(),
              })
              .eq("id", conversa.id)
              .eq("opt_out", false);
            conversa.opt_out = true;
            conversa.atender = false;
            conversa.seguir = false;
            conversa.etapa = "perdido";

            // Cancela quaisquer follow-ups existentes
            await supabase
              .from("solicitacoes_followup")
              .update({ status: "cancelada", rejeicao_motivo: "Cliente solicitou cancelamento de mensagens" })
              .eq("id_conversa", conversa.id)
              .in("status", ["pendente", "aprovada"]);
          } catch {}
        } else {
          // Se já tratamos uma objeção de desinteresse antes e o cliente reiterou a negativa, encerra educadamente
          try {
            const { data: objecoesAnteriores } = await supabase
              .from("rascunhos")
              .select("id, texto_sugerido")
              .eq("id_conversa", conversa.id)
              .eq("categoria", "objecao");

            const jaTinhaObjecaoNaMemoria = objecoesJaRegistradas.some(
              (o) => o.tipo === "nao_tem_interesse" || o.tipo === "recusa_oferta"
            );

            const ehRecusaExplicita =
              objecaoDetectada.tipo === "nao_tem_interesse" ||
              objecaoDetectada.tipo === "encerrar_conversa" ||
              objecaoDetectada.tipo === "recusa_oferta";

            if (jaTinhaObjecaoNaMemoria && ehRecusaExplicita) {
              log.info(`[Atendimento] Cliente reiterou desinteresse. Respeitando e encerrando.`);
              const agoraIso = new Date().toISOString();
              await supabase
                .from("conversas")
                .update({
                  atender: false,
                  seguir: false,
                  etapa: "perdido",
                  motivo_perda: "recusa_apos_persuasao",
                  atualizado_em: agoraIso,
                })
                .eq("id", conversa.id);
              conversa.atender = false;
              conversa.seguir = false;
              conversa.etapa = "perdido";

              const encerramento =
                "Perfeito, respeito totalmente sua decisão! Vou encerrar por aqui. Se precisar no futuro, fico à disposição. Obrigado pelo retorno!";
              await abrirRascunho({
                idConversa: conversa.id,
                texto: encerramento,
                categoria: "saudacao",
                origem: "bot",
              });
              return;
            }
          } catch {}
        }
      }

      // Diagnóstico de necessidade comercial (SPIN)
      const necessidade = diagnosticarNecessidade(texto);
      if (necessidade && !lembrado?.objetivo) {
        await ciclo.usar("atualizar_memoria", {
          id_conversa: conversa.id,
          objetivo: necessidade.objetivo,
        });
      }

      // Avaliação da temperatura do lead (qualificação comercial)
      const avaliacaoLead = classificarTemperaturaLead({
        conversa,
        memoria: lembrado,
        ultimaMensagem: texto,
      });

      if (avaliacaoLead.qualificacao && avaliacaoLead.qualificacao !== conversa.qualificacao) {
        try {
          const mudancasComerciais = {
            qualificacao: avaliacaoLead.qualificacao,
            atualizado_em: new Date().toISOString(),
          };

          // Transição automática de etapa comercial baseada na qualificação
          if (["quente", "morna"].includes(avaliacaoLead.qualificacao)) {
            if (["novo_contato", "novo", "primeiro_atendimento", "em_qualificacao"].includes(conversa.etapa)) {
              mudancasComerciais.etapa = "qualificado";
              conversa.etapa = "qualificado";
            }
          } else if (avaliacaoLead.qualificacao === "desqualificada") {
            if (conversa.opt_out === true) {
              mudancasComerciais.etapa = "perdido";
              mudancasComerciais.motivo_perda = "opt_out_lgpd";
              conversa.etapa = "perdido";
            }
          } else if (conversa.etapa === "primeiro_atendimento") {
            mudancasComerciais.etapa = "em_qualificacao";
            conversa.etapa = "em_qualificacao";
          }

          await supabase
            .from("conversas")
            .update(mudancasComerciais)
            .eq("id", conversa.id);
          conversa.qualificacao = avaliacaoLead.qualificacao;
        } catch {}
      }

      /* ---- 2. estratégia comercial e decisão ---- */

      let historicoMensagens = [];
      let historicoBot = [];
      try {
        const { data: msgsHist } = await supabase
          .from("mensagens")
          .select("direcao, texto")
          .eq("id_conversa", conversa.id)
          .order("criado_em", { ascending: false })
          .limit(12);
        historicoMensagens = (msgsHist ?? []).reverse();
        historicoBot = historicoMensagens
          .filter((m) => m.direcao === "enviada" && m.texto)
          .map((m) => m.texto);
      } catch {}

      try {
        const { data: rascHist } = await supabase
          .from("rascunhos")
          .select("texto_sugerido")
          .eq("id_conversa", conversa.id)
          .order("criado_em", { ascending: false })
          .limit(8);
        for (const r of rascHist ?? []) {
          if (r?.texto_sugerido && !historicoBot.includes(r.texto_sugerido)) {
            historicoBot.push(r.texto_sugerido);
          }
        }
      } catch {}

      const analiseConversacional = analisarEstadoConversacional({
        texto,
        mensagemCitada: conversa.mensagemCitada ?? null,
        historico: historicoMensagens,
        memoria: lembrado,
        atrasoMs: conversa.atrasoMs ?? 0,
      });

      const checklistDinamica = criarChecklistDinamica({
        convenio: lembrado?.convenio || "padrao",
        operacao: lembrado?.operacao || "refinanciamento",
        memoria: lembrado,
      });

      const decisaoComercial = avaliarDecisaoComercial({
        conversa: { ...conversa, temPendenciaAberta: temPendencia },
        memoria: lembrado,
        analise: analiseConversacional,
        objecao: objecaoDetectada,
        classificacao,
        checklist: checklistDinamica,
        textoCliente: texto,
      });

      // Escolha explícita ou por valor aproximado de alternativa pré-validada pelo consultor
      if (
        !travada &&
        !conversa.opt_out &&
        !conversa.so_voce &&
        decisaoComercial.temSimulacaoValida &&
        analiseConversacional.referenciaCitada?.tipo === "escolha_alternativa" &&
        decisaoComercial.alternativaInteresse
      ) {
        const escolhida = decisaoComercial.alternativaInteresse;
        const simAtual = { ...(lembrado?.simulacao ?? {}), alternativaEscolhida: escolhida };
        await supabase
          .from("memoria")
          .update({ simulacao: simAtual, atualizado_em: new Date().toISOString() })
          .eq("id_conversa", conversa.id);
        lembrado = { ...(lembrado ?? {}), simulacao: simAtual };

        const textoFormal = respostas.formalizacaoCompleta(
          { ...simAtual, ...escolhida },
          lembrado?.nome ?? nomeCliente
        );
        if (textoFormal) {
          await abrirRascunho({
            idConversa: conversa.id,
            texto: textoFormal,
            categoria: "informacao",
            origem: "consultor",
          });
          observador.registrar(EVENTOS.DECIDIU, {
            idConversa: conversa.id,
            detalhe: `formalizacao_completa · alternativa=${escolhida.prazo || "selecionada"}`,
          });
          return;
        }
      }

      // Pós-venda após operação concluída confirmada
      if (
        conversa.etapa === "fechado" &&
        analiseConversacional.intencoes.includes("agradecimento_pos_venda") &&
        !conversa.opt_out &&
        !conversa.so_voce
      ) {
        const textoPos = respostas.conferido(
          respostas.respostaObjecao("pos_venda_conclusao", lembrado?.nome ?? nomeCliente, {
            historicoBot,
            tom: analiseConversacional.tomCliente,
          })
        );
        if (textoPos) {
          await abrirRascunho({
            idConversa: conversa.id,
            texto: textoPos,
            categoria: "saudacao",
            origem: "bot",
          });
          return;
        }
      }

      // Confirmação explícita de formalização completa quando há simulação válida
      if (
        !travada &&
        !conversa.opt_out &&
        !conversa.so_voce &&
        decisaoComercial.temSimulacaoValida &&
        analiseConversacional.intencoes.includes("confirmacao_formalizacao") &&
        lembrado?.simulacao?.alternativaEscolhida
      ) {
        const textoAcomp = respostas.conferido(
          respostas.respostaObjecao("acompanhamento_operacao", lembrado?.nome ?? nomeCliente, {
            historicoBot,
            tom: analiseConversacional.tomCliente,
          })
        );
        if (textoAcomp) {
          await abrirRascunho({
            idConversa: conversa.id,
            texto: textoAcomp,
            categoria: "saudacao",
            origem: "bot",
          });
          await mandarProConsultor({
            ciclo,
            conversa,
            nomeCliente,
            lembrado,
            pergunta: `[CONFIRMAÇÃO DE FORMALIZAÇÃO] Cliente confirmou a alternativa (${lembrado.simulacao.alternativaEscolhida.prazo || "selecionada"}). Dar andamento à conferência final.`,
            motivo: "confirmacao_formalizacao_cliente",
            categoria: "documentos",
            avisar: false,
          });
          return;
        }
      }

      // Lista documental dinâmica quando o cliente autoriza com simulação válida
      if (
        !travada &&
        !conversa.opt_out &&
        !conversa.so_voce &&
        decisaoComercial.temSimulacaoValida &&
        analiseConversacional.intencoes.includes("autoriza_lista_docs")
      ) {
        const faltam = documentosPendentes(checklistDinamica);
        const listaFmt = faltam.length
          ? faltam.map((i) => i.rotulo).join(", ")
          : "nenhum item pendente — já recebemos tudo";
        const nomeVoc = primeiroNome(lembrado?.nome ?? nomeCliente);
        const textoLista = `${nomeVoc ? `${nomeVoc}, ` : ""}perfeito então :) Pra gente avançar com segurança, vou precisar apenas de: ${listaFmt}. Pode mandar um de cada vez — se tiver dificuldade pra achar algum, me chama que te ajudo!`;
        await abrirRascunho({
          idConversa: conversa.id,
          texto: textoLista,
          categoria: "documentos",
          origem: "bot",
        });
        await marcarEsperandoDocumentos(conversa.id, conversa);
        return;
      }

      // Tutorial aprovado quando o cliente pergunta onde encontrar documento
      if (
        !travada &&
        !conversa.opt_out &&
        !conversa.so_voce &&
        objecaoDetectada?.tipo === "duvida_onde_encontrar_doc"
      ) {
        const chaveTutorial = /contracheque|holerite|sougov/i.test(texto)
          ? "contracheque"
          : /rg|cnh|foto/i.test(texto)
            ? "documento_foto"
            : /endere[cç]o|luz|[aá]gua/i.test(texto)
              ? "comprovante_endereco"
              : "extrato_margem";
        const textoTutorial = obterTutorialDocumento(
          chaveTutorial,
          lembrado?.convenio || "padrao",
          lembrado?.nome ?? nomeCliente
        );
        if (textoTutorial) {
          await abrirRascunho({
            idConversa: conversa.id,
            texto: textoTutorial,
            categoria: "orientacao",
            origem: "bot",
          });
          observador.registrar(EVENTOS.DECIDIU, {
            idConversa: conversa.id,
            detalhe: `tutorial_documento · ${chaveTutorial}`,
          });
          return;
        }
      }

      const diagnosticoComercial = analisarContextoComercial({
        texto,
        conversa: {
          ...conversa,
          temPendenciaAberta: temPendencia,
        },
        memoria: lembrado,
        classificacao,
        objecao: objecaoDetectada,
        referencia,
        ultimasMensagens,
      });

      const estrategiaComercial = escolherEstrategiaComercial(diagnosticoComercial, {
        nomeCliente: primeiroNome(lembrado?.nome ?? nomeCliente),
        memoria: lembrado,
      });

      observador.registrar(EVENTOS.CLASSIFICOU, {
        idConversa: conversa.id,
        detalhe: `estratégia: estágio=${diagnosticoComercial.estagioComercial} · finalidade=${estrategiaComercial.finalidade} · prioridade=${diagnosticoComercial.prioridadeCliente}`,
      });

      // Botão de Emergência persistente: preserva a mensagem recebida no banco, mas interrompe resposta automática.
      const pausaFluxo = estaPausado({
        instancia: conversa.id_conexao,
        conversa: conversa.id,
        cliente: conversa.telefone,
        campanha: conversa.id_lista_origem,
        modulo: "atendimento",
      });
      if (pausaFluxo.pausado) {
        log.info(`[Pausa Emergência:${pausaFluxo.escopo}] Atendimento automático pausado para ${conversa.id} (${pausaFluxo.motivo}).`);
        return;
      }

      const decisao = decidir({
        // A decisão fala camelCase; o banco fala snake_case. A tradução é
        // aqui, no único lugar onde as duas se encontram.
        conversa: {
          ...conversa,
          temPendenciaAberta: temPendencia,
          soVoce: conversa.so_voce === true,
        },
        memoria: lembrado,
        classificacao,
        ultimasMensagens,
        objecao: objecaoDetectada,
        estrategiaComercial,
      });

      const conferida = validarDecisao(decisao);
      if (!conferida.ok) {
        /*
          Decisão malformada é bug, não caso de negócio. Não dá pra executar
          e não dá pra ignorar — o cliente ficaria sem resposta e ninguém
          saberia. Vai pro consultor com o defeito escrito.
        */
        log.erro(`Decisão inválida: ${conferida.problemas.join(", ")}`);
        await abrirPendencia({
          idConversa: conversa.id,
          pergunta: texto,
          contexto,
          categoria: "outro",
          motivo: "erro interno ao decidir",
          memoria: lembrado,
        });
        return;
      }

      await memoria.registrarAcao(conversa.id, decisao.acao, decisao.motivo);

      observador.registrar(EVENTOS.DECIDIU, {
        idConversa: conversa.id,
        detalhe: `${decisao.acao} — ${decisao.motivo}`,
      });

      /* ---- 3. executar ---- */

      if (decisao.acao === ACOES.SILENCIAR || decisao.acao === ACOES.AGUARDAR) {
        log.info(`· ${nomeCliente ?? ""} — ${decisao.motivo}`);
        return;
      }

      /*
        ================================================================
        A REFERÊNCIA GANHA DA INVESTIGAÇÃO

        Antes de qualquer pergunta, o ponteiro pra trás. Duas saídas, e
        nenhuma delas é "começar tudo de novo":

        TENHO o que ele referenciou (a simulação que você passou, o banco
        do contrato, o documento que ele mandou) → continua dali. Se for
        número, ele vem do estado, com procedência gravada — nunca do
        modelo.

        NÃO TENHO → pergunto SÓ o que amarra a referência. Uma pergunta,
        sem número, e o assunto continua sendo o dele.
        ================================================================
      */
      if (referencia && !travada && !objecaoDetectada) {
        const seguiu = await responderReferencia({
          conversa,
          nomeCliente,
          lembrado,
          referencia,
          pergunta: texto,
          contexto,
          ciclo,
        });

        if (seguiu) return;
      }

      if (decisao.acao === ACOES.PERGUNTAR_CLIENTE) {
        /*
          Última rede antes de abrir a boca: tira do pedido tudo que o
          estado já tem. `montarPedido` já filtra, mas repetir pergunta é
          o erro mais caro do produto — mais caro que não responder,
          porque destrói a confiança em vez de só adiar.
        */
        const pedido = tirarOQueJaSei(decisao.pedido, lembrado);

        if (!pedido) {
          log.alerta("Ia pedir só o que eu já sabia. Mandando pra você em vez disso.");
          await mandarProConsultor({
            ciclo,
            conversa,
            nomeCliente,
            lembrado,
            pergunta: texto,
            motivo: "já tenho tudo que ia perguntar; falta um dado seu",
            categoria: decisao.categoria ?? "outro",
          });
          return;
        }

        if (pedido.filtrado) {
          log.info(`   tirei do pedido o que já sabia: sobrou ${pedido.chaves.join(", ")}`);
        }

        await pedirAoCliente({
          conversa,
          nomeCliente,
          pedido,
          contexto,
          porque: texto,
          confianca: decisao.confianca,
        });
        return;
      }

      if (decisao.acao === ACOES.PEDIR_AO_CONSULTOR) {
        // Caso crítico de segurança (acusação de golpe, ameaça de denúncia/polícia):
        // Envia resposta curta de descompressão sem nenhum pitch comercial, trava a conversa em modo humano e abre pendência.
        if (decisao.escalonamento === "seguranca") {
          const respostaSeguranca = respostas.conferido(
            respostas.respostaObjecao(
              objecaoDetectada?.tipo ?? "reclamacao_grave",
              lembrado?.nome ?? nomeCliente
            )
          );

          if (respostaSeguranca) {
            await abrirRascunho({
              idConversa: conversa.id,
              texto: respostaSeguranca,
              categoria: "humano",
              origem: "bot",
            });
          }

          await supabase
            .from("conversas")
            .update({
              so_voce: true,
              seguir: false,
              estagio: "aguardando_voce",
              atualizado_em: new Date().toISOString(),
            })
            .eq("id", conversa.id);
          conversa.so_voce = true;
          conversa.seguir = false;

          await mandarProConsultor({
            ciclo,
            conversa,
            nomeCliente,
            lembrado,
            pergunta: `[ALERTA DE SEGURANÇA / RECLAMAÇÃO GRAVE] Cliente disse: "${texto}"`,
            motivo: decisao.motivo,
            categoria: "seguranca",
            avisar: false,
          });

          observador.registrar(EVENTOS.HANDOFF, {
            idConversa: conversa.id,
            detalhe: "seguranca",
          });
          return;
        }

        if (
          decisao.escalonamento === "simulacao_desatualizada" ||
          decisao.escalonamento === "simulacao_inconsistente" ||
          decisao.escalonamento === "fechamento_sem_simulacao"
        ) {
          const chaveSemDado =
            decisao.escalonamento === "simulacao_desatualizada"
              ? "simulação expirada"
              : "qual simulação";
          const avisoRevalidacao = respostas.conferido(
            comNomeNaFrente(
              lembrado?.nome ?? nomeCliente,
              comoResponderSemTer({ tenho: false, precisoConfirmar: chaveSemDado })
            )
          );
          if (avisoRevalidacao) {
            await abrirRascunho({
              idConversa: conversa.id,
              texto: avisoRevalidacao,
              categoria: "humano",
              origem: "bot",
            });
          }

          await mandarProConsultor({
            ciclo,
            conversa,
            nomeCliente,
            lembrado,
            pergunta: `[${decisao.escalonamento.toUpperCase()}] Cliente quer avançar ("${texto}"), mas não há simulação válida (${decisao.motivo}). Confirme o valor vigente.`,
            motivo: decisao.motivo,
            categoria: "valor",
            avisar: false,
          });
          return;
        }

        /*
          ================================================================
          ANTES DE TE CHAMAR, OLHA A LISTA

          Se o cliente está numa planilha que você subiu, o dado que ia
          faltar já existe. Não é o modelo inventando: é o número que você
          apurou, com a porcentagem que você configurou, aplicada em código
          antes de qualquer prompt.

          Não achou? Segue o caminho de sempre — a pergunta vai pra Fila.
          A lista é atalho, nunca dependência.
          ================================================================
        */
        const daLista =
          decisao.escalonamento === "valor"
            ? await ciclo.usar("consultar_simulacao", { id_conversa: conversa.id })
            : null;

        if (daLista?.ok && daLista.dados.disponivel) {
          const respondeu = await responderComALista({
            conversa,
            nomeCliente,
            pergunta: texto,
            contexto,
            lembrado,
            dados: daLista.dados,
            categoria: decisao.categoria ?? "valor",
          });

          if (respondeu) return;
          // Não deu pra escrever com segurança: cai pra Fila, como sempre.
        }

        // Se o cliente pediu simulação/valor e ainda não temos na lista, avisa imediatamente no tom do Ryan
        if (
          (decisao.escalonamento === "valor" || decisao.categoria === "valor") &&
          !daLista?.dados?.disponivel
        ) {
          const primeiroNomeCliente = primeiroNome(lembrado?.nome ?? nomeCliente);
          const avisoSimulacao = primeiroNomeCliente
            ? `Perfeito, ${primeiroNomeCliente}! Vou verificar sua simulação aqui no sistema pra ver as condições certinho e já te retorno, tá bom?`
            : "Perfeito! Vou verificar sua simulação aqui no sistema pra ver as condições certinho e já te retorno, tá bom?";

          await abrirRascunho({
            idConversa: conversa.id,
            texto: avisoSimulacao,
            categoria: "humano",
            origem: "bot",
          });
        }

        // Se o cliente pediu atendimento humano, confirma imediatamente e transfere
        if (
          decisao.escalonamento === "humano" ||
          decisao.motivo === "cliente pediu atendimento humano" ||
          estrategiaComercial?.motivoEncaminhamento === "cliente_pediu_humano"
        ) {
          const primeiroNomeCliente = primeiroNome(lembrado?.nome ?? nomeCliente);
          const confirmacaoHandoff = primeiroNomeCliente
            ? `Com certeza, ${primeiroNomeCliente}! Já estou passando seu atendimento diretamente para o nosso consultor falar com você por aqui.`
            : "Com certeza! Já estou passando seu atendimento diretamente para o nosso consultor falar com você por aqui.";

          await supabase.from("rascunhos").insert({
            user_id: userId,
            id_conversa: conversa.id,
            texto_sugerido: confirmacaoHandoff,
            categoria: "humano",
            status: "aprovado",
            automatico: true,
            origem: "bot",
          });
        }

        const perguntaAoConsultor =
          decisao.escalonamento === "valor"
            ? `Quanto libera no total para ${nomeCliente ?? "o cliente"} no Santander? (Informe o bruto conferido para calcular líquido e PS pela regra vigente de refinanciamento)`
            : texto;

        const chamada = await mandarProConsultor({
          ciclo,
          conversa,
          nomeCliente,
          lembrado,
          pergunta: perguntaAoConsultor,
          motivo: decisao.motivo,
          categoria: decisao.categoria ?? "outro",
        });

        /*
          A ferramenta falhou (banco fora, tempo estourado). Não dá pra
          engolir: o cliente perguntou algo que só você responde e ninguém
          ficaria sabendo. Deixa a conversa esperando e grita no log.
        */
        if (!chamada.ok) {
          log.erro(
            `Não consegui pôr ${nomeCliente ?? "o cliente"} na fila: ${chamada.erro}`
          );
          await mudarEstagio(conversa.id, "aguardando_voce");
          return;
        }

        const abriu = chamada.dados.id;

        // Conta só quando de fato criou uma pendência nova: o freio do
        // ping-pong mede casos, não mensagens repetidas do mesmo cliente.
        if (decisao.assumirManual) {
          await supabase
            .from("conversas")
            .update({
              escalonamentos: (conversa.escalonamentos ?? 0) + (abriu ? 1 : 0),
              so_voce: true,
              estagio: "aguardando_voce",
              atualizado_em: new Date().toISOString(),
            })
            .eq("id", conversa.id);
          conversa.so_voce = true;
          conversa.estagio = "aguardando_voce";
        } else if (abriu) {
          await supabase
            .from("conversas")
            .update({
              escalonamentos: (conversa.escalonamentos ?? 0) + 1,
            })
            .eq("id", conversa.id);
        }

        observador.registrar(EVENTOS.HANDOFF, {
          idConversa: conversa.id,
          // O detalhe vira a métrica "motivos de handoff": mantê-lo curto e
          // repetível é o que faz o agrupamento significar alguma coisa.
          detalhe: decisao.escalonamento ?? decisao.categoria ?? "outro",
        });

        if (decisao.assumirManual) {
          log.alerta(
            `${nomeCliente ?? "Cliente"} já voltou pra você ${conversa.escalonamentos}x. ` +
              `Assumi que o bot não resolve esta: ele só grava daqui, até você devolver em Conversas.`
          );
        }
        log.destaque(
          `→ FILA  ${nomeCliente ?? ""} · ${decisao.motivo}` +
            (decisao.confianca === 1 ? " (regra rígida)" : "")
        );
        return;
      }

      /* ACOES.RESPONDER — o único caminho que gera texto pro cliente. */
      const categoria = decisao.categoria;

      /*
        ================================================================
        CLASSIFICAR ≠ ESCREVER

        O código já sabe o que o cliente quer. Em alguns casos ele
        também sabe o que responder, e aí não existe motivo pra chamar
        modelo nenhum: "bom dia" tem uma resposta certa, e ela não muda
        conforme a interpretação.

        Isto vem ANTES da IA, não depois. Antes era o contrário — a IA
        tentava, demorava 30 segundos e às vezes falhava, e só então
        caía num texto fixo. O caminho mais comum do atendimento estava
        passando pela peça mais frágil sem precisar.

        Nenhuma resposta daqui tem número. `respostas.js` confere isso
        na saída, além de eu ter escrito todas à mão.
        ================================================================
      */
      // Se for saudação pura, confere se a conversa já está em andamento ou se há rascunho na fila para não flodar o cliente com novas saudações
      if (categoria === "saudacao") {
        try {
          const [{ count: msgsEnviadasTotal }, { count: rascunhosNaFila }] = await Promise.all([
            supabase
              .from("mensagens")
              .select("id", { count: "exact", head: true })
              .eq("id_conversa", conversa.id)
              .eq("direcao", "enviada"),
            supabase
              .from("rascunhos")
              .select("id", { count: "exact", head: true })
              .eq("id_conversa", conversa.id)
              .in("status", ["pendente", "aprovado"]),
          ]);

          if (
            (msgsEnviadasTotal ?? 0) > 0 ||
            (rascunhosNaFila ?? 0) > 0
          ) {
            log.info(
              `[Saudação] Conversa com ${nomeCliente ?? "Cliente"} já está em andamento (${msgsEnviadasTotal ?? 0} msgs enviadas, etapa=${conversa.etapa}); suprimindo nova saudação de abertura.`
            );
            return;
          }
        } catch {}
      }

      const objecoesHistorico = Array.isArray(lembrado?.objecoes_identificadas)
        ? lembrado.objecoes_identificadas
        : [];
      const reiterada = Boolean(
        objecaoDetectada &&
          objecoesHistorico.filter((o) => o.tipo === objecaoDetectada.tipo).length > 1
      );

      const semIaPadrao = respostas.respostaDeterministica({
        categoria,
        mensagemCliente: texto,
        nomeCliente: primeiroNome(lembrado?.nome ?? nomeCliente),
        fatosNovos: novosFatos,
        objecao: objecaoDetectada,
        reiterada,
        historicoBot,
        tom: analiseConversacional.tomCliente,
        semente: Date.now() + historicoBot.length,
      });

      let semIa = semIaPadrao;
      let etapaRoteiroUsada = null;
      const temSimulacaoValidada = Boolean(
        lembrado?.simulacao?.valor || lembrado?.simulacao?.parcela
      );
      const elegivelRoteiroEtapa1 =
        process.env.VEZ_ROTEIRO_CAPITALCRED_ATIVO === "1" &&
        !temSimulacaoValidada &&
        !conversa.opt_out &&
        !conversa.so_voce &&
        conversa.estagio !== "aguardando_voce" &&
        !decisao.encaminharParaConsultor &&
        !estrategiaComercial?.encaminharParaConsultor &&
        (categoria === "saudacao" ||
          ["motivo_contato", "confirmacao_identidade", "duvida_como_funciona"].includes(
            objecaoDetectada?.tipo
          ));

      if (elegivelRoteiroEtapa1) {
        const proximoPasso = proximasFalasEtapa1({
          nome: primeiroNome(lembrado?.nome ?? nomeCliente),
          textoCliente: texto,
          passoAtual: lembrado?.coletado?._roteiro_etapa1 || null,
          banco: lembrado?.banco || "Santander",
        });
        if (proximoPasso?.texto) {
          semIa = proximoPasso.texto;
          etapaRoteiroUsada = proximoPasso.passo;
          const coletadoAtualizado = {
            ...(lembrado?.coletado ?? {}),
            _roteiro_etapa1: proximoPasso.passo,
          };
          try {
            await supabase
              .from("memoria")
              .update({
                coletado: coletadoAtualizado,
                atualizado_em: new Date().toISOString(),
              })
              .eq("id_conversa", conversa.id);
            if (lembrado) lembrado.coletado = coletadoAtualizado;
          } catch {}
        }
      }

      if (semIa) {
        observador.registrar(EVENTOS.ESCREVEU, {
          idConversa: conversa.id,
          detalhe: `${categoria} · sem IA`,
          ms: 0,
        });

        const vaiEncaminhar = Boolean(
          decisao.encaminharParaConsultor || estrategiaComercial?.encaminharParaConsultor
        );
        const categoriaRascunho =
          vaiEncaminhar ||
          objecaoDetectada?.tipo === "nao_tem_interesse" ||
          objecaoDetectada?.tipo === "encerrar_conversa"
            ? "humano"
            : etapaRoteiroUsada
              ? "objecao"
              : categoria;

        const sozinhoSemIa = await abrirRascunho({
          idConversa: conversa.id,
          texto: semIa,
          categoria: categoriaRascunho,
          confianca: decisao.confianca,
          planoRedacao: !vaiEncaminhar && categoriaRascunho === "objecao" &&
              ["vou_pensar", "conversar_familia", "nao_confia_whatsapp", "ta_caro", "duvida_como_funciona", "nao_entendeu"].includes(objecaoDetectada?.tipo)
              ? { finalidade: "objecao", tom: analiseConversacional.tomCliente, reiterada,
                  tema: ["vou_pensar", "conversar_familia"].includes(objecaoDetectada?.tipo) ? "refletir"
                    : objecaoDetectada?.tipo === "ta_caro" ? "custo"
                      : ["duvida_como_funciona", "nao_entendeu"].includes(objecaoDetectada?.tipo) ? "entendimento" : "confianca" }
              : null,
        });

        if (vaiEncaminhar) {
          if (objecaoDetectada?.tipo === "aponta_erro") {
            await supabase
              .from("conversas")
              .update({
                so_voce: true,
                estagio: "aguardando_voce",
                atualizado_em: new Date().toISOString(),
              })
              .eq("id", conversa.id);
            conversa.so_voce = true;
          }
          await mandarProConsultor({
            ciclo,
            conversa,
            nomeCliente,
            lembrado,
            pergunta: texto,
            motivo: estrategiaComercial?.motivoEncaminhamento || decisao.motivo,
            categoria:
              objecaoDetectada?.tipo === "custo_total" ||
              objecaoDetectada?.tipo === "nao_quero_aumentar_divida" ||
              objecaoDetectada?.tipo === "comparando_propostas"
                ? "valor"
                : decisao.categoria ?? "objecao",
            avisar: false,
          });
        }

        log.info(
          `→ ${sozinhoSemIa ? "RESPONDENDO" : "rascunho"}  ${nomeCliente ?? ""} · ${categoria} · sem IA`
        );
        return;
      }

      /*
        Aqui, e só aqui, o modelo escolhe ferramenta. Ele lê a mensagem e
        diz o que precisa consultar pra responder — o trecho do manual que
        fala do assunto, o que ainda falta do cliente.

        Só leitura. Escrever é decidir, e decidir continua sendo do
        `decidir.js`. E o id da conversa é preenchido pelo código: se
        viesse do modelo, uma alucinação leria os dados de outro cliente.
      */
      const consultas = await ciclo.usarVarias(
        await planejarConsultas({ texto, idConversa: conversa.id })
      );

      let textoConsultas = consultasEmTexto(consultas);
      if (estrategiaComercial?.diretrizPrompt) {
        textoConsultas = `${estrategiaComercial.diretrizPrompt}\n\n${textoConsultas}`;
      } else if (objecaoDetectada) {
        textoConsultas =
          `DIRETRIZ DE PERSUASÃO E CONTORNO (${objecaoDetectada.tipo.toUpperCase()}):\n` +
          `- Estratégia: ${objecaoDetectada.identificacaoContextual ?? objecaoDetectada.estrategia ?? ""}\n` +
          `- Como responder obrigatoriamente: ${objecaoDetectada.diretriz}\n\n` +
          textoConsultas;
      }

      const exemplos = await exemplosDaCategoria(categoria);
      const manual = await manualDaOperacao();

      // Unificação Missão 04.3: atendimento vivo usa o MESMO cérebro,
      // conhecimento direcionado, experiências anonimizadas e hierarquia de
      // prioridade do laboratório (Sales Intelligence).
      const aberturaSi = classificarAberturaComercial(texto, {
        jaSeApresentou: historicoBot.length > 0,
        identidadeConfirmada: Boolean(lembrado?.identidade_confirmada || conversa?.identidade_confirmada),
      });
      const perguntasSi = extrairPerguntasPendentes(texto, []);
      const objecaoSi = analisarObjecaoSemantica(texto);
      const sinalSi = detectarSinalFechamento({
        texto,
        memoria: lembrado,
        ultimaPergunta: historicoBot[historicoBot.length - 1] || "",
        propostaApresentada: Boolean(lembrado?.simulacao?.status === "validada"),
      });
      const experienciasSi = _bibliotecaExperienciasViva.buscarRelevantes({
        consulta: texto,
        etapa: decisaoComercial?.estadoOperacional || null,
        objecao: objecaoSi?.categoria || null,
        limite: 2,
      });
      const planoSi = planejarMelhorEstrategia({
        estadoCerebro: {
          idConversa: conversa.id,
          jaSeApresentou: historicoBot.length > 0,
          identidadeConfirmada: Boolean(lembrado?.identidade_confirmada || conversa?.identidade_confirmada),
          autorizacoesExistentes: lembrado?.autorizou_simulacao ? ["simulacao"] : [],
          etapaNegociacao: decisaoComercial?.estadoOperacional || "abordagem",
        },
        mensagem: texto,
        memoria: lembrado,
        conversa,
        objecao: objecaoSi,
        sinalFechamento: sinalSi,
        experiencias: experienciasSi,
        simulacaoValida: Boolean(lembrado?.simulacao?.status === "validada"),
        optOutAtivo: Boolean(conversa?.opt_out || objecaoSi?.categoria === "opt_out"),
        humanaAtiva: Boolean(conversa?.so_voce || objecaoSi?.exigeHumano),
        aberturaInfo: aberturaSi,
        perguntasInfo: perguntasSi,
      });
      const conhecimentoSi = obterConhecimentoPorTopicos(planoSi.topicosConhecimento || []);
      const dicaExperienciasSi = experienciasSi
        .map((e) => `- [${e.classificacao}] ${(e.aprendizados || []).join("; ")}`)
        .join("\n");
      const permiteSegurancaSi =
        aberturaSi.tipo === "medo_golpe" ||
        objecaoSi?.categoria === "medo_golpe" ||
        perguntasSi.novasNoTurno.includes("medo_golpe");

      const comecouAEscrever = Date.now();
      const rascunho = await escreverResposta({
        mensagemCliente: texto,
        nomeCliente: primeiroNome(lembrado?.nome ?? nomeCliente),
        contexto,
        exemplos,
        manual,
        memoria: memoria.emTexto(lembrado),
        consultas: textoConsultas,
        tomCliente: analiseConversacional.tomCliente,
        perguntasAbertas: [
          ...(analiseConversacional.perguntasAbertas || []),
          ...(planoSi.perguntasResponder || []),
        ],
        historicoRespostasBot: historicoBot,
        decisaoComercial: {
          ...(decisaoComercial || {}),
          estrategiaSalesIntelligence: planoSi.estrategia,
          prioridadeSalesIntelligence: planoSi.prioridade,
          justificativaSalesIntelligence: planoSi.justificativaResumida,
          permiteMencaoSeguranca: permiteSegurancaSi,
        },
        conhecimentoDirecionado: conhecimentoSi,
        experienciasAnonimizadas: dicaExperienciasSi,
      });

      /*
        A IA não produziu nada que preste — caiu, estourou o tempo, ou
        escreveu algo que o guarda recusou.

        Isso não é falha do produto: é o produto se recusando a chutar.
        Mas o cliente não pode pagar por isso com silêncio. Vai pra Fila
        E recebe o aviso de que alguém vai olhar.
      */
      if (!rascunho) {
        observador.registrar(EVENTOS.ESCREVEU, {
          idConversa: conversa.id,
          ok: false,
          detalhe: "não soube responder sem chutar",
          ms: Date.now() - comecouAEscrever,
        });

        await mandarProConsultor({
          ciclo,
          conversa,
          nomeCliente,
          lembrado,
          pergunta: texto,
          motivo: "o bot não soube responder sem chutar",
          categoria,
        });

        log.info(`→ fila  ${nomeCliente ?? ""} · o bot não soube escrever (avisei o cliente)`);
        return;
      }

      observador.registrar(EVENTOS.ESCREVEU, {
        idConversa: conversa.id,
        detalhe: `${categoria} · ${rascunho.length} caracteres`,
        ms: Date.now() - comecouAEscrever,
      });

      /*
        ================================================================
        A ÚLTIMA PORTA

        Nenhuma mensagem chega ao cliente sem passar por aqui. O redator
        já tem as próprias barreiras, e mesmo assim isto existe: o
        redator confere o texto que ele mesmo pediu, com o contexto que
        ele mesmo montou. O validador confere com o caso inteiro na mão —
        a memória, os exemplos, o manual, o que o cliente escreveu.

        Reprovar não é "manda mesmo assim". É não mandar, gravar por quê,
        e chamar gente quando o motivo for do tipo que só gente resolve.
        ================================================================
      */
      const porta = validarAntesDeEnviar(rascunho, {
        fontesPermitidas: [
          consultasEmTexto(consultas),
          ...(estrategiaComercial?.fontesConceituaisPermitidas ?? []),
        ],
        exemplos,
        manual,
        memoria: lembrado,
        nomeCliente: primeiroNome(lembrado?.nome ?? nomeCliente),
        contextoDaConversa: contexto,
        mensagemCliente: texto,
      });

      observador.registrar(EVENTOS.VALIDOU, {
        idConversa: conversa.id,
        ok: porta.ok,
        detalhe: porta.ok ? "aprovada" : `${porta.codigo}: ${porta.motivo}`,
      });

      if (!porta.ok) {
        log.alerta(`Barrei a resposta para ${nomeCliente ?? "o cliente"}: ${porta.motivo}`);

        /*
          Malformado e repergunta o bot causou sozinho e nenhum humano
          precisa resolver — a próxima mensagem do cliente tenta de novo.
          Valor inventado, dado de outro cliente, contradição do manual e
          injeção são de outra natureza: alguém tem que olhar.
        */
        if (porta.paraOConsultor) {
          await mandarProConsultor({
            ciclo,
            conversa,
            nomeCliente,
            lembrado,
            pergunta: texto,
            motivo: `resposta barrada — ${porta.motivo}`,
            categoria,
          });
          log.destaque(`→ FILA  ${nomeCliente ?? ""} · ${porta.codigo}`);
        } else {
          /*
            Malformado e repergunta o bot causou sozinho. A conversa
            volta pra ele, mas o cliente não pode ficar sem nada —
            ele mandou uma mensagem e ninguém respondeu.
          */
          await mudarEstagio(conversa.id, "aguardando_bot");
          await avisarQueVaiVerificar({ conversa, nomeCliente, lembrado });
        }
        return;
      }

      const sozinho = await abrirRascunho({
        idConversa: conversa.id,
        texto: rascunho,
        categoria,
        confianca: decisao.confianca,
      });

      log.info(
        sozinho
          ? `→ RESPONDENDO  ${nomeCliente ?? ""} · ${categoria} · sem passar por você`
          : `→ rascunho  ${nomeCliente ?? ""} · ${categoria}`
      );
    },

    /*
      Voce respondeu uma pendencia no painel. O motor pega a sua resposta,
      escreve no seu tom e deixa como rascunho pra voce aprovar.
      A conversa sai do congelamento aqui.
    */
    async transformarRespostaEmRascunho(pendencia) {
      const { data: conversa } = await supabase
        .from("conversas")
        .select("id, nome")
        .eq("id", pendencia.id_conversa)
        .single();

      const exemplos = await exemplosDaCategoria(pendencia.categoria ?? "outro");
      const manual = await manualDaOperacao();
      const lembrado = await memoria.ler(pendencia.id_conversa);

      /*
        Descarta o aviso de "já te respondo" que ainda não saiu.

        Ele foi enfileirado quando o caso subiu pra Fila. Agora a resposta
        de verdade está chegando — e o cliente receber "deixa eu confirmar
        uma coisa" DEPOIS de receber o valor é pior que não ter recebido
        aviso nenhum. Aconteceu no teste de ponta a ponta.

        A sua resposta ganha de qualquer coisa que o bot tenha enfileirado
        antes dela.
      */
      await supabase
        .from("rascunhos")
        .update({ status: "descartado" })
        .eq("id_conversa", pendencia.id_conversa)
        .eq("status", "aprovado")
        .is("enviado_em", null);

      /*
        ================================================================
        GRAVA PRIMEIRO, ESCREVE DEPOIS

        Sem isto, dez minutos depois o cliente escreve "aquele valor" e o
        bot não tem ideia de qual. Ele já respondeu essa pergunta — e não
        lembra que respondeu.

        E a ordem importa. Isto ficava DEPOIS de o redator escrever a
        mensagem, e aí um modelo lento segurava a gravação junto: durante
        dezenas de segundos o número existia na sua resposta e não existia
        no estado. Cliente que escrevesse "aquele valor" nessa janela
        ouvia "deixa eu confirmar" — sobre um número que já estava ali.

        O que você digitou é fato no instante em que você digita. Como o
        bot vai redigir é outro assunto, e pode falhar sem levar o fato
        junto.

        Procedência 'consultor', gravada junto. É o que permite ao
        validador aceitar esse número depois: ele confere contra esta
        fonte, e recusa qualquer outro.
        ================================================================
      */
      const respostaCrua = String(pendencia.resposta ?? "").trim();
      const primeiroNomeCliente = primeiroNome(conversa?.nome);
      const numeros = numerosDeRisco(respostaCrua);
      const camposEstruturados = extrairCamposFinanceirosEstruturados(respostaCrua, {
        pergunta: pendencia.pergunta,
        categoria: pendencia.categoria,
      });

      const perguntaEhSobrePrazo =
        pendencia.categoria === "prazo" ||
        /\b(?:prazo|quantas\s+parcelas|quantos\s+meses|tempo|dura[cç][aã]o)\b/i.test(
          String(pendencia.pergunta ?? "")
        );
      if (perguntaEhSobrePrazo) {
        camposEstruturados.deveAplicarCalculoReducao = false;
        if (!camposEstruturados.prazo && camposEstruturados.valorBaseCalculoReducao > 0) {
          camposEstruturados.prazo = `${camposEstruturados.valorBaseCalculoReducao} meses`;
        }
      }

      const consultorAindaVerificando = /\b(?:ainda\s+estou\s+verificando|estou\s+verificando|vou\s+verificar|conferindo|aguarde|consultando)\b/i.test(
        respostaCrua
      );
      if (consultorAindaVerificando) {
        camposEstruturados.deveAplicarCalculoReducao = false;
      }

      // Só aplica a regra de refinanciamento vigente quando o consultor informar redução bruta ou número puro sem prazo/CET/IOF/taxa/parcela/valor líquido
      let calculoReducao = null;
      let propostaPadrao = null;

      if (!consultorAindaVerificando && camposEstruturados.deveAplicarCalculoReducao && camposEstruturados.valorBaseCalculoReducao > 0) {
        calculoReducao = calcularReducaoCapitalCred(camposEstruturados.valorBaseCalculoReducao);
        if (calculoReducao.valido) {
          propostaPadrao =
            `${primeiroNomeCliente ? `${primeiroNomeCliente}, ` : ""}conferi sua simulação aqui no sistema e o valor disponível para liberação é de ${calculoReducao.clienteFormatado}` +
            (camposEstruturados.parcela ? `, com parcela de ${camposEstruturados.parcela}` : "") +
            (camposEstruturados.prazo ? ` e prazo de ${camposEstruturados.prazo}` : "") +
            `. Ficou bom pra você? Quer que eu te explique os próximos passos?`;
        }
      }

      if (calculoReducao?.valido) {
        await memoria.guardarSimulacao(pendencia.id_conversa, {
          valor: calculoReducao.clienteFormatado,
          parcela: camposEstruturados.parcela ?? null,
          taxa: camposEstruturados.taxa ?? null,
          prazo: camposEstruturados.prazo ?? null,
          cet: camposEstruturados.cet ?? null,
          iof: camposEstruturados.iof ?? null,
          valorTotal: calculoReducao.valorTotal,
          valorCliente: calculoReducao.cliente,
          valorEmpresa: calculoReducao.empresa,
          regra: calculoReducao.regra,
          idFonte: pendencia.id ?? null,
          de: "consultor",
        });
      } else if (camposEstruturados.temCampoFinanceiro) {
        await memoria.guardarSimulacao(pendencia.id_conversa, {
          valor: camposEstruturados.valor_liquido ?? null,
          parcela: camposEstruturados.parcela ?? null,
          taxa: camposEstruturados.taxa ?? null,
          prazo: camposEstruturados.prazo ?? null,
          cet: camposEstruturados.cet ?? null,
          iof: camposEstruturados.iof ?? null,
          idFonte: pendencia.id ?? null,
          de: "consultor",
        });
      }

      const ehNumeroSeco = Boolean(
        calculoReducao?.valido &&
          propostaPadrao &&
          (camposEstruturados.ehNumeroIsolado ||
            (camposEstruturados.reducao_bruta && !camposEstruturados.prazo && !camposEstruturados.cet))
      );

      // Quando há cálculo de redução bruta -> líquida, a fonte autorizada para a IA é o valor líquido calculado (não o bruto), evitando misturar bruto com líquido
      const textoBaseRedacao =
        calculoReducao?.valido && propostaPadrao ? propostaPadrao : respostaCrua;
      const fontesPermitidas = [textoBaseRedacao];
      if (camposEstruturados.prazo) fontesPermitidas.push(camposEstruturados.prazo);
      if (camposEstruturados.valor_liquido) fontesPermitidas.push(camposEstruturados.valor_liquido);
      if (camposEstruturados.parcela) fontesPermitidas.push(camposEstruturados.parcela);
      if (camposEstruturados.cet) fontesPermitidas.push(camposEstruturados.cet);

      let vaiSair;
      let validacaoFinal = { ok: true };

      if (ehNumeroSeco && propostaPadrao) {
        vaiSair = propostaPadrao;
        validacaoFinal = validarAntesDeEnviar(vaiSair, {
          permitirNumeros: true,
          fontesPermitidas,
          exemplos,
          manual,
          memoria: lembrado,
          nomeCliente: primeiroNomeCliente,
          mensagemCliente: pendencia.pergunta,
        });
      } else {
        const texto = await escreverComResposta({
          mensagemCliente: pendencia.pergunta,
          respostaDoConsultor: textoBaseRedacao,
          nomeCliente: primeiroNomeCliente,
          exemplos,
          manual,
          memoria: memoria.emTexto(lembrado),
        });

        const porta = validarAntesDeEnviar(texto, {
          permitirNumeros: true,
          fontesPermitidas,
          exemplos,
          manual,
          memoria: lembrado,
          nomeCliente: primeiroNomeCliente,
          mensagemCliente: pendencia.pergunta,
        });

        observador.registrar(EVENTOS.VALIDOU, {
          idConversa: pendencia.id_conversa,
          ok: porta.ok,
          detalhe: porta.ok ? "aprovada (resposta sua)" : `${porta.codigo}: ${porta.motivo}`,
        });

        if (porta.ok) {
          vaiSair = texto;
          validacaoFinal = porta;
        } else {
          // Valida também o fallback antes de aprovar qualquer envio!
          const candidatoFallback = propostaPadrao || respostaCrua;
          const portaFallback = validarAntesDeEnviar(candidatoFallback, {
            permitirNumeros: true,
            fontesPermitidas: [candidatoFallback],
            exemplos,
            manual,
            memoria: lembrado,
            nomeCliente: primeiroNomeCliente,
            mensagemCliente: pendencia.pergunta,
          });

          vaiSair = candidatoFallback;
          validacaoFinal = portaFallback;
        }
      }

      if (!validacaoFinal.ok) {
        log.alerta(
          `[Segurança Fila] Resposta do consultor bloqueada pelo validador (${validacaoFinal.codigo}: ${validacaoFinal.motivo}). Gravando como pendente para revisão.`
        );
        await supabase.from("rascunhos").insert({
          user_id: userId,
          id_conversa: pendencia.id_conversa,
          texto_sugerido: vaiSair,
          categoria: pendencia.categoria ?? "outro",
          id_pendencia: pendencia.id ?? null,
          status: "pendente",
          automatico: false,
          origem: "consultor",
        });
        await mudarEstagio(pendencia.id_conversa, "rascunho_pronto");
        return;
      }

      await abrirRascunho({
        idConversa: pendencia.id_conversa,
        texto: vaiSair,
        categoria: pendencia.categoria ?? "outro",
        idPendencia: pendencia.id,
        origem: "consultor",
      });

      observador.registrar(EVENTOS.CONSULTOR, {
        idConversa: pendencia.id_conversa,
        detalhe: "você respondeu; o agente segue sozinho daqui",
      });

      /*
        Você respondeu, então a conversa volta a andar sozinha. O contador
        de escalonamentos zera aqui: o caso ANDOU. Ele só cresce quando a
        mesma conversa volta pra sua mão sem ter saído do lugar.
      */
      await supabase
        .from("conversas")
        .update({ escalonamentos: 0 })
        .eq("id", pendencia.id_conversa);

      await memoria.registrarAcao(
        pendencia.id_conversa,
        "retomou_apos_consultor",
        "você respondeu; segui sozinho daqui"
      );

      log.destaque(
        `↩ Retomando ${conversa?.nome ?? "cliente"} com o que você respondeu. Sai sem esperar aprovação.`
      );
    },

    /*
      Fase 5. Toda resposta aprovada vira exemplo. E assim que o bot aprende
      o jeito de falar, sem treinar nada e sem custo.
    */
    async guardarComoExemploBom({ categoria, mensagemCliente, respostaAprovada }) {
      if (!categoria || !mensagemCliente || !respostaAprovada) return;

      const { error } = await supabase.from("respostas_boas").insert({
        user_id: userId,
        categoria,
        mensagem_cliente: mensagemCliente,
        resposta_ryan: respostaAprovada,
      });

      if (error) log.erro(`não consegui guardar o exemplo: ${error.message}`);
      else log.info(`Aprendi mais um jeito seu de responder "${categoria}".`);
    },

    async registrarAvisoHomologacao(conversa, texto) {
      if (!/^5500\d{9}$/.test(conversa?.telefone ?? "") || conversa.opt_out || conversa.atender === false || conversa.so_voce) return false;
      return abrirRascunho({ idConversa: conversa.id, texto, categoria: "informacao", origem: "bot" });
    },
    avisarSeVoceDemorou,
    contextoDaConversa,
    mudarEstagio,
  };
}
