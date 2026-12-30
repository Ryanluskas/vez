/*
  ============================================================================
  RECUPERAÇÃO CONTEXTUALIZADA DE OPORTUNIDADES (FOLLOW-UP ÉTICO)

  Nunca insiste após recusa, nunca cria urgência falsa, exige aprovação
  humana durante o piloto e respeita janelas de horário e limite de tentativas.
  ============================================================================
*/

const SITUACOES_VALIDAS = new Set([
  "retorno_agendado",
  "proposta_com_duvidas",
  "documento_esquecido",
  "atendimento_interrompido",
  "simulacao_aguardada",
  "contato_posterior",
]);

const FRASES_BASE = {
  retorno_agendado: "Conforme combinamos, passando só pra saber se ficou mais tranquilo agora pra continuarmos.",
  proposta_com_duvidas: "Passando sem pressa: ficou alguma dúvida sobre a proposta que te mandei?",
  documento_esquecido: "Quando tiver um tempinho, me avisa se conseguiu separar o documento pendente. Se precisar de ajuda pra achar, te explico direitinho.",
  atendimento_interrompido: "Oi! Deixei nossa conversa salva aqui de onde paramos. Quando puder, é só chamar.",
  simulacao_aguardada: "Ainda estou acompanhando a análise da sua simulação aqui e te aviso assim que tiver atualização.",
  contato_posterior: "Oi! Retomando conforme você pediu, sem pressão nenhuma. Quer continuar de onde paramos?",
};

export function gerarSugestaoAcompanhamento({
  situacao = "contato_posterior",
  nomeCliente = null,
  optOut = false,
  recusou = false,
  soVoce = false,
  tentativasEnviadas = 0,
  limiteTentativas = 3,
  autorizadoParaContato = true,
  horaAtual = 14,
  horarioInicio = 8,
  horarioFim = 19,
} = {}) {
  if (optOut || recusou) return { permitido: false, motivo: "opt_out_ou_recusa" };
  if (!autorizadoParaContato) return { permitido: false, motivo: "sem_autorizacao_contato" };
  if (soVoce) return { permitido: false, motivo: "atendimento_humano_ativo" };
  if (tentativasEnviadas >= limiteTentativas) {
    return { permitido: false, motivo: "limite_tentativas_atingido" };
  }
  if (horaAtual < horarioInicio || horaAtual >= horarioFim) {
    return { permitido: false, motivo: "fora_horario_permitido" };
  }

  const chave = SITUACOES_VALIDAS.has(situacao) ? situacao : "contato_posterior";
  const prefixo = nomeCliente && !/^(cliente|usu[aá]rio|contato|desconhecido|null|undefined)$/i.test(nomeCliente.trim())
    ? `${nomeCliente.trim().split(/\s+/)[0]}, `
    : "";
  const corpo = FRASES_BASE[chave];
  const mensagem = prefixo ? `${prefixo}${corpo.charAt(0).toLowerCase()}${corpo.slice(1)}` : corpo;

  return {
    permitido: true,
    situacao: chave,
    mensagem,
    exigeAprovacaoHumana: true,
    acoesDisponiveis: [
      "aprovar",
      "editar_mensagem",
      "adiar",
      "cancelar",
      "encerrar_atendimento",
      "nao_contatar_novamente",
    ],
  };
}
