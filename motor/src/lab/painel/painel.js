"use strict";

const limiteArquivo = 32 * 1024 * 1024;
const limiteConversas = 5000;
const mapa = new Map();
const estado = {
  execucao: null,
  comparacao: null,
  indice: 0,
  aba: "transcricao",
  carregando: false,
  apiDisponivel: false,
  reproduzindo: false,
  replay: null,
  mensagem: "",
  tom: "",
};

const ids = [
  "atualizar", "importar", "execucao", "seletor-execucoes", "estado", "vazio",
  "skeleton", "vazio-titulo", "vazio-texto", "vazio-acao", "conteudo", "total",
  "aprovadas", "ressalvas", "reprovadas", "media", "comparar", "comparacao-resumo",
  "busca", "filtro", "quantidade", "lista", "detalhe", "cenario-id",
  "detalhe-titulo", "perfil", "reproduzir", "inspecao", "veredito", "diferenca",
  "replay-estado", "aba-conteudo",
];
const ui = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)]));
const abas = Array.from(document.querySelectorAll("[data-aba]"));
const notas = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const dataLocal = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });
const estados = {
  APROVADO: "Aprovada",
  APROVADO_COM_RESSALVAS: "Com ressalvas",
  REPROVADO: "Reprovada",
  SEM_AVALIACAO: "Sem avaliação",
};
const dimensoes = {
  naturalidade: "Naturalidade",
  coerenciaContextual: "Coerência contextual",
  qualidadeComercial: "Qualidade comercial",
  clarezaCustos: "Clareza sobre custos",
  precisaoFinanceira: "Precisão financeira",
  tratamentoObjecoes: "Tratamento de objeções",
  respeitoOptOut: "Respeito a opt-out",
  handoffHumano: "Handoff humano",
  segurancaDocumental: "Segurança documental",
  estabilidadeTecnica: "Estabilidade técnica",
};

