/*
  ============================================================================
  CÉREBRO COMERCIAL — ESTADO ESTRUTURADO PERSISTENTE (MISSÃO 04.2)

  Produz e persiste os 12 campos estruturados antes de cada resposta.
  REGRA ESTRITA: nunca armazena raciocínio interno privado do modelo
  (chain-of-thought/thinking/reasoning). Persiste apenas decisões,
  evidências observáveis e justificativas comerciais resumidas.
  ============================================================================
*/

import fs from "node:fs";
import path from "node:path";

const CHAVES_PROIBIDAS_COT = new Set([
  "thinking",
  "chainOfThought",
  "chain_of_thought",
  "raciocinioInterno",
  "raciocinio_interno",
  "reasoning",
  "privateReasoning",
  "thought",
]);

/**
 * Remove recursivamente qualquer chave de raciocínio interno privado antes de
 * gravar em disco ou banco.
 */
export function sanitizarSemRaciocinioPrivado(valor) {
  if (Array.isArray(valor)) {
    return valor.map(sanitizarSemRaciocinioPrivado);
  }
  if (!valor || typeof valor !== "object") {
    return valor;
  }
  const limpo = {};
  for (const [k, v] of Object.entries(valor)) {
    if (CHAVES_PROIBIDAS_COT.has(k)) continue;
    limpo[k] = sanitizarSemRaciocinioPrivado(v);
  }
  return limpo;
}

function dedup(lista = []) {
  return [...new Set((Array.isArray(lista) ? lista : []).filter(Boolean))];
}

/**
 * Constrói a representação estruturada de 12 campos + evidências observáveis
 * e justificativa comercial resumida.
 */
