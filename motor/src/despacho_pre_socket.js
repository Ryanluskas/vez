import { verificarBarreiraPreSocket } from "./barreira_pre_socket.js";
import { log } from "./log.js";

export function criarBloqueioPreSocket(motivo) {
  log.alerta("[Pendência técnica][Pré-socket] " + motivo);
  const erro = new Error("[BLOQUEIO_PRE_SOCKET] " + motivo);
  erro.bloqueadoPreSocket = true;
  return erro;
}

export async function exigirBarreiraPreSocket(entrada) {
  let resultado;
  try {
    resultado = await verificarBarreiraPreSocket(entrada);
  } catch {
    throw criarBloqueioPreSocket("excecao_na_barreira");
  }
  if (resultado?.permitido !== true) {
    const motivo = typeof resultado?.motivo === "string" && /^[a-z_]{1,80}$/.test(resultado.motivo)
      ? resultado.motivo
      : "resposta_barreira_invalida";
    throw criarBloqueioPreSocket(motivo);
  }
}
