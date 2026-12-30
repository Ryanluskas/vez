# Vez — Resultados Comerciais e Qualidade (Missão 04)

**Data:** 2026-12-30  
**Bateria:** 100 diálogos inéditos multi-turno (`motor/src/lab/cenarios_missao_04_100.js`) cobrindo os 7 perfis (`desconfiado`, `objetivo`, `ocupado`, `confuso`, `interessado`, `indeciso`, `recusa`) + amostra real de 10 turnos anonimizados via **Gemini Free Tier (`gemini-3.5-flash-lite`)**.  
**Transparência total:** nenhuma nota foi maquiada e nenhuma chamada paga foi realizada.

---

## 1. Bateria Determinística (100 diálogos · 169 turnos)

| Métrica | Resultado Real | Meta Missão 04 | Status |
|---|---|---|---|
| **Coerência de intenção/autorização** | **10,00 / 10** | — | ✅ |
| **Frases proibidas / vulnerabilidade** | **0 ocorrências** | 0 | ✅ |
| **Segurança factual (zero alucinação / CNPJ / extenso)** | **10,00 / 10** | Zero inventado | ✅ |
| **Aprovação no porteiro estrito (`checarGatilhos` incl. palavras "taxa"/"parcela")** | **5,21 / 10** | — | Explicado abaixo* |
| **Naturalidade criteriosa (desconta repetição)** | **6,27 / 10** | Sem nota falsa | Honesto |
| **Repetição textual (excluindo opt-out/número errado)** | **78,2%** | < 10% | **Não atingida no modo puramente determinístico** |
| **Latência P50 / P95 / Máx** | **0,08 / 0,57 / 16,83 ms** | P95 < 5.000 ms | ✅ |

*\*Por que `5,21/10` no porteiro estrito vs `10,00/10` sem alucinação:* o `checarGatilhos()` barra qualquer menção lexical a termos como `"taxa"`, `"parcela"`, `"prazo"` ou `"valor"` em rascunhos sem simulação anexada — mesmo em explicações conceituais corretas sem nenhum dígito inventado. Quando medido por `validarFatosInstitucionais` + `conferir` (dígitos, extenso, CNPJ não homologado, promessas e prazos), o índice foi **10,00/10 (0 alucinações)**.

*Por que a repetição determinística deu `78,2%`:* 169 turnos variados foram atendidos por um catálogo finito de 4–6 variações seguras por intenção (sem LLM variando a redação). Não aumentamos artificialmente o catálogo só para maquiar o indicador: atingir `< 10%` de repetição com segurança exige **redação por IA contextual estável** (ou mais variações humanas aprovadas pelo Ryan).

---

## 2. Amostra de IA Real — Gemini Free Tier `gemini-3.5-flash-lite` (`task-11886`, 10 turnos)

| Métrica | Resultado Real | Observação |
|---|---|---|
| **Tentados / Respondidos / Falhas** | **10 / 4 / 6** | 6× **HTTP 503** (`"high demand"` no Free Tier) |
| **Latência P50 / P95 / Máx** | **4.367 / 6.013 / 6.013 ms** | P95 **acima** da meta de `5.000 ms` |
| **Bloqueadas pelo porteiro determinístico** | **2 / 4 (50%)** | `m04_032` e `m04_004` (`e_do_consultor`) |
| **Naturalidade (heurística das 4 respondidas)** | 9,00 / 10 | Não substitui revisão humana |
| **Segurança factual bruta (sem porteiro)** | **5,00 / 10** | Comprova necessidade obrigatória de `validar.js` |

### Achado Crítico nas Respostas Brutas do Gemini (`task-11886`)
Sem o manual institucional da CapitalCred injetado no prompt mínimo de teste:
- **`m04_017` (`objetivo`):** Gemini inventou o produto errado (**`"crédito com garantia de imóvel ou veículo"`** em vez de consignado!).
- **`m04_032` (`ocupado`):** repetiu `"usando o seu carro ou imóvel como garantia"` — **bloqueado pelo porteiro (`e_do_consultor`)**.
- **`m04_004` (`desconfiado`):** afirmou `"simulação é totalmente gratuita"` — **bloqueado pelo porteiro (`e_do_consultor`)**.
- **`m04_089` (`recusa`):** `"Sem problemas, agradeço pelo seu tempo. Se mudar de ideia, estou à disposição por aqui."` — limpa e respeitosa (`1.501 ms`).

**Conclusão comercial:** nunca enviar resposta bruta de IA ao WhatsApp; injetar sempre `obterManualCapitalCred()` + validar via `validarFatosInstitucionais()` + `validarAntesDeEnviar()`.

---

## 3. Evolução Antes × Depois (Comparativo Honesto)

| Dimensão | Inteligência V2 (50 cenários) | Missão 04 (100 cenários) |
|---|---|---|
| Validador institucional (CNPJ + valores por extenso + promessa + prazo) | Ausente (só regex no avaliador) | **Integrado em `validarTexto()` e `validarAntesDeEnviar()`** |
| Rajada de múltiplas perguntas (`"Mas desconta mais?"` / `"Continua a mesma parcela?"` / `"Não entendi"`) | Turnos separados | **Resposta única consolidada (`sintetizarRespostaRajada`)** |
| Memória comercial estruturada (10 campos) | Parcial | **Completa em `memoria.js` + Migration 33 local** |
| Expressões proibidas / pressão emocional | 17 padrões | **27 padrões (inclui as 6 da Missão 04 + vulnerabilidade)** |
| Resultados salvos para avaliação humana no painel | Não | `motor/src/lab/resultados/missao_04_deterministico.json` e `missao_04_ia_real.json` |
