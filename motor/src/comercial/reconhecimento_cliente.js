/*
  ============================================================================
  PROTOCOLO DE RECONHECIMENTO DE CLIENTES (10 VERIFICACOES)

  Antes de gerar qualquer resposta automatica, o Vez verifica:
    1. Veio de cliente externo?
    2. Foi enviada pelo proprio numero?
    3. Pertence a um grupo?
    4. Telefone (pais + DDD + numero completo) esta em alguma lista autorizada?
    5. Existe registro de abordagem (Bot Master / campanha)?
    6. Qual campanha/lista originou o contato (preserva todas se houver varias)?
    7. Qual foi a ultima mensagem enviada?
    8. Existe atendimento humano ativo?
    9. Existe opt-out / NAO_CONTATAR global (independente da lista/numero)?
   10. Existe conversa anterior ou conflito cadastral de CPF?

  Nunca casa apenas os ultimos 8 digitos entre DDDs diferentes.
  Contatos pessoais, familiares, fornecedores ou fora de campanha NAO sao
  respondidos automaticamente.
  ============================================================================
*/

import {
  normalizarTelefoneCompleto,
  telefonesEquivalentesEstrito,
} from "../../../painel/lib/listas/importador.mjs";
import { ESTADOS_OPERACIONAIS } from "./estados_operacionais.js";
import { ehQuebraGeloIdentidade, ehAbordagem } from "../abordagem.js";

/**
 * Executa as 10 verificacoes de entrada para um evento recebido no WhatsApp.
 */
