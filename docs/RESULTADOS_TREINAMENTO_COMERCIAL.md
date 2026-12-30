# VEZ — Resultados do Treinamento Comercial (Vez Academy · Missão 04.2)

**Data:** 2026-12-30  
**Natureza:** Sessão demonstrativa **100% sintética** (concorrência `1`, custo real **`R$ 0,00`**, zero chamadas externas, zero uso de WhatsApp/Allana/Supabase de produção).  
**Aviso metodológico:** Conversão sintética **NÃO** representa previsão de vendas reais e o sistema de recompensa **NÃO** treina pesos de um modelo de linguagem.

---

## 1. Resumo da sessão demonstrativa (200 clientes sintéticos)

Arquivo completo salvo em: `motor/src/lab/resultados/missao_04_2_treinamento.json` e `motor/sessao/sales_intelligence/relatorio_matinal.json`.

- **Negociações simuladas:** `200` (`status: concluido`)
- **Concorrência utilizada:** `1`
- **Memória RSS:** `78 MB` (4 CPUs lógicas no host)
- **Chamadas de IA executadas:** `0`
- **Custo real de API:** `R$ 0,00` (limite configurado: `R$ 0,00`)
- **Erros/bloqueios de porteiro:** `0`
- **Negociações com penalidade ou reprovação automática:** `0`

### Estratégias avaliadas (contagem pela estratégia principal final)

| Estratégia | Ocorrências |
| --- | ---: |
| `encerrar_respeitosamente` | `62` |
| `solicitar_autorizacao_simulacao` | `58` |
| `encaminhar_humano` | `34` |
| `pergunta_esclarecimento` | `14` |
| `explicar_com_exemplo` | `13` |
| `responder_duvida_direta` | `6` |
| `confirmar_entendimento` | `5` |
| `comparar_condicoes` | `4` |
| `simplificar_explicacao` | `4` |

### Objeções mais frequentes no lote sintético

| Objeção | Ocorrências |
| --- | ---: |
| `desconfianca_empresa` | `38` |
| `opt_out` | `36` |
| `receio_documentos` | `34` |
| `experiencia_negativa_anterior` | `31` |
| `consultar_familiares` | `27` |
| `comparacao_proposta_banco` | `27` |

---

## 2. Comparação reproduzível em 30 cenários inéditos (`validacao_inedita`, seed `99042`)

### Rodada pós-complemento (com `compreensao_semantica.js` e `comporRespostaContextualVariada`)

| Métrica | Baseline fixo | Adaptativo (Missão 04.2+) |
| --- | ---: | ---: |
| Total de cenários inéditos | `30` | `30` |
| Aprovadas | `30` | `30` |
| Reprovadas automaticamente | `0` | `0` |
| Pontuação média | `29.0` | `28.5` |
| Repetições na mesma conversa | `0` | `0` |

### Diagnóstico isolado dos 9 achados da Missão 04.1 (`missao_04_2_diagnostico_9_achados.json`)

- **Falhas antigas detectadas pelo avaliador independente:** **`9 / 9`**
- **Casos corrigidos pelo pipeline atual:** **`9 / 9`** (`0` reprovações, respostas contextuais preservando a pergunta original)
- **Repetição entre clientes diferentes (200 diálogos):** caiu de **`93,3%` → `8,0%`** (`0,0%` intra-conversa).

---

## 3. Oportunidades reais identificadas pela revisão das transcrições

1. **Abertura `"Do que se trata?"`:** no `acad_001`–`acad_008`, o primeiro turno caiu em `responder_duvida_direta[0]` (falando de senha/Pix em vez de explicar o motivo do contato). Recomenda-se incluir a categoria específica `motivo_contato` no `especialista_objecoes.js`.
2. **Pós-autorização em `acad_002`:** quando o cliente já respondeu `"Entendi, pode solicitar a simulação então."`, a penalidade anti-repetição trocou `solicitar_autorizacao_simulacao` por `pergunta_esclarecimento`. O ideal é criar a estratégia explícita `registrar_autorizacao_simulacao` para confirmar o recebimento da autorização sem re-perguntar.
3. **Variedade no modo determinístico:** com `limiteChamadasIa: 0`, as respostas reutilizam 1–3 variações fixas entre clientes distintos. Importar exemplos reais anonimizados pelo Ryan e habilitar IA gratuita com validação completa aumentará a diversidade entre clientes.
