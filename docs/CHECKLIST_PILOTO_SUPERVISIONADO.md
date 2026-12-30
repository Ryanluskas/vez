# Checklist de Piloto Supervisionado — VEZ (Missão 04.5)

Use este roteiro **antes** de liberar qualquer cliente real. Todo o piloto ocorre **exclusivamente** entre os números pessoais autorizados do Ryan.

## 1. Barreiras Obrigatórias (Conferir Antes de Ligar)
- [ ] `VEZ_MODO_PILOTO_OBRIGATORIO=1` ativo em `motor/.env`.
- [ ] `PILOTO_TELEFONES_AUTORIZADOS` contendo **somente** o(s) número(s) de teste do Ryan.
- [ ] `VEZ_EXIGIR_LISTA_BOT_MASTER=1` ativo.
- [ ] Botão de pausa imediata verificado no Painel (`/api/sistema/pausa`).
- [ ] Transferência automática ao CoreSys **desligada** (`transferenciaAutomaticaCoreSys: false`).
- [ ] Grupo real `Santander Capital Simulações` **desconectado** até autorização expressa pós-piloto.

## 2. Verificação dos Serviços Locais
- [ ] Voice Studio online: `http://127.0.0.1:8090/saude` → `"ok": true`.
- [ ] Motor online: `http://127.0.0.1:3333/health` → HTTP `200`.
- [ ] Painel online: `http://localhost:3001/inteligencia-comercial` → HTTP `200`.
- [ ] Página de resultados 3D: `http://localhost:3001/inteligencia-comercial/resultados` → HTTP `200`.
- [ ] Página de CRM / Texto Correntista: `http://localhost:3001/clientes-para-crm` → HTTP `200` com botão de copiar em 1 clique.

## 3. Demonstração Guiada no Painel (Fluxo Completo)
1. **Importar lista de teste** contendo apenas o número de teste (confirmar que contatos fora da lista são ignorados e mensagens `fromMe` do Bot Master não recebem resposta).
2. **Simular abordagem inicial + resposta do cliente** e conferir abertura sem Pix/senha espontâneo.
3. **Testar autorização natural** (`"Quanto libera?"` ou `"Pode olhar."` após oferta de simulação) — confirmar que não re-pede autorização.
4. **Conferir proposta completa** com **120x e 144x** detalhados, custo total das parcelas (distinto do CET), bruto, líquido 60% e repasse 40%.
5. **Testar documentação em texto:** enviar `"Segue meu RG"` sem anexo (confirmar que o VEZ pede foto/PDF real), enviar arquivo real (confirmar pelo tipo exato sem repetir), e conferir rejeição de arquivo ilegível bloqueando `PRONTO_PARA_CORESYS`.
6. **Conferir Texto Correntista oficial** em `/clientes-para-crm`, clicar em **Copiar** (1 clique) e confirmar que a automação pausa após transferência manual.
7. **Registrar resultado em 3 dimensões** em `/inteligencia-comercial/resultados` (ex.: `banco_recusou` + `adequado` + `banco_politica`) e confirmar que **não** gera aprendizado negativo ao VEZ.
8. **Testar interrupção imediata:** enviar `"Quero cancelar"` / `"Me tira da lista"` e confirmar cancelamento imediato de qualquer follow-up e silêncio posterior.