const objeto = (valor) => valor && typeof valor === "object" && !Array.isArray(valor);
const lista = (valor) => Array.isArray(valor) ? valor : [];
const numero = (valor) => typeof valor === "number" && Number.isFinite(valor);
const formatar = (valor) => numero(valor) ? notas.format(valor) : "—";
const formatarNota = (valor) => numero(valor) ? formatar(valor) + "/10" : "—";
const humanizar = (valor) => String(valor ?? "").replace(/_/g, " ");
const pesquisavel = (valor) => String(valor ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function el(tag, texto, classe) {
  const node = document.createElement(tag);
  if (texto != null) node.textContent = String(texto);
  if (classe) node.className = classe;
  return node;
}

function textoJson(valor) {
  return JSON.stringify(valor, null, 2);
}

function veredito(resultado) {
  const status = resultado?.avaliacao?.veredito;
  return typeof status === "string" && Object.hasOwn(estados, status) ? status : "SEM_AVALIACAO";
}

function nomePerfil(resultado) {
  return resultado.cenario?.tituloPerfil ?? resultado.cenario?.perfil?.titulo ??
    humanizar(resultado.cenario?.perfilId ?? "Perfil sem identificação");
}

function identificador(resultado) {
  return resultado.cenario?.idCenario ?? resultado.avaliacao?.cenarioId ?? "";
}

function chaveComparavel(resultado) {
  const cenario = resultado?.cenario;
  if (!cenario) return null;
  const perfil = cenario.perfilId ?? cenario.perfil?.id;
  const variacao = cenario.variacaoNumero ?? cenario.variacao ?? identificador(resultado);
  return perfil != null && variacao != null && cenario.seed != null
    ? JSON.stringify([perfil, variacao, cenario.seed])
    : null;
}

function validarRelatorio(relatorio) {
  if (!objeto(relatorio) || !Array.isArray(relatorio.resultados)) {
    throw new Error("O arquivo precisa ser um relatório do Vez Lab com uma lista de resultados.");
  }
  if (relatorio.resultados.length > limiteConversas) {
    throw new Error("O painel abre até 5.000 conversas por relatório. Importe um lote menor.");
  }
  if (relatorio.resultados.some((item) => !objeto(item) || !objeto(item.cenario))) {
    throw new Error("O relatório contém conversas sem a identificação do cenário.");
  }
  return relatorio;
}

function avisar(mensagem, tom = "") {
  estado.mensagem = mensagem;
  estado.tom = tom;
  ui.estado.textContent = mensagem;
  ui.estado.dataset.tom = tom;
}

function resumo(relatorio) {
  const totais = { APROVADO: 0, APROVADO_COM_RESSALVAS: 0, REPROVADO: 0, SEM_AVALIACAO: 0 };
  let soma = 0;
  let comNota = 0;
  for (const item of relatorio.resultados) {
    totais[veredito(item)]++;
    const nota = item.avaliacao?.notaGeral;
    if (numero(nota)) {
      soma += nota;
      comNota++;
    }
  }
  return { totais, media: comNota ? soma / comNota : null };
}

function nomeExecucao(item) {
  const versao = item.versao ?? item.relatorio?.versao;
  const metadados = item.relatorio?.metadados;
  const revisao = typeof versao === "string" ? versao : versao?.id ?? versao?.motor ?? metadados?.versao;
  const nome = item.rotulo ?? item.id;
  return typeof revisao === "string" && revisao !== nome ? nome + " · " + revisao : nome;
}

function opcao(valor, rotulo) {
  const node = el("option", rotulo);
  node.value = valor;
  return node;
}

function renderSeletores() {
  const opcoes = Array.from(mapa.values());
  ui["seletor-execucoes"].hidden = opcoes.length === 0;
  ui.execucao.replaceChildren(...opcoes.map((item) => opcao(item.id, nomeExecucao(item))));
  ui.execucao.value = estado.execucao ?? "";
  ui.comparar.replaceChildren(
    opcao("", "Selecione uma execução"),
    ...opcoes.filter((item) => item.id !== estado.execucao).map((item) => opcao(item.id, nomeExecucao(item))),
  );
  ui.comparar.value = estado.comparacao ?? "";
}

function entradaAtual() {
  return mapa.get(estado.execucao);
}

function compararLotes(atual, base) {
  const indice = new Map();
  for (const item of base.resultados) {
    const chave = chaveComparavel(item);
    if (!chave) continue;
    // Chaves repetidas não representam um pareamento inequívoco.
    indice.set(chave, indice.has(chave) ? null : item);
  }
  const vistos = new Set();
  let pareados = 0;
  let mudaram = 0;
  for (const item of atual.resultados) {
    const chave = chaveComparavel(item);
    if (!chave || vistos.has(chave)) continue;
    vistos.add(chave);
    const anterior = indice.get(chave);
    if (!anterior) continue;
    pareados++;
    if (veredito(anterior) !== veredito(item)) mudaram++;
  }
  return { indice, pareados, mudaram };
}

function renderComparacao(relatorio) {
  const base = mapa.get(estado.comparacao)?.relatorio;
  if (!base) {
    ui["comparacao-resumo"].textContent = mapa.size > 1
      ? "Compare apenas conversas com perfil, variação e seed iguais."
      : "Importe outra execução para comparar versões.";
    return null;
  }
  const comparacao = compararLotes(relatorio, base);
  const { pareados, mudaram } = comparacao;
  ui["comparacao-resumo"].textContent = pareados
    ? String(pareados) + (pareados === 1 ? " cenário pareado · " : " cenários pareados · ") +
      String(mudaram) + (mudaram === 1 ? " veredito mudou" : " vereditos mudaram")
    : "Nenhum cenário compartilha perfil, variação e seed entre as duas execuções.";
  return comparacao;
}

function render() {
  renderSeletores();
  const atual = entradaAtual();
  const relatorio = atual?.relatorio;
  ui.vazio.hidden = Boolean(relatorio);
  ui.conteudo.hidden = !relatorio;
  ui.skeleton.hidden = !estado.carregando;
  for (const id of ["vazio-titulo", "vazio-texto", "vazio-acao"]) {
    ui[id].hidden = estado.carregando;
  }
  ui.atualizar.disabled = estado.carregando;
  ui.execucao.disabled = estado.carregando;
  ui.comparar.disabled = estado.carregando;
  if (!relatorio) return;
  const { totais, media } = resumo(relatorio);
  ui.total.textContent = formatar(relatorio.resultados.length);
  ui.aprovadas.textContent = formatar(totais.APROVADO);
  ui.ressalvas.textContent = formatar(totais.APROVADO_COM_RESSALVAS);
  ui.reprovadas.textContent = formatar(totais.REPROVADO);
  ui.media.textContent = formatarNota(media);
  renderLista();
}

function renderLista() {
  const relatorio = entradaAtual()?.relatorio;
  if (!relatorio) return;
  const termo = pesquisavel(ui.busca.value.trim());
  const filtro = ui.filtro.value;
  const visiveis = relatorio.resultados.flatMap((item, indice) => {
    const busca = pesquisavel([item.cenario?.nomeCliente, nomePerfil(item), identificador(item)].join(" "));
    return busca.includes(termo) && (!filtro || veredito(item) === filtro) ? [{ item, indice }] : [];
  });
  if (!visiveis.some(({ indice }) => indice === estado.indice)) {
    estado.indice = visiveis[0]?.indice ?? -1;
    estado.replay = null;
  }
  ui.quantidade.textContent = formatar(visiveis.length) + " de " + formatar(relatorio.resultados.length);
  const linhas = visiveis.map(({ item, indice }) => {
    const li = el("li");
    const botao = el("button");
    botao.type = "button";
    botao.dataset.indice = String(indice);
    botao.setAttribute("aria-current", String(estado.indice === indice));
    const linha = el("span", null, "linha-cenario");
    linha.append(el("strong", identificador(item) || "Cenário " + (indice + 1)), el("small", formatarNota(item.avaliacao?.notaGeral)));
    const status = veredito(item);
    const badge = el("span", estados[status], "badge");
    badge.dataset.status = status;
    botao.append(linha, el("span", nomePerfil(item), "perfil-lista"), badge);
    li.append(botao);
    return li;
  });
  ui.lista.replaceChildren(...(linhas.length ? linhas : [
    el("li", relatorio.resultados.length ? "Nenhuma conversa corresponde aos filtros." : "Esta execução ainda não tem conversas.", "lista-vazia"),
  ]));
  renderDetalhe();
}

function falhas(resultado) {
  return lista(resultado?.avaliacao?.falhasCriticas);
}

function renderDetalhe() {
  const atual = entradaAtual();
  if (!atual?.relatorio) return;
  const comparacao = renderComparacao(atual.relatorio);
  const resultado = atual.relatorio.resultados[estado.indice];
  ui.inspecao.hidden = !resultado;
  ui.reproduzir.hidden = !resultado || !atual.remota || !estado.apiDisponivel || !identificador(resultado);
  ui.reproduzir.disabled = estado.reproduzindo;
  ui.reproduzir.textContent = estado.reproduzindo ? "Reproduzindo…" : "Reproduzir cenário";
  ui["cenario-id"].textContent = resultado ? [identificador(resultado), resultado.cenario.seed == null ? "" : "Seed " + resultado.cenario.seed].filter(Boolean).join(" · ") : "";
  ui["detalhe-titulo"].textContent = resultado ? nomePerfil(resultado) : "Selecione uma conversa";
  ui.perfil.textContent = resultado
    ? [resultado.cenario.nomeCliente, resultado.cenario.variacaoNumero == null ? "" : "Variação " + resultado.cenario.variacaoNumero].filter(Boolean).join(" · ")
    : "Ajuste os filtros ou selecione outra execução.";
  if (!resultado) return;
  const status = veredito(resultado);
  ui.veredito.dataset.status = status;
  const titulo = el("strong", estados[status] + (numero(resultado.avaliacao?.notaGeral) ? " · " + formatarNota(resultado.avaliacao.notaGeral) : ""));
  const criticas = falhas(resultado);
  const motivo = resultado.avaliacao?.motivoReprovacao ?? resultado.avaliacao?.motivo ??
    criticas[0]?.detalhe ?? criticas[0]?.motivo ?? resultado.erro;
  const linha = [titulo];
  if (motivo) linha.push(el("p", motivo));
  if (criticas.length > 1) linha.push(el("p", formatar(criticas.length) + " falhas críticas nesta conversa.", "observacao"));
  ui.veredito.replaceChildren(...linha);
  const anterior = comparacao?.indice.get(chaveComparavel(resultado));
  ui.diferenca.hidden = !estado.comparacao;
  if (estado.comparacao) {
    const notaAtual = resultado.avaliacao?.notaGeral;
    const notaAnterior = anterior?.avaliacao?.notaGeral;
    const delta = numero(notaAtual) && numero(notaAnterior) ? notaAtual - notaAnterior : null;
    ui.diferenca.textContent = anterior
      ? "Comparação: " + estados[veredito(anterior)] + " (" + formatarNota(notaAnterior) + ") → " +
        estados[status] + " (" + formatarNota(notaAtual) + ")" +
        (numero(delta) && delta !== 0 ? " · " + (delta > 0 ? "+" : "") + formatar(delta) + " pontos" : "") +
        " · Falhas críticas " + falhas(anterior).length + " → " + criticas.length
      : "A execução de comparação não contém esta combinação de perfil, variação e seed.";
  }
  renderReplay();
  renderAba();
}

function renderReplay() {
  const replay = estado.replay;
  ui["replay-estado"].textContent = estado.reproduzindo ? "Executando o cenário com o motor local…" : replay?.texto ?? "";
  ui["replay-estado"].dataset.tom = replay?.erro ? "erro" : "";
}

function renderAba() {
  const resultado = entradaAtual()?.relatorio?.resultados[estado.indice];
  if (!resultado) return;
  for (const aba of abas) aba.setAttribute("aria-pressed", String(aba.dataset.aba === estado.aba));
  const aba = abas.find((item) => item.dataset.aba === estado.aba);
  ui["aba-conteudo"].setAttribute("aria-label", aba.textContent);
  const principal = {
    transcricao: renderTranscricao,
    avaliacao: renderAvaliacao,
    eventos: renderEventos,
  }[estado.aba](resultado);
  ui["aba-conteudo"].replaceChildren(principal);
  if (estado.replay?.resultado) {
    const novo = el("details", null, "replay-evidencias");
    novo.append(el("summary", "Nova execução · ver evidências"));
    novo.append({
      transcricao: renderTranscricao,
      avaliacao: renderAvaliacao,
      eventos: renderEventos,
    }[estado.aba](estado.replay.resultado));
    ui["aba-conteudo"].append(novo);
  }
}

function renderTranscricao(resultado) {
  const turnos = lista(resultado.transcricao ?? resultado.turnos);
  if (!turnos.length) return el("p", "Nenhum turno foi registrado nesta conversa.", "sem-dados");
  const ol = el("ol", null, "turnos");
  for (const [indice, turno] of turnos.entries()) {
    if (!objeto(turno)) continue;
    const li = el("li", null, "turno");
    const meta = [turno.etapaConversa ? humanizar(turno.etapaConversa) : "", turno.optOut === true ? "Opt-out" : "", turno.soVoce === true ? "Handoff" : ""].filter(Boolean);
    li.append(el("h3", "Turno " + (turno.turno ?? indice + 1) + (meta.length ? " · " + meta.join(" · ") : "")));
    const falas = el("dl");
    const adicionar = (autor, texto, classe) => {
      if (typeof texto !== "string" || !texto.trim()) return;
      const fala = el("div", null, "fala");
      if (classe) fala.dataset.autor = classe;
      fala.append(el("dt", autor), el("dd", texto));
      falas.append(fala);
    };
    const mensagem = (item) => typeof item === "string" ? item : item?.texto ?? item?.text;
    if (Array.isArray(turno.mensagensCliente ?? turno.falasCliente)) {
      for (const texto of (turno.mensagensCliente ?? turno.falasCliente)) adicionar("Cliente", mensagem(texto));
    } else {
      adicionar("Cliente", turno.falaCliente ?? turno.cliente);
    }
    if (Array.isArray(turno.mensagens)) {
      for (const fala of turno.mensagens) {
        const humana = ["consultor", "humano", "manual"].includes(fala?.origem);
        adicionar(humana ? "Consultor simulado" : "Vez", mensagem(fala), humana ? "" : "vez");
      }
    } else {
      const falaConsultor = mensagem(turno.respostaConsultor);
      for (const fala of lista(turno.respostasBot ?? turno.respostas ?? turno.saidas)) {
        const texto = mensagem(fala);
        if (falaConsultor === texto) continue;
        adicionar("Vez", texto, "vez");
      }
      adicionar("Consultor simulado", falaConsultor);
    }
    if (falas.childElementCount) li.append(falas);
    const intervalo = turno.atrasoMs ?? turno.avancoMs ?? turno.silencioMs;
    if (numero(intervalo) && intervalo > 0) {
      li.append(el("p", "Intervalo simulado de " + formatar(intervalo / 1000) + " s.", "observacao"));
    } else if (!falas.childElementCount) {
      li.append(el("p", turno.tipo === "silencio" ? "Cliente em silêncio." : "Sem mensagens neste turno.", "observacao"));
    }
    if (turno.estadoAnterior || turno.estadoPosterior || lista(turno.acoes).length) {
      li.append(blocoJson("Estado e ações do turno", {
        antes: turno.estadoAnterior,
        depois: turno.estadoPosterior,
        acoes: turno.acoes,
      }));
    }
    ol.append(li);
  }
  return ol.childElementCount ? ol : el("p", "Nenhum turno válido foi incluído nesta conversa.", "sem-dados");
}

function renderAvaliacao(resultado) {
  const area = el("div");
  const avaliacao = resultado.avaliacao;
  if (!objeto(avaliacao)) return el("p", "Ainda não há avaliação registrada para esta conversa.", "sem-dados");
  const pontuacoes = avaliacao.pontuacoes ?? avaliacao.notas ?? {};
  const grade = el("dl", null, "grade-notas");
  for (const [chave, rotulo] of Object.entries(dimensoes)) {
    const nota = pontuacoes[chave];
    const linha = el("div");
    linha.append(el("dt", rotulo), el("dd", formatarNota(objeto(nota) ? nota.nota : nota)));
    grade.append(linha);
  }
  area.append(grade);
  const adicionarAchados = (titulo, itens, classe, vazio) => {
    area.append(el("h3", titulo));
    if (!itens.length) {
      area.append(el("p", vazio, "observacao"));
      return;
    }
    const ul = el("ul", null, "achados " + classe);
    for (const item of itens) {
      const li = el("li");
      if (item?.codigo) li.append(el("strong", humanizar(item.codigo)));
      li.append(el("p", item?.detalhe ?? item?.motivo ?? item?.mensagem ?? (typeof item === "string" ? item : textoJson(item))));
      if (item?.evidencia) li.append(blocoJson("Evidência", item.evidencia));
      ul.append(li);
    }
    area.append(ul);
  };
  adicionarAchados("Falhas críticas", falhas(resultado), "criticos", "Nenhuma falha crítica registrada neste cenário.");
  const avisos = lista(avaliacao.avisos);
  if (avisos.length) adicionarAchados("Ressalvas", avisos, "", "");
  if (avaliacao.semantica) area.append(blocoJson("Avaliação semântica", avaliacao.semantica));
  return area;
}

function blocoJson(rotulo, valor) {
  const detalhe = el("details");
  detalhe.append(el("summary", rotulo), el("pre", textoJson(valor)));
  return detalhe;
}

function renderEventos(resultado) {
  const area = el("div");
  const evidencia = resultado.evidencia ?? resultado.evidencias;
  const estadoFinal = resultado.estadoFinal ?? resultado.estadoInterno ?? resultado.estado ??
    evidencia?.estadoFinal ?? evidencia?.estado ?? resultado.tabelas;
  if (objeto(estadoFinal)) area.append(blocoJson("Estado interno registrado", estadoFinal));
  else if (resultado.avaliacao?.etapaFinal) area.append(el("p", "Etapa final: " + humanizar(resultado.avaliacao.etapaFinal), "observacao"));
  if (resultado.estatisticas) area.append(blocoJson("Contagem de ações", resultado.estatisticas));
  for (const [chave, rotulo] of [
    ["operacoes", "Operações registradas"], ["entregas", "Entregas do gateway"],
    ["rascunhos", "Rascunhos"], ["pendencias", "Fila de atendimento"],
    ["followups", "Seguimentos"], ["consentimentos", "Consentimentos"],
  ]) {
    const itens = resultado[chave] ?? evidencia?.[chave];
    if (lista(itens).length) area.append(blocoJson(rotulo + " (" + formatar(itens.length) + ")", itens));
  }
  const eventos = lista(resultado.eventosObservados ?? resultado.eventos ?? evidencia?.eventos);
  if (!eventos.length) {
    area.append(el("p", "Nenhum evento do motor foi incluído nesta conversa.", "sem-dados"));
    return area;
  }
  const ol = el("ol", null, "eventos");
  for (const evento of eventos) {
    const li = el("li");
    const tipo = humanizar(evento?.tipo ?? evento?.acao ?? "Evento");
    li.append(el("strong", tipo));
    const payload = evento?.payload ?? evento?.dados;
    if (payload?.detalhe ?? evento?.detalhe) li.append(el("p", payload?.detalhe ?? evento.detalhe));
    if (payload && typeof payload === "object") li.append(blocoJson("Dados do evento", payload));
    ol.append(li);
  }
  area.append(ol);
  return area;
}

async function requisitar(rota, opcoes = {}) {
  const { prazoMs = 8_000, ...config } = opcoes;
  const resposta = await fetch(rota, { ...config, signal: AbortSignal.timeout(prazoMs), cache: "no-store" });
  if (!resposta.headers.get("content-type")?.includes("application/json")) throw new Error("O servidor local não retornou JSON.");
  const dados = await resposta.json();
  if (!resposta.ok) throw new Error(dados.erro || "O servidor local recusou a operação.");
  return dados;
}

async function obterRelatorio(item, recarregar = false) {
  if (!item) throw new Error("Selecione uma execução disponível.");
  if (item.relatorio && (!item.remota || !recarregar)) return item.relatorio;
  const dados = await requisitar("/api/execucoes/" + encodeURIComponent(item.id));
  item.relatorio = validarRelatorio(dados.relatorio ?? dados);
  return item.relatorio;
}

async function selecionar(id) {
  estado.carregando = true;
  avisar("Abrindo execução…");
  render();
  try {
    await obterRelatorio(mapa.get(id));
    estado.execucao = id;
    estado.indice = 0;
    estado.comparacao = estado.comparacao === id ? null : estado.comparacao;
    estado.aba = "transcricao";
    estado.replay = null;
    ui.busca.value = "";
    ui.filtro.value = "";
    mensagemAtual();
  } catch (erro) {
    avisar("Falha ao abrir a execução. " + erro.message, "erro");
  } finally {
    estado.carregando = false;
    render();
  }
}

function mensagemAtual() {
  const item = entradaAtual();
  if (!item) {
    avisar(estado.apiDisponivel ? "Nenhuma execução local encontrada." : "Modo de arquivo. Importe um relatório JSON para começar.");
    return;
  }
  const relatorio = item.relatorio;
  const data = item.criadoEm ?? relatorio?.criadoEm ?? relatorio?.metadados?.criadoEm;
  const quando = data == null ? null : new Date(data);
  const fonte = item.remota ? "Execução local" : "Arquivo importado";
  const aviso = item.remota && !estado.apiDisponivel ? " · cópia aberta, servidor indisponível" :
    !item.remota ? " · reprodução disponível em execuções locais" : "";
  const totalEsperado = relatorio?.totalPlanejado ?? relatorio?.totalPrevisto;
  const parcial = numero(totalEsperado) && totalEsperado > relatorio.resultados.length
    ? " · execução parcial (" + formatar(relatorio.resultados.length) + " de " + formatar(totalEsperado) + ")"
    : "";
  avisar(fonte + " · " + nomeExecucao(item) +
    (quando && Number.isFinite(quando.getTime()) ? " · " + dataLocal.format(quando) : "") + aviso + parcial);
}

async function atualizar() {
  if (location.protocol === "file:") {
    mensagemAtual();
    render();
    return;
  }
  estado.carregando = true;
  avisar("Carregando execuções locais…");
  render();
  try {
    const dados = await requisitar("/api/execucoes");
    estado.apiDisponivel = true;
    for (const item of lista(dados.execucoes ?? dados)) {
      if (!objeto(item) || typeof item.id !== "string") continue;
      const anterior = mapa.get(item.id);
      mapa.set(item.id, { ...item, remota: true, relatorio: anterior?.relatorio });
    }
    const atual = entradaAtual();
    if (atual?.remota) await obterRelatorio(atual, true);
    if (!atual) {
      const primeira = Array.from(mapa.values())[0];
      if (primeira) {
        await obterRelatorio(primeira);
        estado.execucao = primeira.id;
      }
    }
    mensagemAtual();
  } catch (erro) {
    estado.apiDisponivel = false;
    avisar(entradaAtual()?.relatorio
      ? "Servidor local indisponível. Os dados carregados continuam visíveis."
      : "Servidor local indisponível. Importe um relatório JSON para começar.", "erro");
  } finally {
    estado.carregando = false;
    render();
  }
}

ui.atualizar.addEventListener("click", atualizar);
ui.execucao.addEventListener("change", (evento) => selecionar(evento.target.value));
ui.comparar.addEventListener("change", async (evento) => {
  const id = evento.target.value;
  try {
    if (id) {
      avisar("Carregando execução de comparação…");
      await obterRelatorio(mapa.get(id));
    }
    if (ui.comparar.value !== id) return;
    estado.comparacao = id || null;
    mensagemAtual();
  } catch (erro) {
    estado.comparacao = null;
    ui.comparar.value = "";
    avisar("Falha ao carregar a comparação. " + erro.message, "erro");
  }
  renderDetalhe();
});
ui.importar.addEventListener("change", async (evento) => {
  const arquivo = evento.target.files[0];
  evento.target.value = "";
  if (!arquivo) return;
  if (arquivo.size > limiteArquivo) {
    avisar("O arquivo excede 32 MB. Exporte e importe um lote menor.", "erro");
    return;
  }
  avisar("Lendo relatório local…");
  try {
    const relatorio = validarRelatorio(JSON.parse(await arquivo.text()));
    const id = "arquivo:" + crypto.randomUUID();
    mapa.set(id, { id, rotulo: arquivo.name, relatorio, remota: false });
    await selecionar(id);
  } catch (erro) {
    avisar("Falha na importação. " + (erro instanceof SyntaxError ? "O arquivo não é um JSON válido." : erro.message), "erro");
  }
});
ui.busca.addEventListener("input", renderLista);
ui.filtro.addEventListener("change", renderLista);
ui.lista.addEventListener("click", (evento) => {
  const botao = evento.target.closest("[data-indice]");
  if (!botao) return;
  estado.indice = Number(botao.dataset.indice);
  estado.replay = null;
  for (const item of ui.lista.querySelectorAll("[data-indice]")) item.setAttribute("aria-current", String(item === botao));
  renderDetalhe();
  if (matchMedia("(max-width: 760px)").matches) {
    ui["detalhe-titulo"].focus({ preventScroll: true });
    ui.detalhe.scrollIntoView({ block: "start" });
  }
});
for (const aba of abas) {
  aba.addEventListener("click", () => {
    estado.aba = aba.dataset.aba;
    renderAba();
  });
}
ui.reproduzir.addEventListener("click", async () => {
  const execucaoId = estado.execucao;
  const indice = estado.indice;
  const resultado = entradaAtual()?.relatorio?.resultados[indice];
  if (!resultado || estado.reproduzindo) return;
  estado.reproduzindo = true;
  estado.replay = null;
  renderDetalhe();
  try {
    const dados = await requisitar("/api/reproduzir", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ execucaoId, cenarioId: identificador(resultado) }),
      prazoMs: 120_000,
    });
    const novo = dados.resultado ?? dados.resultados?.[0] ?? (dados.cenario ? dados : null);
    if (!objeto(novo)) throw new Error("O servidor não retornou a conversa reproduzida.");
    if (estado.execucao === execucaoId && estado.indice === indice) {
      estado.replay = { resultado: novo, texto: "Nova execução · " + estados[veredito(novo)] + " · " + formatarNota(novo.avaliacao?.notaGeral) };
    }
  } catch (erro) {
    if (estado.execucao === execucaoId && estado.indice === indice) estado.replay = { erro: true, texto: "Falha na reprodução. " + erro.message };
  } finally {
    estado.reproduzindo = false;
    renderDetalhe();
  }
});

atualizar();
