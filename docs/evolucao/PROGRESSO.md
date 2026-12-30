# Evolução Vez — Progresso

Atualizado em: `2026-12-29T22:01-03:00`
Hardware real confirmado: Intel Core i3-3220 (2c/4t), 7.88 GB RAM (~0.9 GB livre), Windows 10 IoT Enterprise LTSC, GT 420 + Intel HD, Node v26.13.0, C: 25.2 GB livres, D: 165.2 GB livres.

- [x] ETAPA 0 — Documentação de continuidade (`docs/evolucao/`).
- [x] FASE A — Estabilidade: persistência atômica, recuperação pós-desligamento, pausa de emergência persistente (global + 5 escopos granulares), monitoramento de saúde + circuit breaker, `RECUPERAR-VEZ.bat`, APIs `/api/sistema/{saude,pausa,autostart}`, trava integrada em `escuta.js` e `fluxo.js`.
- [x] FASE B — Operação comercial: Modo Escola (Seg–Sex 07:00–12:15 America/Sao_Paulo + resumo da manhã), Central de Oportunidades P0–P3 (`/oportunidades`), Central de Notificações sanitizada (`/api/operacao/notificacoes` + popover na topbar), Recuperação ética de oportunidades.
- [x] FASE C — Inteligência: adaptação de comunicação, higiene de vocativos proibidos integrada em `respostas.js`, Auditoria de Qualidade (`/qualidade`), Aprendizado com o Ryan anonimizado e versionado (`/conhecimento`).
- [x] FASE D — Gestão: Desempenho por listas/cidades com guarda estatística (`/desempenho`), Simulador de Metas PS R$ 50.000 / 37% / 60-40 (`/metas`), Copiloto Interno read-only (`/copiloto`).
- [x] FASE E — Experiência: Migration 31 (+ rollback, não aplicada em produção), menu reorganizado em 4 grupos (`Rail.tsx` + `BuscaPainel.tsx`), botão global **PAUSAR TODAS**, sino de notificações, MobileBottomBar iPhone 14, `manifest.ts` + `public/sw.js` seguro (zero cache financeiro), testes `147/147`, `tsc --noEmit` exit 0, build em validação final.