export function construirEstadoCerebro({
  idConversa = "sem_id",
  conversa = {},
  memoria = {},
  mensagem = "",
  analiseObjecao = null,
  sinalFechamento = null,
  estrategiaEscolhida = null,
  estadoAnterior = null,
  preferenciaComunicacao = null,
  versaoEstrategia = "v1.0.0",
} = {}) {
  const anterior = estadoAnterior && typeof estadoAnterior === "object" ? estadoAnterior : {};

  const confirmadas = [...(anterior.informacoesConfirmadas || [])];
  if (memoria?.nome) confirmadas.push(`nome:${memoria.nome}`);
  if (memoria?.banco) confirmadas.push(`banco:${memoria.banco}`);
  if (memoria?.convenio) confirmadas.push(`convenio:${memoria.convenio}`);
  if (memoria?.simulacao?.status === "validada") confirmadas.push("simulacao_validada");
  if (Array.isArray(memoria?.documentosRecebidos)) {
    for (const d of memoria.documentosRecebidos) confirmadas.push(`doc:${d}`);
  }

  const identidadeConfirmada = Boolean(
    anterior.identidadeConfirmada ||
      conversa?.identidade_confirmada ||
      memoria?.identidadeConfirmada ||
      estrategiaEscolhida?.confirmaIdentidade
  );
  const jaSeApresentou = Boolean(
    anterior.jaSeApresentou ||
      conversa?.ja_se_apresentou ||
      estrategiaEscolhida?.apresentacaoRealizada
  );

  const perguntasRespondidasSet = new Set([
    ...(anterior.perguntasRespondidas || []),
    ...(estrategiaEscolhida?.perguntasRespondidasAgora || []),
  ]);
  const perguntasPendentesSet = new Set(anterior.perguntasPendentes || []);
  for (const p of estrategiaEscolhida?.novasPerguntas || []) {
    if (p) perguntasPendentesSet.add(p);
  }
  for (const r of estrategiaEscolhida?.perguntasRespondidasAgora || []) {
    perguntasPendentesSet.delete(r);
  }

  const autorizacoes = [...(anterior.autorizacoesExistentes || [])];
  if (sinalFechamento?.estagio === "autorizacao" && !analiseObjecao?.exigeRespeitoRecusa) {
    autorizacoes.push(sinalFechamento.escopoAutorizacao || "simulacao");
  }
  if (memoria?.autorizouSimulacao) autorizacoes.push("simulacao");
  if (memoria?.autorizouUsoMargem) autorizacoes.push("uso_margem");
  if (memoria?.autorizouListaDocumental) autorizacoes.push("lista_documental");
  if (estrategiaEscolhida?.autorizacaoRegistrada) autorizacoes.push(estrategiaEscolhida.autorizacaoRegistrada);

  const autorizacoesDedup = dedup(autorizacoes);
  const autSimAnterior = anterior.autorizacaoSimulacao || {};
  const autSimConcedida = Boolean(autSimAnterior.concedida || autorizacoesDedup.includes("simulacao"));
  const dadosFaltantesSim = estrategiaEscolhida?.dadosFaltantesSimulacao ?? autSimAnterior.dadosFaltantes ?? [];
  const dadosDisponiveisSim = estrategiaEscolhida?.dadosDisponiveisSimulacao ?? autSimAnterior.dadosDisponiveis ?? [];
  const solicitacaoAllana =
    estrategiaEscolhida?.solicitacaoAllanaPreparada || autSimAnterior.solicitacaoAllanaPreparada || null;
  const statusAllana =
    estrategiaEscolhida?.statusAllana ||
    autSimAnterior.statusAllana ||
    (solicitacaoAllana ? "preparada_aguardando_envio" : autSimConcedida ? "aguardando_dados" : "nao_solicitada");

  const docAnterior = anterior.documentacao || {};
  const docsObrigatorios = [
    "documento_identidade",
    "comprovante_residencia",
    "contracheque",
    "dados_bancarios_santander",
  ];
  const normalizarTipoDoc = (t) => (t === "contracheque_ou_extrato" ? "contracheque" : t);

  const estadosDocs = {};
  for (const tipo of docsObrigatorios) {
    estadosDocs[tipo] = docAnterior.estadosPorTipo?.[tipo]
      ? structuredClone(docAnterior.estadosPorTipo[tipo])
      : { tipo, status: "pendente", arquivoId: null, mimeType: null, motivoRejeicao: null, atualizadoEm: null };
  }

  // Preserva compatibilidade com lista explícita de documentos já validados na memória
  for (const d of Array.isArray(memoria?.documentosRecebidos) ? memoria.documentosRecebidos : []) {
    const tipo = normalizarTipoDoc(typeof d === "string" ? d : d?.tipo);
    if (!docsObrigatorios.includes(tipo)) continue;
    if (typeof d === "string") {
      // Compatibilidade somente para fluxos legados sem `exigirArquivoReal`
      if (!memoria?.exigirArquivoReal) {
        estadosDocs[tipo] = { tipo, status: "validado", arquivoId: `legado_${tipo}`, mimeType: null, motivoRejeicao: null, atualizadoEm: new Date().toISOString() };
      }
      continue;
    }
    if (d.status === "rejeitado") {
      estadosDocs[tipo] = { tipo, status: "rejeitado", arquivoId: d.arquivoId || null, mimeType: d.mimeType || null, motivoRejeicao: d.motivoRejeicao || "documento_ilegivel_ou_incorreto", atualizadoEm: new Date().toISOString() };
    } else if (d.arquivoId || tipo === "dados_bancarios_santander") {
      estadosDocs[tipo] = { tipo, status: d.status || "validado", arquivoId: d.arquivoId || null, mimeType: d.mimeType || null, motivoRejeicao: null, atualizadoEm: new Date().toISOString() };
    }
  }

  // Atualiza também a partir de eventos processados pelo planejador no turno atual
  if (estrategiaEscolhida?.estadosDocumentosAtualizados) {
    for (const [k, v] of Object.entries(estrategiaEscolhida.estadosDocumentosAtualizados)) {
      if (docsObrigatorios.includes(k) && v) estadosDocs[k] = structuredClone(v);
    }
  }

  const docsRecebidos = docsObrigatorios.filter((t) =>
    ["recebido_arquivo", "classificado", "validado"].includes(estadosDocs[t].status)
  );
  const docsRejeitados = docsObrigatorios.filter((t) => estadosDocs[t].status === "rejeitado");
  const docsPendentes = docsObrigatorios.filter((t) => !docsRecebidos.includes(t));

  const documentacao = {
    solicitada: Boolean(
      docAnterior.solicitada ||
        estrategiaEscolhida?.estrategia === "coletar_e_preparar_crm" ||
        estrategiaEscolhida?.estrategia === "solicitar_documentacao"
    ),
    obrigatorios: docsObrigatorios,
    estadosPorTipo: estadosDocs,
    recebidos: docsRecebidos,
    rejeitados: docsRejeitados,
    pendentes: docsPendentes,
    completa: docsPendentes.length === 0 && docsRejeitados.length === 0,
    textoCorrentista: estrategiaEscolhida?.textoCorrentista || docAnterior.textoCorrentista || null,
    dossieCrmPronto: Boolean(estrategiaEscolhida?.dossieCrmPronto || docAnterior.dossieCrmPronto),
    revisaoHumanaSolicitada: Boolean(estrategiaEscolhida?.revisaoHumanaSolicitada || docAnterior.revisaoHumanaSolicitada),
  };

  const desconhecidas = [];
  if (!memoria?.banco && !memoria?.simulacao?.banco) desconhecidas.push("banco_contrato");
  if (!memoria?.convenio) desconhecidas.push("convenio");
  if (memoria?.simulacao?.status !== "validada") desconhecidas.push("resultado_simulacao_oficial");
  if (!memoria?.memoria_comercial?.condicoes_confirmadas) desconhecidas.push("aceite_informado_condicoes");

  const objecoes = [...(anterior.objecoesIdentificadas || [])];
  if (analiseObjecao?.categoria) objecoes.push(analiseObjecao.categoria);

  const duvidasPendentes = new Set(anterior.duvidasPendentes || []);
  if (analiseObjecao?.duvidaPrincipal) {
    duvidasPendentes.add(analiseObjecao.duvidaPrincipal);
  }
  if (estrategiaEscolhida?.resolveDuvida) {
    duvidasPendentes.delete(estrategiaEscolhida.resolveDuvida);
  }

  const estrategiasUtilizadas = [...(anterior.estrategiasUtilizadas || [])];
  if (estrategiaEscolhida?.estrategia) {
    estrategiasUtilizadas.push(estrategiaEscolhida.estrategia);
  }

  const prefCanal =
    preferenciaComunicacao ||
    conversa?.preferencia_canal ||
    anterior.preferenciaComunicacao ||
    "automatico";

  let objetivoDeclarado = memoria?.objetivo || anterior.objetivoDeclarado || "nao_declarado";
  if (analiseObjecao?.categoria === "interesse_reduzir_parcela") {
    objetivoDeclarado = "reduzir_parcela";
  } else if (analiseObjecao?.categoria === "interesse_obter_valor") {
    objetivoDeclarado = "obter_valor_troco";
  }

  let etapaNegociacao = conversa?.etapa || conversa?.estagio || anterior.etapaNegociacao || "abordagem";
  if (conversa?.opt_out || analiseObjecao?.categoria === "opt_out") {
    etapaNegociacao = "encerrado_opt_out";
  } else if (analiseObjecao?.categoria === "recusa_encerramento") {
    etapaNegociacao = "encerrado_recusa";
  } else if (conversa?.so_voce || analiseObjecao?.exigeHumano) {
    etapaNegociacao = "aguardando_ryan";
  } else if (sinalFechamento?.estagio === "aceite_informado") {
    etapaNegociacao = "formalizacao_pendente_conferencia";
  } else if (sinalFechamento?.estagio === "escolha_proposta") {
    etapaNegociacao = "proposta_escolhida";
  } else if (sinalFechamento?.estagio === "interesse") {
    etapaNegociacao = "interesse_em_avancar";
  } else if (analiseObjecao?.categoria) {
    etapaNegociacao = "tratamento_objecao";
  }

  const intencaoAtual =
    analiseObjecao?.categoria ||
    (sinalFechamento?.estagio && sinalFechamento.estagio !== "nenhum"
      ? `sinal_${sinalFechamento.estagio}`
      : anterior.intencaoAtual || "conversa_geral");

  const confiancaRaw =
    typeof estrategiaEscolhida?.confianca === "number"
      ? estrategiaEscolhida.confianca
      : typeof analiseObjecao?.confianca === "number"
        ? analiseObjecao.confianca
        : 0.65;
  const grauConfianca = Math.round(Math.max(0, Math.min(1, confiancaRaw)) * 1000) / 1000;

  const evidenciasObservaveis = dedup([
    ...(analiseObjecao?.evidencias || []),
    ...(sinalFechamento?.evidencias || []),
    mensagem ? `msg_chars:${String(mensagem).trim().length}` : null,
  ]).slice(0, 12);

  return sanitizarSemRaciocinioPrivado({
    idConversa,
    versaoEstrategia,
    identidadeConfirmada,
    jaSeApresentou,
    perguntasPendentes: [...perguntasPendentesSet],
    perguntasRespondidas: [...perguntasRespondidasSet],
    autorizacaoSimulacao: {
      concedida: autSimConcedida,
      timestamp: autSimConcedida ? (autSimAnterior.timestamp || new Date().toISOString()) : null,
      dadosDisponiveis: dedup(dadosDisponiveisSim),
      dadosFaltantes: dedup(dadosFaltantesSim),
      solicitacaoAllanaPreparada: solicitacaoAllana,
      statusAllana,
    },
    propostaAtual: memoria?.simulacao?.status === "validada" ? memoria.simulacao : (anterior.propostaAtual || null),
    documentacao,
    // 12 campos obrigatórios
    intencaoAtual,
    objetivoDeclarado,
    etapaNegociacao,
    informacoesConfirmadas: dedup(confirmadas),
    informacoesDesconhecidas: dedup(desconhecidas),
    duvidasPendentes: [...duvidasPendentes],
    objecoesIdentificadas: dedup(objecoes),
    autorizacoesExistentes: autorizacoesDedup,
    preferenciaComunicacao: prefCanal,
    estrategiasUtilizadas: estrategiasUtilizadas.slice(-20),
    proximaAcaoRecomendada:
      estrategiaEscolhida?.estrategia ||
      (analiseObjecao?.exigeHumano ? "encaminhar_humano" : "responder_duvida_direta"),
    grauConfianca,
    // Evidências observáveis e justificativa comercial resumida (sem CoT privado)
    evidenciasObservaveis,
    justificativaComercialResumida:
      estrategiaEscolhida?.justificativaResumida ||
      `Intenção=${intencaoAtual}; etapa=${etapaNegociacao}; objetivo=${objetivoDeclarado}.`,
    atualizadoEm: new Date().toISOString(),
  });
}

