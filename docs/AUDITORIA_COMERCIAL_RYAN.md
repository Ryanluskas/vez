# Auditoria Comercial Inicial — Entrevista com Ryan (Missão 04.3)

**Data:** 2026-12-30  
**Escopo exclusivo:** repositório VEZ (CoreSys, Allana, Bot Master e Arqueiro NÃO foram modificados).

## Estado dos 10 Componentes Existentes antes da Entrevista

| Componente | O que já existia | Lacuna frente à entrevista do Ryan | Ação adotada (reutilizando o existente) |
| --- | --- | --- | --- |
| Inteligência comercial | `planejador_estrategias.js`, `motor_unificado.js`, `base_conhecimento.js` | Faltavam estilo explícito do Ryan, taxa de referência `1,40% a.m.` condicionada e encaminhamento ao gerente para dúvidas detalhadas sobre remuneração | Evoluído `base_conhecimento.js` (`v2026-12-30.3`) e `planejador_estrategias.js` |
| Compreensão semântica | `compreensao_semantica.js` (aberturas, multi-pergunta, 8 objeções inéditas) | Faltavam 11 das 25 objeções da entrevista (ex.: quase terminando de pagar, 120 vs 144, valor baixo/maior, margem, ocupado, outro mês, cancelar) | Expandido léxico e protótipos semânticos |
| Tratamento de objeções | `especialista_objecoes.js` (14–16 categorias) | Sem catálogo unificado auditável das 25 objeções com critério de encerramento, encaminhamento humano e elegibilidade de follow-up | Adicionado `CATALOGO_25_OBJECOES` (25 itens) |
| Memória conversacional | `cerebro_estado.js`, `memoria_experiencias.js` | Preservar separação estrita de `valoresOriginaisAllana` vs recalculados pelo VEZ e `autorizacaoUsoMargem` | Integrado ao `motor_fechamento.js` e `planejador_estrategias.js` |
| Aprendizado supervisionado | `aprendizado_ryan.js` (7 categorias) | Não separava explicitamente as 3 dimensões (13 resultados comerciais × 5 qualidades × 6 responsabilidades) | Criado `resultado_comercial.js` com trava contra aprendizado negativo só por venda perdida |
| Vez Academy | `vez_academy.js`, `avaliador_academy_v2.js`, `cenarios_negociacao_04_3.js` | Não executava 500+ conversas com os 15 perfis nem o cenário recorrente da Maria (47 anos) | Criado `treinamento_500_ryan.js` (520 conversas, 30 da Maria) |
| Sistema de voz | `voz/` (Voice Studio local aprovado) | Garantir que solicitação documental saia sempre em texto mesmo após conversa por áudio | Adicionado `canalForcado: "texto"` em `coletar_e_preparar_crm` |
| Integração com Allana | `motor/src/allana/*` (preservado) | Não alterar Allana; garantir reconhecimento de autorizações naturais e separação de valores originais | Atualizado `motor_fechamento.js` sem tocar em Allana externa |
| Documentação e CRM | `dossie/montador_texto.js`, `checklist_inteligente.js` | Consolidar os 4 documentos básicos oficiais e estado explícito `PRONTO_PARA_CORESYS` manual | Adicionado `prepararEstadoProntoParaCoreSys()` reutilizando `montarTextoCorrentistaSantander()` |
| Agendamento e acompanhamento | `funil.js`, `seguimento.js` | Separar explicitamente silêncio (`SEM_RESPOSTA`) de adiamento consentido (24h/72h/7d, máx 3, 6 cancelamentos) | Criado `followup_inteligente.js` persistente com lock por conversa |
