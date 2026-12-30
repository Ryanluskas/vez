import {
  ESTADOS_ENVIO,
  LEASE_OPERACAO_ENVIO_MS,
  calcularHashTextoEnvio,
  normalizarDestinoEnvio,
} from "./persistencia_envios.js";

const ORIGENS = new Map([
  ["rascunho", { tabela: "rascunhos", status: "aprovado" }],
  ["followup", { tabela: "solicitacoes_followup", status: "aprovada" }],
]);

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const TEM_PITCH_COMERCIAL =
  /\b(?:aproveit|oportunidade|taxa\s+especial|n[aã]o\s+perca|proposta\s+de\s+cr[eé]dito|aceite\s+esta\s+proposta|responda\s+sim|contrat(?:ar|e|ação)|depositar\s+dinheiro|receber\s+dinheiro|liber(?:ar|ação)\s+(?:de\s+)?cr[eé]dito)\b/i;
const EH_CONFIRMACAO_OPTOUT =
  /\b(?:descadastrado|cancelamento\s+confirmado|retirado\s+da\s+base|retirado\s+da\s+lista|n[aã]o\s+receber[aá]\s+mais)\b/i;
const PEDE_DOCUMENTOS = /\b(?:contracheque|rg|cnh|document(?:o|os)|holerite)\b/i;
const DATA_SIMULACAO_ISO = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

const negar = (motivo) => ({ permitido: false, motivo });
const textoPreenchido = (valor) => typeof valor === "string" && valor.trim().length > 0;
const uuidValido = (valor) => typeof valor === "string" && UUID.test(valor);

