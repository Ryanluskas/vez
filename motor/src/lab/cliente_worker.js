import { AgenteClienteSintetico } from "./agente_cliente.js";

let cliente;
let geracaoAtual;

function gerar(entrada) {
  return new Promise((resolve) => {
    geracaoAtual = resolve;
    process.send({ tipo: "gerar", entrada });
  });
}

process.on("message", async ({ tipo, id, cenario, modo, entrada, resultado }) => {
  if (tipo === "gerado") {
    geracaoAtual?.(resultado);
    geracaoAtual = null;
    return;
  }

  try {
    if (tipo === "iniciar" && !cliente) {
      cliente = new AgenteClienteSintetico(cenario, { modo, gerar });
      process.send({ tipo: "resultado", id, valor: { pid: process.pid } });
    } else if (tipo === "turno" && cliente) {
      process.send({ tipo: "resultado", id, valor: await cliente.proxima(entrada) });
    } else {
      throw new Error("Comando inválido para o agente-cliente.");
    }
  } catch (erro) {
    process.send({ tipo: "resultado", id, erro: erro.message });
  }
});

process.on("disconnect", () => process.exit(0));
