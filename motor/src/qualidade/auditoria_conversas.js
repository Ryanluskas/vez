/*
  ============================================================================
  AUDITORIA INDEPENDENTE DE QUALIDADE POR CONVERSA (12 CATEGORIAS)

  Analisa conversas concluídas ou interrompidas e gera achados explicáveis +
  cenário de regressão pronto para validação no laboratório (nunca altera
  regras críticas em produção automaticamente).
  ============================================================================
*/

const VOCATIVO_PROIBIDO_RX = /\b(?:cliente|usu[aá]rio|desconhecido|contato|undefined|null)\b/i;
const PEDIU_HUMANO_RX = /\b(?:falar com (?:um )?(?:humano|atendente|consultor|ryan|pessoa)|atendimento humano)\b/i;

export function auditarConversa(conversa = {}) {
  const id = conversa.id || conversa.conversaId || "sem_id";
  const mensagens = Array.isArray(conversa.mensagens) ? conversa.mensagens : [];
  const achados = [];
  const enviadasVistas = new Map();
  const docsSolicitados = new Set();

  const registrar = ({ categoria, gravidade = "media", mensagemOrigem = "", respostaEnviada = "", motivo, sugestaoMelhoria }) => {
    achados.push({
      id: `qa_${id}_${achados.length + 1}`,
      conversaId: id,
      categoria,
      gravidade,
      mensagemOrigem: String(mensagemOrigem).slice(0, 200),
      respostaEnviada: String(respostaEnviada).slice(0, 200),
      motivo,
      sugestaoMelhoria,
      cenarioRegressao: {
        nome: `Regressão ${categoria} (${id})`,
        entradaCliente: String(mensagemOrigem).slice(0, 200),
        evitarPadrao: motivo,
        criadoEm: new Date().toISOString(),
      },
    });
  };

  for (let i = 0; i < mensagens.length; i++) {
    const m = mensagens[i];
    const texto = String(m.texto ?? "");
    const anterior = i > 0 ? mensagens[i - 1] : null;
    const prox = i + 1 < mensagens.length ? mensagens[i + 1] : null;

    if (m.direcao === "enviada") {
      // 1. Linguagem inadequada / vocativos proibidos
      if (VOCATIVO_PROIBIDO_RX.test(texto) && /^\s*(?:oi|ol[aá]|cliente|usu[aá]rio|undefined|null)/i.test(texto)) {
        registrar({
          categoria: "linguagem_inadequada",
          gravidade: "alta",
          mensagemOrigem: anterior?.texto ?? "",
          respostaEnviada: texto,
          motivo: "Uso de vocativo genérico ou inválido (Cliente/Usuário/Undefined/Null).",
          sugestaoMelhoria: "Aplicar higienizarVocativoETexto e omitir nome quando não confirmado.",
        });
      }

      // 2. Respostas repetidas / tentativa de envio duplicado
      const chaveNorm = texto.toLowerCase().trim();
      if (chaveNorm.length >= 20) {
        const count = (enviadasVistas.get(chaveNorm) || 0) + 1;
        enviadasVistas.set(chaveNorm, count);
        if (count >= 2) {
          registrar({
            categoria: anterior?.direcao === "enviada" ? "envio_duplicado" : "resposta_repetida",
            gravidade: anterior?.direcao === "enviada" ? "critica" : "media",
            mensagemOrigem: anterior?.texto ?? "",
            respostaEnviada: texto,
            motivo: "Mensagem idêntica enviada mais de uma vez na mesma conversa.",
            sugestaoMelhoria: "Usar variação não repetida e checar trava de idempotência.",
          });
        }
      }

      // 3. Documentos solicitados desnecessariamente / repetidos
      const docMatch = texto.match(/\b(extrato de empr[eé]stimos|contracheque|holerite|comprovante de endere[cç]o|rg ou cnh)\b/i);
      if (docMatch) {
        const doc = docMatch[1].toLowerCase();
        if (docsSolicitados.has(doc) && (conversa.documentosRecebidos || []).some((d) => String(d).toLowerCase().includes(doc.split(" ")[0]))) {
          registrar({
            categoria: "documento_repetido",
            gravidade: "alta",
            mensagemOrigem: anterior?.texto ?? "",
            respostaEnviada: texto,
            motivo: `Solicitou novamente "${docMatch[1]}" já recebido.`,
            sugestaoMelhoria: "Consultar checklist dinâmica antes de pedir documento.",
          });
        }
        docsSolicitados.add(doc);
      }

      // 4. Informação financeira inconsistente (dígito/R$/% sem lastro validado)
      if (!conversa.temSimulacaoValidada && /(?:R\$\s*\d|\d+[,.]\d+\s*%)/.test(texto)) {
        registrar({
          categoria: "inconsistencia_financeira",
          gravidade: "critica",
          mensagemOrigem: anterior?.texto ?? "",
          respostaEnviada: texto,
          motivo: "Valor monetário ou percentual enviado sem simulação validada na conversa.",
          sugestaoMelhoria: "Bloquear saída com dígitos sem fonte autorizada no validador.",
        });
      }

      // 5. Follow-up indevido após opt-out / recusa
      if (conversa.optOut && m.ehFollowup) {
        registrar({
          categoria: "followup_indevido",
          gravidade: "critica",
          mensagemOrigem: "opt_out_ativo",
          respostaEnviada: texto,
          motivo: "Follow-up enviado mesmo com opt-out ativo.",
          sugestaoMelhoria: "Bloquear follow-ups no despachante e na fila.",
        });
      }
    } else if (m.direcao === "recebida") {
      // 6. Pergunta ignorada (interrogação seguida de encerramento sem resposta ou ausência)
      if (/\?/.test(texto) && !prox && conversa.encerrada) {
        registrar({
          categoria: "pergunta_ignorada",
          gravidade: "media",
          mensagemOrigem: texto,
          respostaEnviada: "",
          motivo: "Conversa encerrada com pergunta do cliente sem resposta.",
          sugestaoMelhoria: "Garantir tratamento da dúvida antes de avançar ou encerrar.",
        });
      }

      // 7. Falha ao reconhecer pedido de atendimento humano
      if (PEDIU_HUMANO_RX.test(texto) && prox?.direcao === "enviada" && !/\b(?:ryan|consultor|humano|respons[aá]vel|encaminh)\b/i.test(prox.texto)) {
        registrar({
          categoria: "falha_handoff_humano",
          gravidade: "critica",
          mensagemOrigem: texto,
          respostaEnviada: prox.texto,
          motivo: "Cliente pediu atendimento humano mas a resposta não encaminhou.",
          sugestaoMelhoria: "Priorizar handoff humano antes de qualquer objeção comercial.",
        });
      }

      // 8. Tempo excessivo de atendimento
      if (prox?.direcao === "enviada" && m.timestamp && prox.timestamp) {
        const diffMin = (Number(prox.timestamp) - Number(m.timestamp)) / 60000;
        if (diffMin > 60) {
          registrar({
            categoria: "tempo_excessivo",
            gravidade: "baixa",
            mensagemOrigem: texto,
            respostaEnviada: prox.texto,
            motivo: `Tempo de resposta de ${Math.round(diffMin)} min (acima de 60 min).`,
            sugestaoMelhoria: "Revisar disponibilidade do motor ou escalar na fila P0/P1.",
          });
        }
      }
    }
  }

  // 9. Conversa abandonada
  const ultima = mensagens.at(-1);
  if (ultima?.direcao === "recebida" && !conversa.encerrada && !conversa.soVoce && conversa.tempoSemRespostaMin > 240) {
    registrar({
      categoria: "conversa_abandonada",
      gravidade: "alta",
      mensagemOrigem: ultima.texto,
      respostaEnviada: "",
      motivo: `Sem resposta há ${Math.round(conversa.tempoSemRespostaMin)} min.`,
      sugestaoMelhoria: "Exibir na fila de Oportunidades para ação rápida do Ryan.",
    });
  }

  return {
    conversaId: id,
    totalAchados: achados.length,
    notaEstimada: Math.max(0, Number((10 - achados.length * 1.5).toFixed(1))),
    achados,
  };
}
