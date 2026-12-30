# Integração WhatsApp Bot Master ↔ Vez (Somente Leitura + Handoff)

O repositório externo `D:\01_Projetos\Programacao\Bots_Automacoes\whatsapp-bot-master` **não foi modificado**. A integração implementada no Vez funciona por três canais seguros:

## 1. API local autenticada no Painel

Rota: `painel/app/api/integracoes/bot-master/route.ts` (`/api/integracoes/bot-master`).

- **Autenticação obrigatória:** header `x-vez-bot-master-secret` ou `Authorization: Bearer <segredo>` validado em tempo constante (`crypto.timingSafeEqual`) contra `VEZ_BOT_MASTER_SECRET` (ou `VEZ_WEBHOOK_SECRET`), ou sessão cookie autenticada do painel. Sem credencial configurada retorna HTTP `503`.
- **`POST /api/integracoes/bot-master`**: recebe e valida evento de abordagem (`telefone`, `ddd`, `id_lista`, `nome`, `numero_whatsapp_origem`, `mensagem_enviada`, `id_mensagem_original`, `status`, `confirmada`, `respondeu`, `enviada_em`).
  - Rejeita telefones sem DDD ou com DDD inválido (`00`, `99`).
  - Impede duplicação por `id_mensagem_original` (índice único da Migration 30).
  - Retorna HTTP `501` claro caso `bot_master_abordagens` (Migration 30) ainda não esteja aplicada, ou HTTP `503` caso `SUPABASE_SERVICE_ROLE_KEY` / `user_id` não estejam informados em chamadas server-to-server.
- **`GET /api/integracoes/bot-master?telefone=5562...`**: trava anti-conflito consultada pelo Bot Master antes de enviar follow-up/sequência automática.
  - Retorna `{ pausar: true, motivo }` se o contato estiver em `opt_out`, `so_voce`, `atender === false`, `pausar_bot_master` ou `status = 'pausado_pelo_vez'`.

## 2. Importação manual de exportação JSON no Painel

Na tela `/listas` (`SubirLista.tsx`), a seção **"Sincronização manual — Abordagens do WhatsApp Bot Master (JSON)"** aceita exportações no formato array, `{ contatos: [...] }` ou mapa `telefone -> timestamp/objeto` (ex.: `contatos_enviados.json`).

## 3. Módulo de sincronização no Motor

Arquivo: `motor/src/integracoes/bot_master_sync.js`.

- Diferencia explicitamente os status: `importado`, `selecionado`, `abordagem_enviada`, `abordagem_confirmada`, `cliente_respondeu`, `atendimento_iniciado`, `pausado_pelo_vez`.
- `lerExportacaoBotMasterJson(caminho)` lê exclusivamente em modo **somente leitura**.
- `registrarAssuncaoVez(...)` e `devePausarBotMaster(...)` gerenciam a trava de handoff para impedir que o Bot Master continue disparando sequências após o Vez assumir o cliente.
- Nunca casa telefones usando apenas os últimos 8 dígitos entre DDDs diferentes.

## 4. Como conectar futuramente (opcional no Bot Master)

Quando o Ryan autorizar alterar o `whatsapp-bot-master`, bastará adicionar dois hooks HTTP:
1. Ao confirmar envio de abordagem inicial: `POST http://localhost:3001/api/integracoes/bot-master` com header `x-vez-bot-master-secret`.
2. Antes de disparar follow-up automático: `GET http://localhost:3001/api/integracoes/bot-master?telefone=<telefone_completo>` e pular se `pausar === true`.
