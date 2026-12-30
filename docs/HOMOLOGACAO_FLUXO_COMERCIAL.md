# Homologação do Fluxo Comercial — Evidências Reais

Data da execução: **2026-12-29**
Ambiente: **isolado local (zero mensagens reais enviadas, zero alteração no Supabase de produção, zero contato com o grupo real de 52 pessoas).**

## 1. Suíte de testes executada

Comando:
```powershell
Set-Location 'D:\01_Projetos\Programacao\Bots_Automacoes\vez\motor'
node --test test/homologacao_fluxo_comercial.test.js test/allana_operacao.test.js test/caso_comercial_001.test.js test/comercial.test.js test/conversa-comercial.test.js test/decidir.test.js test/lista.test.js test/piloto_controlado.test.js test/revisao_final_seguranca_e_ordem.test.js test/simulacao_roteiro_capitalcred.test.js
```

Resultado: **135/135 testes aprovados, 0 falhas, 0 ignorados** (`duration_ms: 4460.6ms`).

## 2. Os 14 cenários validados em `motor/test/homologacao_fluxo_comercial.test.js`

Com **4 números fictícios** (`5562900001001`–`5562900001004`) e **8 listas/cidades** (`Araguaína`, `Itumbiara`, `Três Lagoas`, `Rio Claro`, `Barretos`, `Goiânia`, `Palmas`, `Uberlândia`):

1. Importação CSV/TXT com mapeamento flexível e zeros à esquerda preservados em CPF e matrícula.
2. Rejeição de DDD `00` e `99` e bloqueio de casamento de 8 dígitos entre DDDs diferentes (`11` vs `62`).
3. Cliente da Lista 01 (`Araguaína`) responde durante campanha da Lista 08 (`Uberlândia`) mantendo a origem exata.
4. Duplicidade na importação (incluindo variação de 9º dígito no mesmo DDD) e cliente presente em 2 listas sem duplicar atendimento.
5. Conflito de CPF diferente no mesmo telefone escalando estritamente para `ATENDIMENTO_HUMANO`.
6. Diferenciação de status do Bot Master (`importado`, `abordagem_enviada`, `abordagem_confirmada`, etc.) em exportação somente leitura.
7. Trava anti-conflito (`registrarAssuncaoVez` → `devePausarBotMaster: true`).
8. Confirmação de identidade (`"Sim"`, `"Sou eu"`, `"Isso"`, `"Pode falar"`) após quebra-gelo do Bot Master **nunca** autoriza simulação.
9. Autorização explícita após abordagem completa (`ABORDAGEM_PADRAO`) gera `autorizouSimulacao: true`.
10. `"Número errado"` / `"Não sou essa pessoa"` encerra educadamente sem vazar nome, CPF, banco ou valor.
11. Mensagens fora de lista, próprias (`fromMe`), de grupo (`@g.us`), de outro chip da operação ou em `so_voce` ficam bloqueadas.
12. `NAO_CONTATAR` / opt-out global bloqueia em todas as listas e impede retorno automático ao funil.
13. Presença e mapeamento seguro de todos os **27 estados operacionais canônicos**.
14. Cálculo exato das **15 métricas reais**, **7 filtros** e regra determinística **60/40** (`10.000` → `6.000` cliente / `4.000` PS).

## 3. O que é real vs simulado vs depende de integração externa

| Item | Status |
| :--- | :--- |
| Importador CSV/TXT/XLSX, preview, zeros à esquerda, mapeamento | **Real e implementado** |
| Normalização completa país+DDD, bloqueio cross-DDD e 27 estados | **Real e testado** |
| Regra identidade ≠ autorização e `numero_incorreto` no motor | **Real e testado** |
| API `/api/integracoes/bot-master` e trava de handoff | **Real e compilada** (persistência requer Migration 30 + `SUPABASE_SERVICE_ROLE_KEY`) |
| Demonstração ponta a ponta em `/listas` | **Simulada com dados 100% fictícios** |
| Disparo automático no WhatsApp Bot Master | **Depende de integração futura** (repo externo não foi alterado) |
| Envio/retorno ao grupo real da Allana Bot | **Bloqueado no piloto** (grupo real tem 52 pessoas) |
