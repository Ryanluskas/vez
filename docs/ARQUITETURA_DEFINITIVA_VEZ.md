# Arquitetura operacional do VEZ

O VEZ atende uma operação privada supervisionada. O painel usa a sessão Supabase do consultor. O motor local usa a mesma conta, recebe eventos do gateway e separa o grupo de simulações das conversas individuais. A fila e o histórico operacional ficam no Postgres com isolamento por usuário.

O funil de atendimento, as pendências humanas, o controle de opt-out e as barreiras de envio existentes continuam sendo a base. A etapa da simulação e do CRM tem transições próprias, restritas às funções do banco. O retorno do grupo chega primeiro à fila, depois é interpretado e segue para conferência. A versão da regra e o resultado original acompanham cada revisão.

| Projeto | Relação com o fluxo |
| --- | --- |
| VEZ | Atendimento, supervisão, simulações, documentos e CRM operacional. O caminho em Downloads aponta para a mesma árvore em D:. |
| Allana / WhatsApp Simulações Bot | Mesmo produto nesta cópia. Fila SQLite, requisições WhatsApp, simulação e resposta citada. |
| ArqueiroBot | O adaptador da Allana chama o RPA do Arqueiro para consultar o Santander. O VEZ consome o retorno da Allana. |
| WhatsApp Bot Master | Botzapzap, ferramenta WAHA de mensageria e consentimento. Serve de referência para isolamento de sessões. |
| Bot Empresário | RPA de crédito via planilha. O fluxo auditado não depende dele. |
| CoreSys | Relatórios locais e materiais de interface. O cadastramento desta fase é manual e o contrato de integração permanece pendente. |

Nenhum portal, grupo, banco de dados ou registro real foi usado na auditoria de código.
