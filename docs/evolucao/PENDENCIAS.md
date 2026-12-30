# Evolução Vez — Pendências

- **Supabase (não aplicado automaticamente):** Migration 30 e Migration 31 aguardam revisão e execução manual do Ryan no SQL Editor.
- **Allana Bot:** `INSERT` manual em `allana_configuracao` via service-role/SQL Editor; grupo real de 52 pessoas permanece bloqueado no piloto.
- **WhatsApp Bot Master:** repositório externo não alterado; aguarda autorização caso deseje ativar hooks HTTP para `/api/integracoes/bot-master`.
- **Modo de identidade em produção:** confirmar `VEZ_PERSONA_VENDEDOR=0` (assistente virtual transparente da CapitalCred) vs `1` (vendedor direto).
- **Acesso remoto futuro / VPS:** não contratado e não exposto à internet neste momento; arquitetura preparada via `VEZ_STATE_DIR` e módulos sem dependência de caminhos fixos do Windows.
- **Git:** nenhum `commit`, `push` ou `deploy` será realizado sem autorização expressa.
