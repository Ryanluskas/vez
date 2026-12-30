import { carregarEstadoOperacional, executarPlanoRecuperacao, salvarEstadoOperacional } from "./recuperacao_sistema.js";
import { lerPausas } from "./pausa_emergencia.js";
import { verificarSaudeCompleta } from "./saude_sistema.js";

const estado = carregarEstadoOperacional();
const pausas = lerPausas();
const relatorio = executarPlanoRecuperacao({
  estadoAnterior: estado,
  pausaGlobalAtiva: pausas.global.ativa,
});
const saude = await verificarSaudeCompleta();

estado.ultimoRelatorioRecuperacao = relatorio;
salvarEstadoOperacional(estado);

console.log(
  JSON.stringify(
    {
      ok: true,
      desligamentoInesperado: relatorio.desligamentoInesperado,
      offlineHoras: relatorio.offlineHoras,
      pausaGlobalPreservada: relatorio.pausaGlobalPreservada,
      servicosOnline: saude.servicos.filter((s) => s.online === true).map((s) => s.nome),
      servicosOffline: saude.servicos.filter((s) => s.online === false).map((s) => s.nome),
      lacunas: relatorio.lacunasSincronizacao.length,
      ramUsoPct: saude.hardware.ramUsoPct,
    },
    null,
    2
  )
);