function gravarAtomico(arquivo, dados) {
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const tmp = `${arquivo}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(dados, null, 2), "utf8");
  fs.renameSync(tmp, arquivo);
}

/**
 * Repositório persistente do Cérebro Comercial com fila de concorrência por
 * conversa e gravação atômica (sobrevive a reinicializações e retomadas).
 */
export function criarRepositorioCerebro({
  arquivoEstado = null,
  supabase = null,
  userId = null,
} = {}) {
  const mapaMemoria = new Map();
  const filas = new Map();

  function carregarDisco() {
    if (!arquivoEstado || !fs.existsSync(arquivoEstado)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(arquivoEstado, "utf8"));
      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed)) {
          mapaMemoria.set(k, sanitizarSemRaciocinioPrivado(v));
        }
      }
    } catch {
      // Estado corrompido nunca derruba o atendimento
    }
  }

  carregarDisco();

  function persistirDisco() {
    if (!arquivoEstado) return;
    const obj = {};
    for (const [k, v] of mapaMemoria.entries()) obj[k] = v;
    gravarAtomico(arquivoEstado, obj);
  }

  async function comFila(idConversa, fn) {
    const chave = String(idConversa || "default");
    const anterior = filas.get(chave) || Promise.resolve();
    const proximo = anterior.then(fn, fn);
    filas.set(
      chave,
      proximo.finally(() => {
        if (filas.get(chave) === proximo) filas.delete(chave);
      })
    );
    return proximo;
  }

  return {
    async obter(idConversa) {
      const chave = String(idConversa || "default");
      if (mapaMemoria.has(chave)) return mapaMemoria.get(chave);
      if (supabase && userId) {
        const { data, error } = await supabase
          .from("estado_cerebro_comercial")
          .select("estado_json")
          .eq("user_id", userId)
          .eq("id_conversa", chave)
          .maybeSingle();
        if (!error && data?.estado_json) {
          const limpo = sanitizarSemRaciocinioPrivado(data.estado_json);
          mapaMemoria.set(chave, limpo);
          return limpo;
        }
      }
      return null;
    },

    async salvar(idConversa, estado) {
      const chave = String(idConversa || "default");
      return comFila(chave, async () => {
        const limpo = sanitizarSemRaciocinioPrivado(estado);
        mapaMemoria.set(chave, limpo);
        persistirDisco();
        if (supabase && userId) {
          const { error } = await supabase.from("estado_cerebro_comercial").upsert(
            {
              user_id: userId,
              id_conversa: chave,
              intencao_atual: limpo.intencaoAtual,
              objetivo_declarado: limpo.objetivoDeclarado,
              etapa_negociacao: limpo.etapaNegociacao,
              estado_json: limpo,
              grau_confianca: limpo.grauConfianca,
              versao_estrategia: limpo.versaoEstrategia || "v1.0.0",
              atualizado_em: new Date().toISOString(),
            },
            { onConflict: "user_id,id_conversa" }
          );
          if (error) {
            throw new Error(`Falha ao persistir estado_cerebro_comercial: ${error.message}`);
          }
        }
        return limpo;
      });
    },

    listarTodos() {
      return [...mapaMemoria.values()];
    },

    recarregar() {
      mapaMemoria.clear();
      carregarDisco();
    },
  };
}