export function reconhecerClienteEntrada({
  mensagem = {},
  listasClientes = [],
  abordagensMaster = [],
  conversasAnteriores = [],
  optOutsGlobais = new Set(),
  numerosProprios = new Set(),
} = {}) {
  const resultado = {
    autorizadoParaVez: false,
    acao: "ignorar",
    motivo: null,
    estadoSugerido: null,
    telefoneNormalizado: null,
    origensLista: [],
    origemPrincipal: null,
    abordagem: null,
    conversaAnterior: null,
    ultimaMensagemEhQuebraGeloIdentidade: false,
    ultimaMensagemEhAbordagemCompleta: false,
    conflitoCadastralCpf: false,
    cpfsEncontrados: [],
    atendimentoDuplicadoEvitado: false,
    verificacoes: {},
  };

  // 2. Mensagem enviada pelo proprio numero?
  const fromMe = Boolean(mensagem.fromMe || mensagem.direcao === "enviada");
  resultado.verificacoes.enviadaPeloProprioNumero = fromMe;
  if (fromMe) {
    resultado.motivo = "mensagem_propria";
    return resultado;
  }

  // 3. Mensagem de grupo?
  const idChat = String(mensagem.idChat ?? mensagem.remoteJid ?? "");
  const ehGrupo = Boolean(mensagem.ehGrupo || idChat.endsWith("@g.us"));
  resultado.verificacoes.ehGrupo = ehGrupo;
  if (ehGrupo) {
    resultado.motivo = "mensagem_de_grupo";
    return resultado;
  }

  // 1. Cliente externo com telefone completo valido?
  const telInfo = normalizarTelefoneCompleto(mensagem.telefone ?? idChat, mensagem.ddd ?? "");
  resultado.verificacoes.clienteExternoValido = telInfo.valido;
  if (!telInfo.valido) {
    resultado.motivo = `telefone_invalido:${telInfo.motivo}`;
    return resultado;
  }
  resultado.telefoneNormalizado = telInfo.telefone;

  // Bloqueio extra: outro numero da propria operacao (evita loop entre os 4 chips).
  for (const numProprio of numerosProprios) {
    if (telefonesEquivalentesEstrito(numProprio, telInfo.telefone)) {
      resultado.motivo = "numero_proprio_da_operacao";
      return resultado;
    }
  }

  // 9. Opt-out / NAO_CONTATAR global (vale em todas as listas e numeros).
  let estaEmOptOutGlobal = false;
  for (const blocked of optOutsGlobais) {
    if (telefonesEquivalentesEstrito(blocked, telInfo.telefone)) {
      estaEmOptOutGlobal = true;
      break;
    }
  }
  const convMatches = conversasAnteriores.filter((c) =>
    telefonesEquivalentesEstrito(c.telefone, telInfo.telefone)
  );
  const algumaConvOptOut = convMatches.some(
    (c) => c.opt_out === true || c.estado_operacional === ESTADOS_OPERACIONAIS.NAO_CONTATAR
  );
  resultado.verificacoes.optOutOuBloqueioGlobal = estaEmOptOutGlobal || algumaConvOptOut;
  if (estaEmOptOutGlobal || algumaConvOptOut) {
    resultado.acao = "silenciar_opt_out";
    resultado.motivo = "opt_out_global";
    resultado.estadoSugerido = ESTADOS_OPERACIONAIS.NAO_CONTATAR;
    return resultado;
  }

  // 4 e 6. Localiza em TODAS as listas (ativas e historicas) — nunca apenas a mais recente.
  const origens = listasClientes.filter((item) =>
    telefonesEquivalentesEstrito(item.telefone, telInfo.telefone)
  );
  resultado.origensLista = origens;
  resultado.verificacoes.estaEmListaAutorizada = origens.length > 0;

  // 5. Localiza registros de abordagem do Bot Master.
  const abordagensMatch = abordagensMaster
    .filter((a) => telefonesEquivalentesEstrito(a.telefone, telInfo.telefone))
    .sort((a, b) => String(b.enviada_em ?? "").localeCompare(String(a.enviada_em ?? "")));
  resultado.verificacoes.temRegistroAbordagem = abordagensMatch.length > 0;
  resultado.abordagem = abordagensMatch[0] ?? null;

  // Se nao esta em nenhuma lista nem tem abordagem nem conversa comercial -> contato pessoal/externo.
  if (origens.length === 0 && abordagensMatch.length === 0 && convMatches.length === 0) {
    resultado.acao = "ignorar_nao_autorizado";
    resultado.motivo = "contato_fora_de_lista";
    return resultado;
  }

  // 10. Verifica conflito cadastral de CPF entre listas ou registros anteriores.
  const cpfs = new Set();
  for (const o of origens) {
    if (o.cpf) cpfs.add(String(o.cpf).replace(/\D/g, "").padStart(11, "0"));
  }
  for (const c of convMatches) {
    if (c.cpf) cpfs.add(String(c.cpf).replace(/\D/g, "").padStart(11, "0"));
  }
  resultado.cpfsEncontrados = [...cpfs];
  resultado.conflitoCadastralCpf = cpfs.size > 1;
  resultado.verificacoes.conflitoCadastralCpf = resultado.conflitoCadastralCpf;

  // Escolhe a lista de origem principal: prioriza a lista vinculada a ultima abordagem.
  if (resultado.abordagem?.id_lista) {
    resultado.origemPrincipal =
      origens.find((o) => o.id_lista === resultado.abordagem.id_lista) ?? origens[0] ?? null;
  } else {
    resultado.origemPrincipal = origens[0] ?? null;
  }
  resultado.atendimentoDuplicadoEvitado = origens.length > 1;

  // Conversa anterior (reaproveita para evitar atendimento duplicado).
  const conversaPrincipal =
    convMatches.sort((a, b) => String(b.atualizado_em ?? "").localeCompare(String(a.atualizado_em ?? "")))[0] ??
    null;
  resultado.conversaAnterior = conversaPrincipal;
  resultado.verificacoes.temConversaAnterior = Boolean(conversaPrincipal);

  // 8. Atendimento humano ativo?
  const humanoAtivo = Boolean(
    conversaPrincipal?.so_voce === true ||
      conversaPrincipal?.estado_operacional === ESTADOS_OPERACIONAIS.ATENDIMENTO_HUMANO
  );
  resultado.verificacoes.atendimentoHumanoAtivo = humanoAtivo;
  if (humanoAtivo) {
    resultado.acao = "aguardar_humano";
    resultado.motivo = "atendimento_humano_ativo";
    resultado.estadoSugerido = ESTADOS_OPERACIONAIS.ATENDIMENTO_HUMANO;
    return resultado;
  }

  // Conflito de CPF exige conferencia humana antes de qualquer atendimento automatico!
  if (resultado.conflitoCadastralCpf) {
    resultado.acao = "escalar_humano";
    resultado.motivo = "conflito_cadastral_cpf";
    resultado.estadoSugerido = ESTADOS_OPERACIONAIS.ATENDIMENTO_HUMANO;
    return resultado;
  }

  // 7. Ultima mensagem enviada (identidade vs abordagem completa).
  const ultimaEnviada =
    mensagem.ultimaMensagemEnviada ??
    resultado.abordagem?.mensagem_enviada ??
    conversaPrincipal?.ultima_enviada ??
    "";
  resultado.ultimaMensagemEhQuebraGeloIdentidade = ehQuebraGeloIdentidade(ultimaEnviada);
  resultado.ultimaMensagemEhAbordagemCompleta = ehAbordagem(ultimaEnviada);
  resultado.verificacoes.ultimaMensagemClassificada = Boolean(ultimaEnviada);

  resultado.autorizadoParaVez = true;
  resultado.acao = "assumir_atendimento";
  resultado.motivo = resultado.abordagem
    ? "resposta_pos_abordagem"
    : conversaPrincipal
      ? "retomada_conversa"
      : "cliente_de_lista";
  resultado.estadoSugerido = ESTADOS_OPERACIONAIS.RESPONDEU;
  return resultado;
}
