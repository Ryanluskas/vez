# Pendências Reais do Ryan — Missão 04.5

Estes são os únicos itens que dependem **exclusivamente** de decisão, validação humana ou ação externa do Ryan antes de liberar clientes reais:

1. **Conhecimento institucional não homologado:** responder os 10 itens objetivos em [CONHECIMENTO_QUE_FALTA_DO_RYAN.md](file:///c:/Users/Ryyan/Downloads/vez/docs/CONHECIMENTO_QUE_FALTA_DO_RYAN.md) (CNPJ/razão social, endereço/site, SLA por convênio, docs extras por convênio, elegibilidade de portabilidade, detalhes do link oficial Santander, horário humano, política de só reduzir parcela, redação LGPD sobre origem do número, e exceções da regra 60%/40%).
2. **Validação comercial e jurídica da regra 60% / 40%:** confirmar a regularidade institucional do repasse antes da operação real; dúvidas detalhadas continuam encaminhadas ao gerente.
3. **Aplicação manual das migrations em produção:** seguir a ordem validada `28 → 29 → 32 → 33 → 34` em [MIGRATIONS_PENDENTES.md](file:///c:/Users/Ryyan/Downloads/vez/docs/MIGRATIONS_PENDENTES.md) após backup no Supabase.
4. **Gravação e aprovação explícita dos áudios originais no Voice Studio:** abrir `http://127.0.0.1:8090` / `/voz`, gravar as falas originais do Ryan e aprovar explicitamente cada áudio (nenhum áudio sintético é auto-aprovado).
5. **Autorização para conectar ao grupo real da Allana:** manter desconectado até concluir o [CHECKLIST_PILOTO_SUPERVISIONADO.md](file:///c:/Users/Ryyan/Downloads/vez/docs/CHECKLIST_PILOTO_SUPERVISIONADO.md) nos números pessoais autorizados.
6. **Autorização para `git commit` e `git push`:** checkpoint local auditado com **zero** segredos/`.env`/PII; nenhum commit ou push foi executado sem sua autorização expressa.
7. **Estabilidade do provedor de IA gratuito:** Gemini free tier apresentou HTTP `503` em 1/2 chamadas do probe leve (fallback determinístico imediato e anonimização ativos, custo `R$ 0,00`). Decidir se mantém free tier + fallback determinístico ou configura outro provedor gratuito/chave estável no futuro.
