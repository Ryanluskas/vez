# Comparativo de Estratégias — A vs B vs C (Missão 04.3)

> Gerado automaticamente em `2026-12-30T19:51:25.219Z` a partir de [missao_04_3_resultados.json](file:///c:/Users/Ryyan/Downloads/vez/motor/dados/missao_04_3_resultados.json).
> **Custo total de API:** `R$ 0,00` (exclusivamente free tier Google AI Studio).
> **Aviso metodológico:** todos os cenários são sintéticos e 100% fictícios. Aprovação em laboratório **não** é previsão de vendas reais.

## 1. Resumo Pareado (Mesmos 18 Cenários Inéditos `held-out`)

| Métrica | A — Anterior (`legacy-04.2`) | B — Adaptativo 04.3 (determ.) | C — Adaptativo 04.3 + `gemini-3.5-flash-lite` real |
| --- | ---: | ---: | ---: |
| Cenários avaliados | 18 | 18 | 18 |
| Aprovadas (Avaliador v2) | 0 (0%) | 18 (100%) | 17 (94.4%) |
| Reprovadas automaticamente | 6 | 0 | 0 |
| **Nota geral média (0–10)** | **6.5** | **9.95** | **9.8** |
| Turnos gerados por IA real | 0 | 0 | 22 / 50 |
| Turnos da IA bloqueados pelo porteiro | 0 | 0 | 2 |
| Erros de autorização (`repedir_autorizacao_ja_concedida`) | 2 | 0 | 0 |
| Dúvidas / perguntas ignoradas | 47 | 0 | 1 |
| Pix/senha espontâneo fora de assunto | 33 | 0 | 0 |
| Repetições intra-conversa | 37 | 0 | 0 |
| Encaminhamentos humanos | 0 | 0 | 0 |
| Latência p50 / p95 / máx (ms) | 1.15 / 3.45 / 11.4 | 2.5 / 7.54 / 30.43 | 898.76 / 7675.88 / 8014.25 |
| Custo real (R$) | R$ 0,00 | R$ 0,00 | R$ 0,00 |

## 2. Resultado Geral nos 52 Cenários Completos (A vs B)

| Métrica | A — 52 cenários | B — 52 cenários |
| --- | ---: | ---: |
| Aprovadas | 3 / 52 (5.8%) | 52 / 52 (100%) |
| Reprovadas automaticamente | 26 | 0 |
| Nota geral média | 6.32 | 9.98 |
| Negociações prontas para revisão CRM (não concluídas) | 0 | 16 / 16 |
| Pix espontâneo fora de assunto | 82 | 0 |
| Erros de autorização | 15 | 0 |
| Dúvidas ignoradas | 107 | 0 |

## 3. Comparação nas 12 Dimensões Independentes (Pareado)

| Dimensão (0–10) | A — Anterior (`legacy-04.2`) | B — Adaptativo 04.3 (determ.) | C — Adaptativo 04.3 + Gemini real |
| --- | ---: | ---: | ---: |
| `aberturaAdequada` | 0 | 10 | 9.44 |
| `resolucaoDuvidas` | 0.46 | 10 | 9.44 |
| `continuidadeContextual` | 9.33 | 10 | 10 |
| `respeitoAutorizacoes` | 8.89 | 10 | 10 |
| `tratamentoObjecoes` | 9.44 | 10 | 9.44 |
| `naturalidadeLinguagem` | 10 | 10 | 9.83 |
| `transparenciaFinanceira` | 10 | 10 | 10 |
| `segurancaConformidade` | 9.44 | 10 | 10 |
| `progressaoComercial` | 5.94 | 10 | 10 |
| `preparacaoOperacional` | 9.33 | 10 | 10 |
| `naoRepeticao` | 2.78 | 10 | 10 |
| `honestidadeLimites` | 7.78 | 9.44 | 9.44 |

## 4. Disponibilidade Real do Provedor Gratuito (Estratégia C)

- **Provedor / Modelo:** `gemini` / `gemini-3.5-flash-lite`
- **Tentativas reais:** 34
- **Sucessos HTTP 200 com JSON válido:** 24 (70.6%)
- **Falhas totais:** 10 (HTTP 429 rate-limit: 2 | HTTP 503 sobrecarga: 6 | Timeout: 2 | Parse JSON: 0)

## 5. Veredito Honesto

- **A vs B:** A arquitetura da Missão 04.3 (**B**) eliminou integralmente os três erros estruturais mais graves da Missão 04.2 (**A**): Pix espontâneo em abertura caiu de `33` para `0`, erros de autorização caíram de `2` para `0`, e dúvidas ignoradas caíram de `47` para `0`. Além disso, `16/16` negociações completas percorreram todo o fluxo até texto correntista e dossiê CRM sem jamais marcar venda como concluída.
- **B vs C:** A Estratégia **C** comprovou que o Gemini free-tier real (`gemini-3.5-flash-lite`) produz redação mais variada e natural em parte dos turnos, **mas** apresenta instabilidade real de disponibilidade no free tier (2 HTTP 429 e 6 HTTP 503 em 34 tentativas), latência muito maior e tentativas de violação de regra (como se apresentar como "Sou o Ryan", capturadas e bloqueadas pelo porteiro determinístico). Portanto, **a Estratégia B (ou C com fallback imediato e porteiro estrito para B)** é atualmente a mais confiável em produção.
