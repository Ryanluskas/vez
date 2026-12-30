# Pendências Manuais — Ryan (CapitalCred)

Itens que exigem decisão ou ação manual do Ryan antes de liberar em produção real:

## 1. Banco de dados (Supabase — não aplicado automaticamente)

1. **Migration 30 (Listas e Campanhas + Bot Master):**
   - Revisar e executar manualmente no SQL Editor do Supabase: [30_listas_campanhas_fluxo_comercial.sql](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/banco/30_listas_campanhas_fluxo_comercial.sql).
   - Rollback disponível em: [30_rollback_listas_campanhas_fluxo_comercial.sql](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/banco/30_rollback_listas_campanhas_fluxo_comercial.sql).
   - Enquanto não for aplicada, `/listas` continua funcionando em fallback seguro (metadados em `dados._meta_lista`), mas `bot_master_abordagens` e os contadores detalhados ficam sinalizados como pendentes.
2. **Configuração da Allana Bot (`allana_configuracao`):**
   - Executar manualmente o `INSERT` de `allana_configuracao` via service-role/SQL Editor no Supabase (tabela protegida por RLS).

## 2. Identidade do agente em produção (`VEZ_PERSONA_VENDEDOR`)

Existe uma escolha pendente entre dois comportamentos já suportados pelo código em `motor/src/respostas.js`:
- **Modo transparente (especificação do fluxo definitivo):** `VEZ_PERSONA_VENDEDOR=0` → identifica-se como *"assistente virtual do Ryan, da CapitalCred"*.
- **Modo vendedor direto (ativo atualmente em `motor/.env` para testes anteriores):** `VEZ_PERSONA_VENDEDOR=1` → fala como *"Ryan"*.

Definir qual modo ficará ativo em produção antes de abrir para clientes reais.

## 3. Variáveis para sincronização server-to-server do Bot Master

Se for ativar o webhook automático a partir do `whatsapp-bot-master`:
- Configurar `VEZ_BOT_MASTER_SECRET` (ou usar `VEZ_WEBHOOK_SECRET`) no painel (`painel/.env.local`).
- Configurar `SUPABASE_SERVICE_ROLE_KEY` no servidor do painel (nunca expor no cliente nem commitar no Git).
- Autorizar a alteração no repositório externo `whatsapp-bot-master` para chamar `POST`/`GET /api/integracoes/bot-master`.

## 4. Segurança antes de sair do piloto

- Validar primeiro com o número autorizado no modo piloto obrigatório (`VEZ_MODO_PILOTO_OBRIGATORIO=1`).
- Nunca enviar testes para o grupo `Santander Capital Simulações` (`<GRUPO_REAL_BLOQUEADO>`, 52 participantes reais).
- Conferir se os áudios e textos financeiros passaram por revisão humana antes de ativar autonomia.
- Revisar `git status` e autorizar explicitamente antes de qualquer `git push`.
