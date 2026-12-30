# Gerenciamento de Listas e Campanhas (`/listas`)

A seção **Listas e Campanhas** agora está vinculada diretamente na barra lateral do painel (`painel/components/painel/Rail.tsx`).

## 1. Importador multi-formato (`painel/lib/listas/importador.mjs`)

- Suporta **CSV**, **TXT estruturado** (`;`, `,`, `\t`, `|`), **XLS** e **XLSX**.
- Leitura XLSX com `raw: false` e parser CSV/TXT preservando todos os campos como string: **zeros à esquerda nunca são perdidos** em CPF, matrícula, DDD ou telefone.
- Auto-mapeamento flexível de colunas (editável na prévia antes de confirmar):
  - Nome completo, Primeiro nome, CPF, Telefone/Celular (obrigatório), DDD (se separado), Cidade, Estado/UF, Convênio, Banco, Matrícula, Observações, ID de origem.
- Validação rigorosa de telefone (`normalizarTelefoneCompleto`):
  - Exige código do país + DDD válido + número local completo.
  - Rejeita DDD `00`, `99`, números repetidos e sequências inválidas.
  - Nunca casa apenas os 8 últimos dígitos entre DDDs diferentes.
- Detecta duplicidades internas (inclusive variação do 9º dígito **no mesmo DDD**) e sinaliza conflitos de CPF no mesmo telefone.
- Metadados suportados por lista: cidade, UF, convênio, origem, responsável, número WhatsApp associado, situação e histórico.
  - Se a Migration 30 ainda não estiver aplicada no Supabase, o sistema aplica fallback seguro salvando os metadados em `lista_clientes.dados._meta_lista` sem quebrar a importação.

## 2. Múltiplas listas simultâneas

Importar uma nova lista **nunca apaga, substitui ou descaracteriza** listas anteriores. O reconhecimento no motor consulta todas as listas (ativas e históricas), preservando a cidade/campanha original de cada cliente mesmo quando ele responde dias ou semanas depois.

## 3. Painel de resultados (`painel/components/listas/DashboardListas.tsx` + `metricas.mjs`)

- **7 filtros reais:** busca textual, cidade, convênio, número WhatsApp associado, situação, data inicial e data final.
- **15 métricas reais** (zero números inventados):
  1. Importados
  2. Aguardando abordagem
  3. Abordagens enviadas
  4. Confirmadas
  5. Não responderam
  6. Responderam (+ taxa %)
  7. Identidades confirmadas
  8. Simulações autorizadas (+ taxa %)
  9. Solicitadas à Allana
  10. Aguardando Allana
  11. Simulações recebidas
  12. Propostas apresentadas
  13. Documentação recebida
  14. Prontos para CRM (+ taxa %)
  15. Sem interesse / bloqueados

## 4. Demonstração interativa em `/listas`

O componente `DemonstracaoFluxoComercial.tsx` permite avançar passo a passo um caso 100% fictício (CPF `529.982.247-25`, Araguaína, matrícula `00048192`) cobrindo:
Importação → Bot Master → Identidade confirmada (≠ autorização) → Pedido 3 linhas Allana (simulado) → Regra 60/40 (`R$ 10.000,00` → `R$ 6.000,00` cliente / `R$ 4.000,00` PS) → Documentação → Texto Correntista e alerta **"Nova proposta pronta para conferência."**.
