# O que preciso do Ryan (CapitalCred)

Apenas itens que exigem sua decisão, execução manual ou autorização:

1. **Banco de dados (Supabase SQL Editor — não aplicado automaticamente):**
   - Revisar e executar [30_listas_campanhas_fluxo_comercial.sql](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/banco/30_listas_campanhas_fluxo_comercial.sql) (Listas e Campanhas + Bot Master).
   - Revisar e executar [31_central_operacoes_comerciais.sql](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/banco/31_central_operacoes_comerciais.sql) (Pausas, Modo Escola, Notificações, Qualidade, Conhecimento, Metas).
   - Executar manualmente o `INSERT` de `allana_configuracao` via service-role/SQL Editor.
2. **Decisões de operação:**
   - Confirmar se em produção prefere `VEZ_PERSONA_VENDEDOR=0` (assistente virtual transparente da CapitalCred) ou `1` (fala como Ryan).
   - Revisar e ajustar os horários do **Modo Escola** (padrão Seg–Sex `07:00`–`12:15`, `America/Sao_Paulo`).
   - Confirmar meta mensal de PS (`R$ 50.000`) e comissão de referência (`37%`) na tela `/metas`.
   - Decidir se quer ativar **"Iniciar Vez com o Windows"** em `/saude`.
3. **Integrações externas (somente quando autorizar):**
   - Configurar `VEZ_BOT_MASTER_SECRET` e `SUPABASE_SERVICE_ROLE_KEY` no servidor do painel se for ligar os hooks automáticos do `whatsapp-bot-master`.
   - Manter o grupo real `Santander Capital Simulações` (52 pessoas) bloqueado até concluir validação supervisionada no piloto.
4. **Publicação / Git:**
   - Revisar `git status` e autorizar explicitamente antes de qualquer `git commit` ou `git push`.
