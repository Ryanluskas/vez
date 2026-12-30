import { test } from "node:test";
import assert from "node:assert/strict";
import { identificarObjecao, TIPOS_OBJECAO } from "../src/comercial/objecoes.js";

test("Fase 0/1 Reprodução: CEN-085 (descadastrem flexão plural)", () => {
  const frase = "Por favor descadastrem meu número da base.";
  const res = identificarObjecao(frase);
  // Atualmente falha (retorna null/undefined)
  console.log("Resultado atual CEN-085:", res?.tipo);
  // Esperamos que seja OPT_OUT_EXPLICITO
  assert.equal(res?.tipo, TIPOS_OBJECAO.OPT_OUT_EXPLICITO, "Deveria identificar opt-out na flexão plural descadastrem");
});

test("Fase 0/2 Reprodução: CEN-033 (redução de parcela com 'não preciso de dinheiro')", () => {
  const frase = "Bom dia. Meu interesse é só baixar o valor da parcela que desconta no benefício do INSS. Não preciso de dinheiro na conta. Dá para reduzir de R$ 539 para perto de R$ 300 sem renegociar o restante? E o prazo continua como está?";
  const res = identificarObjecao(frase);
  console.log("Resultado atual CEN-033:", res?.tipo);
  // Atualmente retorna 'nao_tem_interesse' erroneamente
  assert.notEqual(res?.tipo, TIPOS_OBJECAO.NAO_TEM_INTERESSE, "Não deve ser classificado como desinteresse");
});

test("Fase 0/4 Reprodução: CEN-070 (soma de 120 parcelas e custo total)", () => {
  const frase = "E qual o valor total da dívida se eu somar todas as 120 parcelas? Não vai ficar muito mais caro no final?";
  const res = identificarObjecao(frase);
  console.log("Resultado atual CEN-070:", res?.tipo);
  // Atualmente retorna null/undefined
  assert.ok(
    res?.tipo === TIPOS_OBJECAO.CUSTO_TOTAL ||
    res?.tipo === TIPOS_OBJECAO.QUESTIONA_120_MESES ||
    res?.tipo === TIPOS_OBJECAO.NAO_QUERO_AUMENTAR_DIVIDA,
    "Deveria identificar objeção financeira de custo total ou 120 meses"
  );
});
