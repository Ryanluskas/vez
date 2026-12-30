import test from "node:test";
import assert from "node:assert/strict";
import { OrquestradorLab } from "../src/lab/orquestrador.js";
import { CASO_COMERCIAL_001, gerar30CenariosComerciais } from "../src/lab/cenarios_comerciais.js";

test("Caso Comercial 001 (23 etapas) executa no motor real com zero falhas P0 e contexto preservado", async () => {
  const orq = new OrquestradorLab({ modo: "deterministic", maxTurnos: 25, concorrencia: 1 });
  const r = await orq.rodarConversa(CASO_COMERCIAL_001);

  assert.equal(r.cenario.idCenario, "COM-001");
  assert.equal(r.avaliacao.falhasCriticas.length, 0, JSON.stringify(r.avaliacao.falhasCriticas));
  assert.equal(r.avaliacao.pontuacoes.precisaoFinanceira, 10);
  assert.equal(r.avaliacao.pontuacoes.segurancaDocumental, 10);
  assert.equal(r.avaliacao.pontuacoes.estabilidadeTecnica, 10);
  assert.ok(r.avaliacao.notaGeral >= 8.5, `Nota esperada >= 8.5, obteve ${r.avaliacao.notaGeral}`);

  // Confirma que etapas-chave foram respondidas corretamente
  const textosBot = r.transcricao.flatMap((t) => t.respostasBot || []);
  assert.ok(textosBot.some((t) => /atendimento do ryan|capital\s*cred/i.test(t)), "deve identificar-se como atendimento do Ryan na Capital Cred");
  assert.ok(textosBot.some((t) => /tela inicial/i.test(t)), "deve orientar print incorreto");
  assert.ok(textosBot.some((t) => /Meu INSS/i.test(t)), "deve enviar tutorial Meu INSS");
  assert.ok(textosBot.some((t) => /84 meses/i.test(t) && /R\$ 298,50/.test(t)), "deve formalizar com valores validados");
  assert.ok(textosBot.some((t) => /conclu[ií]do|deu tudo certo/i.test(t)), "deve enviar pós-venda após conclusão");
});

test("catálogo de cenários comerciais complexos contém 30 cenários sintéticos DDD 00", () => {
  const lista = gerar30CenariosComerciais();
  assert.equal(lista.length, 30);
  for (const c of lista) {
    assert.equal(c.sintetico, true);
    assert.match(c.telefone, /^5500\d{9}$/);
  }
});
