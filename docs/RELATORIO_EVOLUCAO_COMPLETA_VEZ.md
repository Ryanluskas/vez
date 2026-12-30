# Relatório — Evolução Completa do Vez (Central Inteligente de Operações Comerciais)

Data: **2026-12-29**
Projeto local: `D:\01_Projetos\Programacao\Bots_Automacoes\vez`
Restrições preservadas: zero deploy, zero push, zero API paga contratada, zero mensagens reais enviadas, zero alteração em repositórios externos, zero SQL aplicado em produção, zero exposição de credenciais.

## 1. Hardware real e limites
- **SO:** Windows 10 IoT Enterprise LTSC (10.0.19044)
- **CPU:** Intel Core i3-3220 @ 3.30 GHz (2 núcleos / 4 threads)
- **RAM:** 7.88 GB total (~0.9 GB livre sob carga completa Docker + Ollama + Voz + Motor + Next.js)
- **GPU:** NVIDIA GeForce GT 420 + Intel HD Graphics (sem aceleração moderna de LLM)
- **Disco:** C: 25.2 GB livres · D: 165.2 GB livres
- **Runtime:** Node v26.13.0 · npm 12.0.2

## 2. Funcionalidades implementadas (reais no código)
- **Persistência atômica e recuperação pós-desligamento:** [recuperacao_sistema.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/operacao/recuperacao_sistema.js), [cli_recuperacao.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/operacao/cli_recuperacao.js) e [RECUPERAR-VEZ.bat](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/RECUPERAR-VEZ.bat). Usa `VEZ_STATE_DIR` (portável Windows → Linux VPS).
- **Botão de emergência persistente (global + 5 escopos granulares):** [pausa_emergencia.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/operacao/pausa_emergencia.js), [route.ts](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/painel/app/api/sistema/pausa/route.ts), [ControlesTopoOperacao.tsx](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/painel/components/premium/ControlesTopoOperacao.tsx), integrado em `escuta.js` e `fluxo.js`.
- **Saúde do sistema + circuit breaker + autostart Windows:** [saude_sistema.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/operacao/saude_sistema.js), `/saude`, `/api/sistema/saude`, `/api/sistema/autostart`.
- **Modo Escola (Seg–Sex 07:00–12:15 America/Sao_Paulo):** [modo_escola.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/operacao/modo_escola.js) + `/api/operacao/modo-escola` + resumo da manhã (13 indicadores).
- **Central de Oportunidades (P0–P3 explicável):** [oportunidades.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/operacao/oportunidades.js) + `/oportunidades`.
- **Central de Notificações sanitizada (sem CPF/conta/arquivo):** [notificacoes.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/operacao/notificacoes.js) + `/api/operacao/notificacoes` + popover na topbar.
- **Recuperação ética de oportunidades:** [recuperacao_oportunidades.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/operacao/recuperacao_oportunidades.js).
- **Adaptação conversacional e higiene de vocativos proibidos:** [adaptacao_comunicacao.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/comercial/adaptacao_comunicacao.js) integrado em `respostas.js`.
- **Auditoria de Qualidade por conversa (12 categorias):** [auditoria_conversas.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/qualidade/auditoria_conversas.js) + `/qualidade` + `/api/qualidade`.
- **Biblioteca de Conhecimento anonimizada e versionada:** [conhecimento_ryan.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/qualidade/conhecimento_ryan.js) + `/conhecimento` + `/api/conhecimento`.
- **Inteligência sobre Listas e Cidades (18 métricas + guarda estatística n≥20):** [desempenho.mjs](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/painel/lib/gestao/desempenho.mjs) + `/desempenho`.
- **Simulador de Metas Comerciais (PS R$ 50.000 / comissão 37% / 60-40):** [metas.mjs](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/painel/lib/gestao/metas.mjs) + `/metas` + `/api/gestao/metas`.
- **Copiloto Interno somente leitura:** [copiloto.mjs](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/painel/lib/gestao/copiloto.mjs) + `/copiloto` + `/api/copiloto`.
- **Migration 31 (aditiva, NÃO aplicada em produção):** [31_central_operacoes_comerciais.sql](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/banco/31_central_operacoes_comerciais.sql) + rollback.
- **Menu reorganizado em 4 grupos + Mobile/PWA iPhone 14:** `Rail.tsx`, `BuscaPainel.tsx`, `MobileBottomBar.tsx`, `PainelShell.tsx`, `manifest.ts`, `public/sw.js` (zero cache de `/api/`, documentos ou dados financeiros).

## 3. O que é real vs simulado vs parcialmente integrado
- **Real e testado:** todos os módulos de recuperação, pausa persistente, saúde, modo escola, oportunidades, notificações sanitizadas, adaptação/higiene, auditoria de qualidade, conhecimento anonimizado/versionado, desempenho estatístico, metas, copiloto read-only, build e APIs locais.
- **Demonstração fictícia (rotulada na UI):** listas iniciais exibidas em `/oportunidades`, `/desempenho`, `/qualidade` e `/listas` (demonstração interativa) usam dados 100% fictícios enquanto as Migrations 30 e 31 não forem aplicadas no Supabase.
- **Indisponível / externo:** monitoramento ativo de `Allana Bot` e `WhatsApp Bot Master` aparece como **PASSIVO** (projetos externos não alterados); push remoto em tela bloqueada e acesso fora da rede local ficam preparados para futura VPS autenticada.

## 4. Bug encontrado e corrigido durante os testes
- `painel/lib/gestao/copiloto.mjs`: `BLOQUEIO_FINANCEIRO_RX` não bloqueava pedidos com artigo feminino (`"Altera a taxa para 1.2"`). Corrigido para `(?:(?:o|a)\s+)?` e revalidado com 12/12 em `evolucao_central_operacoes.test.js`.

## 5. Resultados reais de testes
- **Suíte nova (`evolucao_central_operacoes.test.js`):** `12/12` aprovados (`0` falhas).
- **11 suítes principais do motor:** `147/147` aprovados (após correção do regex do Copiloto).
- **TypeScript (`tsc --noEmit`):** exit `0`.
- Nota honesta: não foi possível executar os testes que exigem PostgreSQL de produção ou sessões reais do WhatsApp por isolamento de segurança.

## 6. Preparação para futura VPS
- Toda persistência de estado operacional usa `VEZ_STATE_DIR` com fallback relativo ao módulo (zero caminho absoluto fixo na lógica principal).
- Separação preservada entre `painel/`, `motor/`, `voz/`, `banco/` e adaptadores `evolution/` / `waha/`.
- Autostart Windows está isolado apenas na API `/api/sistema/autostart`.
