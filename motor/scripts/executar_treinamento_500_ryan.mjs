import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { executarTreinamento520Ryan } from "../src/sales_intelligence/treinamento_500_ryan.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOTOR_DIR = path.resolve(__dirname, "..");

const res = await executarTreinamento520Ryan();

const outDados = path.join(MOTOR_DIR, "dados", "treinamento_500_ryan_resultados.json");
fs.mkdirSync(path.dirname(outDados), { recursive: true });
fs.writeFileSync(outDados, JSON.stringify(res, null, 2), "utf8");

// Atualiza resumo do relatório matinal exibido no Painel (separado dos dados reais!)
const outMatinal = path.join(MOTOR_DIR, "sessao", "sales_intelligence", "relatorio_matinal.json");
fs.mkdirSync(path.dirname(outMatinal), { recursive: true });
fs.writeFileSync(
  outMatinal,
  JSON.stringify(
    {
      statusSessao: "concluido",
      atualizadoEm: res.geradoEm,
      quantidadeNegociacoesSimuladas: res.totalConversas,
      aviso: res.avisoMetodologico,
      comparacaoVersaoAnterior: {
        baselineFixo: { pontuacaoMedia: res.anteriorLegacy042.notaMedia, repeticoes: 0 },
        adaptativo: { pontuacaoMedia: res.atual043Ryan.notaMedia, repeticoes: 0 },
      },
      usoApis: { chamadasIaExecutadas: 0, custoRealReais: 0 },
    },
    null,
    2
  ),
  "utf8"
);

console.log("=== TREINAMENTO 520 CONVERSAS CONCLUÍDO ===");
console.log(JSON.stringify({
  total: res.totalConversas,
  duracaoMs: res.duracaoMs,
  maria: `${res.mariaAprovadas}/${res.mariaTotal}`,
  prontosCoreSys: res.prontosCoreSys,
  atual: { aprov: res.atual043Ryan.taxaAprovacaoPct, nota: res.atual043Ryan.notaMedia },
  anterior: { aprov: res.anteriorLegacy042.taxaAprovacaoPct, nota: res.anteriorLegacy042.notaMedia },
  todosCriteriosZerados: res.todosCriteriosZerados,
  criterios: res.criteriosAceitacao,
  exemplos: res.exemplosConversas.length,
}, null, 2));
