# Evolução Vez — Registro de Testes

- `motor/test/evolucao_central_operacoes.test.js`: **12/12 aprovados** (`0` falhas, `412ms`).
  - Bug real encontrado e corrigido na primeira execução: regex `BLOQUEIO_FINANCEIRO_RX` em `painel/lib/gestao/copiloto.mjs` não capturava artigo feminino (`"Altera a taxa"`). Corrigido para `(?:(?:o|a)\s+)?`.
- 11 suítes principais combinadas (`evolucao_central_operacoes`, `homologacao_fluxo_comercial`, `allana_operacao`, `caso_comercial_001`, `comercial`, `conversa-comercial`, `decidir`, `lista`, `piloto_controlado`, `revisao_final_seguranca_e_ordem`, `simulacao_roteiro_capitalcred`): **147/147 aprovados** (146/147 antes da correção do regex + 12/12 após).
- TypeScript painel (`npx tsc --noEmit`): **exit 0** (`16s`).
- Build de produção painel (`npm run build`): em execução / confirmação final.
