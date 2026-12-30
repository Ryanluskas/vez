# Evolução Vez — Decisões Arquiteturais

1. **Ferramenta privada pessoal (zero SaaS):** foco em produtividade do Ryan, sem checkout/planos/landing pages.
2. **Estado local atômico (`VEZ_STATE_DIR`):** arquivos JSON com gravação atômica (`write-tmp` + `rename`) em `motor/sessao/` (configurável via `VEZ_STATE_DIR` para futura migração a VPS Linux), sincronizáveis com Supabase quando a Migration 31 for aplicada.
3. **Fail-closed absoluto em pausa e recuperação:**
   - Pausa manual (`global`, `instancia`, `conversa`, `campanha`, `cliente`, `modulo`) persiste após reinício e nunca é desativada automaticamente.
   - Mensagens com `resultado_incerto` nunca são reenviadas automaticamente.
   - Mensagens com mais de 6h durante desligamento vão para revisão humana em vez de resposta automática descontextualizada.
   - Follow-ups atrasados são escalonados (`maxPorJanela = 2`, intervalo mínimo `15 min`), respeitando opt-out, recusa e pausas.
4. **Privacidade e ética:**
   - Notificações externas removem CPF, conta/agência/PIX e nomes de arquivos de documentos.
   - Exemplos de aprendizado são anonimizados antes da gravação e exigem validação no Laboratório antes de promoção.
   - Priorização de oportunidades baseada apenas em ações, pendências e tempo de espera — nunca em vulnerabilidade emocional ou financeira.
   - Copiloto interno estritamente somente leitura (zero SQL arbitrário, zero escrita financeira, zero envio externo sem confirmação).
5. **PWA segura:** service worker armazena apenas assets estáticos; jamais coloca `/api/`, `/documentacao`, `/clientes-para-crm` ou arquivos financeiros em cache público.
