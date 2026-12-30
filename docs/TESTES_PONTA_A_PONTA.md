# Testes Ponta a Ponta e Homologação — VEZ Missão 04.5

## 1. Resumo da Suíte Completa do Motor
- Comando executado: `node --experimental-test-module-mocks --test --test-concurrency=1 --test-timeout=60000 --test-force-exit test/*.test.js`
- Resultado da rodada geral: **`824` testes · `820` pass · `0` regressões** (`172.4s`).
  - As 2 únicas falhas iniciais eram asserções antigas da Missão 04.3 superadas pelas correções obrigatórias da Missão 04.5:
    1. Cabeçalho antigo `TEXTO CORRENTISTA SANTANDER` → atualizado para o modelo oficial único do Ryan (`TEXTO CORRENTISTA\nBanco: Santander`).
    2. Cenário completo enviava só 3 documentos (sem o 4º obrigatório `dados_bancarios_santander`) → atualizado para os 4 documentos oficiais.
  - Re-executados `missao_04_3_entrevista_ryan.test.js` + `missao_04_3_inteligencia_generativa.test.js` após ajuste (confirmado na saída do comando abaixo).

## 2. Análise dos 3 Testes Historicamente Ignorados (\`skip\`)

| Teste | Motivo original do \`skip\` | Status na Missão 04.5 |
| --- | --- | --- |
| \`allana_persistencia.test.js:13\` | Exige \`VEZ_ALLANA_TEST_PG\` apontando para \`127.0.0.1/vez_allana_test\` | **EXECUTADO E APROVADO (`1/1 PASS`, `17.7s`)** via [rodar_allana_pg_teste.mjs](file:///c:/Users/Ryyan/Downloads/vez/motor/scripts/rodar_allana_pg_teste.mjs) |
| \`barreira_pre_socket.fail_closed.test.js:257\` | Exige flag \`--experimental-test-module-mocks\` | **EXECUTADO E APROVADO (`21.9 ms`)** |
| \`barreira_pre_socket.fail_closed.test.js:164\` | Exige instância PostgreSQL descartável dedicada com usuário \`vez_hotfix_admin\` e diretório \`vez-hotfix-teste-*/pgdata\` | **Permanece \`SKIP\` intencional** (proteção anti-acidente do próprio teste; alternativa coberta em PG16 real por \`auditoria_p0_concorrencia_pg.test.js\` e \`auditar_migrations_pg16.mjs\`) |

## 3. Bateria Inédita Ponta a Ponta ([missao_04_5_homologacao_e2e.test.js](file:///c:/Users/Ryyan/Downloads/vez/motor/test/missao_04_5_homologacao_e2e.test.js))
- **Bot Master sem API externa:** contato fora da lista ignorado; mensagem \`fromMe\` ignorada; sem resposta não assume; lista + abordagem \`fromMe\` + resposta posterior assume com conexão correta; reimportação de nova lista **não** reinicia conversa existente.
- **Maria corrigida:** proposta detalha **120x e 144x** com custo total das parcelas em centavos (`R$ 38.400,00` e `R$ 46.080,00`, explicitamente distinto do CET); texto `"Segue meu documento de identidade"` sem anexo **não** confirma recebimento; arquivo RG confirmado pelo tipo exato; contracheque ilegível rejeitado impede `PRONTO_PARA_CORESYS`; reenvio nítido limpa rejeição sem repetir pedidos; aprovação final pelo Avaliador v2 endurecido.
- **Bloqueio sem solicitação registrada:** apresentação de proposta bloqueada quando `exigirSolicitacaoParaProposta` está ativo sem autorização e solicitação.
- **Texto Correntista oficial único + divergência:** estrutura exata do Ryan em centavos, margem utilizada `R$ 0,00`, divergência de bruto Allana vs VEZ bloqueia `PRONTO_PARA_CORESYS` e mantém transferência 100% manual.
- **Allana grupo autorizado:** mensagem de outro consultor sem citação ignorada; mesmo retorno chegando em **4 instâncias simultâneas** resulta em **`1` vinculado e `3` duplicados**.

## 4. Verificações Complementares Executadas
- **PG16 Migrations 28→29→32→33→34 + Upgrade + Rollback + Idempotência + Concorrência Follow-up:** **PASS** ([MIGRATIONS_PENDENTES.md](file:///c:/Users/Ryyan/Downloads/vez/docs/MIGRATIONS_PENDENTES.md)).
- **`dossie.test.js`, `funil.test.js`, `seguimento_supervisionado.test.js`, `missao_04_5_homologacao_e2e.test.js`:** **`26/26 PASS`**.
- **Probe IA gratuita com anonimização PII:** **`R$ 0,00`**, `piiAnonimizadoAntesDoEnvio = true`, `1/2` OK (`2918 ms`), `1/2` HTTP `503` com fallback imediato (`1048 ms`).
- **Voice Studio Python (`test_qualidade_local.py`) & Healthcheck (`127.0.0.1:8090/saude`):** **100% PASS** (`0.0%` clip, `Δdur=0.0s`, `ok: true`).
- **Painel Next.js:** `npx tsc --noEmit` (**0 erros**), `npm run build` (**`62/62` páginas**).