export async function verificarBarreiraPreSocket({ destino, texto, operacaoEnvio } = {}) {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return negar("configuracao_postgresql_ausente");

  const { userId, idConversa, chaveOperacao, tipoOrigem, idOrigem, workerId } = operacaoEnvio ?? {};
  const origem = ORIGENS.get(tipoOrigem);
  if (
    !origem ||
    ![userId, idConversa, idOrigem].every(uuidValido) ||
    ![chaveOperacao, workerId, destino, texto].every(textoPreenchido)
  ) {
    return negar("identificadores_de_envio_ausentes_ou_invalidos");
  }

  try {
    const endereco = new URL(url);
    if (!["postgres:", "postgresql:"].includes(endereco.protocol) || !endereco.hostname || endereco.pathname.length < 2) {
      return negar("configuracao_postgresql_invalida");
    }

    const { Client } = await import("pg");
    const cliente = new Client({
      connectionString: url,
      connectionTimeoutMillis: 3000,
      statement_timeout: 2500,
      query_timeout: 3000,
    });
    // Erros assíncronos da conexão também invalidam a leitura.
    let falhaConexao = false;
    cliente.on("error", () => { falhaConexao = true; });

    const pedeDocumentos = PEDE_DOCUMENTOS.test(texto);
    let resultado;
    try {
      await cliente.connect();
      // Um SELECT usa a mesma visão do banco para conversa, ledger e origem.
      // Os nomes de tabela vêm apenas do mapa de origens suportadas.
      resultado = await cliente.query(
        `SELECT (c.opt_out OR EXISTS (
                  SELECT 1 FROM public.conversas outra
                  WHERE outra.user_id = c.user_id AND outra.id <> c.id AND outra.opt_out IS TRUE
                    AND regexp_replace(outra.telefone, '[^0-9]', '', 'g') IN (
                      regexp_replace(c.telefone, '[^0-9]', '', 'g'),
                      CASE WHEN length(regexp_replace(c.telefone, '[^0-9]', '', 'g')) IN (10,11)
                        THEN '55' || regexp_replace(c.telefone, '[^0-9]', '', 'g')
                        WHEN regexp_replace(c.telefone, '[^0-9]', '', 'g') ~ '^55[0-9]{10,11}$'
                        THEN substring(regexp_replace(c.telefone, '[^0-9]', '', 'g') from 3) END
                    )
                )) AS opt_out, c.atender, c.seguir, c.so_voce, c.estagio, c.etapa,
                op.id AS operacao_id, op.estado, op.worker_id, op.destino, op.texto_hash,
                op.enviando_em > statement_timestamp() - ($6::integer * interval '1 millisecond') AS lease_valida,
                o.id AS origem_id, o.status AS origem_status
                ${pedeDocumentos ? ", m.simulacao" : ""}
         FROM public.conversas AS c
         LEFT JOIN public.operacoes_envio AS op
           ON op.user_id = c.user_id AND op.id_conversa = c.id AND op.chave_operacao = $3
          AND op.tipo_origem = $4 AND op.id_origem = $5::text
         LEFT JOIN public.${origem.tabela} AS o
           ON o.user_id = c.user_id AND o.id_conversa = c.id AND o.id = $5::text::uuid
         ${pedeDocumentos ? "LEFT JOIN public.memoria AS m ON m.id_conversa = c.id AND m.user_id = c.user_id" : ""}
         WHERE c.user_id = $1 AND c.id = $2`,
        [userId, idConversa, chaveOperacao, tipoOrigem, idOrigem, LEASE_OPERACAO_ENVIO_MS],
      );
    } finally {
      await cliente.end();
    }

    if (falhaConexao) return negar("falha_verificacao_pre_socket");
    if (resultado?.rowCount === 0 && resultado.rows?.length === 0) return negar("conversa_nao_encontrada");
    if (resultado?.rowCount !== 1 || !Array.isArray(resultado.rows) || resultado.rows.length !== 1) {
      return negar("resultado_postgresql_inesperado");
    }

    const linha = resultado.rows[0];
    if (!linha || ![linha.opt_out, linha.atender, linha.seguir, linha.so_voce].every((v) => typeof v === "boolean")) {
      return negar("resultado_postgresql_inesperado");
    }
    if (!uuidValido(linha.operacao_id)) return negar("operacao_nao_encontrada");
    if (!uuidValido(linha.origem_id)) return negar("origem_nao_encontrada");
    if (linha.estado !== ESTADOS_ENVIO.ENVIANDO) return negar("estado_de_operacao_invalido");
    if (linha.worker_id !== workerId) return negar("fencing_token_divergente");
    if (linha.lease_valida !== true) return negar("lease_expirada_ou_invalida");
    if (linha.origem_status !== origem.status) return negar("origem_sem_aprovacao");
    if (
      linha.destino !== normalizarDestinoEnvio(destino) ||
      linha.texto_hash !== calcularHashTextoEnvio(texto)
    ) {
      return negar("conteudo_ou_destino_divergente");
    }

    const ehOptOutLegitimo = EH_CONFIRMACAO_OPTOUT.test(texto) && !TEM_PITCH_COMERCIAL.test(texto);
    if (!ehOptOutLegitimo) {
      if (linha.opt_out) return negar("opt_out_pre_socket");
      if (!linha.atender || !linha.seguir || linha.so_voce || linha.estagio === "aguardando_voce" || linha.etapa === "perdido") {
        return negar("atendimento_humano_pre_socket");
      }
    }

    if (pedeDocumentos) {
      const validade = linha.simulacao?.expiraEm;
      if (!validade) return negar("documentos_sem_simulacao_pre_socket");
      const validadeIso = String(validade).trim();
      if (!DATA_SIMULACAO_ISO.test(validadeIso)) return negar("documentos_data_invalida_pre_socket");
      const expiraMs = new Date(validadeIso).getTime();
      if (!Number.isFinite(expiraMs) || Date.now() > expiraMs) return negar("documentos_expirada_pre_socket");
    }

    return { permitido: true };
  } catch (erro) {
    return negar(erro?.code === "42501" ? "permissao_postgresql_insuficiente" : "falha_verificacao_pre_socket");
  }
}
