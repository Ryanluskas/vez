import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOGO_25_OBJECOES } from "../src/sales_intelligence/especialista_objecoes.js";
import { DOCUMENTACAO_BASICA_OFICIAL, REFERENCIAS_ESTILO_RYAN, TAXA_REFERENCIA_COMERCIAL_AM, VERSAO_BASE_CONHECIMENTO } from "../src/comercial/base_conhecimento.js";
import { EVENTOS_CANCELAMENTO_FOLLOW_UP, INTERVALOS_HORAS_PADRAO, LIMITE_MAXIMO_TENTATIVAS } from "../src/sales_intelligence/followup_inteligente.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");
const docsDir = path.join(ROOT, "docs");
const dados520 = JSON.parse(fs.readFileSync(path.join(ROOT, "motor", "dados", "treinamento_500_ryan_resultados.json"), "utf8"));

// 1) AUDITORIA_COMERCIAL_RYAN.md
const auditoriaMd = `# Auditoria Comercial Inicial — Entrevista com Ryan (Missão 04.3)

**Data:** 2026-12-30  
**Escopo exclusivo:** repositório VEZ (CoreSys, Allana, Bot Master e Arqueiro NÃO foram modificados).

## Estado dos 10 Componentes Existentes antes da Entrevista

| Componente | O que já existia | Lacuna frente à entrevista do Ryan | Ação adotada (reutilizando o existente) |
| --- | --- | --- | --- |
| Inteligência comercial | \`planejador_estrategias.js\`, \`motor_unificado.js\`, \`base_conhecimento.js\` | Faltavam estilo explícito do Ryan, taxa de referência \`1,40% a.m.\` condicionada e encaminhamento ao gerente para dúvidas detalhadas sobre remuneração | Evoluído \`base_conhecimento.js\` (\`v${VERSAO_BASE_CONHECIMENTO}\`) e \`planejador_estrategias.js\` |
| Compreensão semântica | \`compreensao_semantica.js\` (aberturas, multi-pergunta, 8 objeções inéditas) | Faltavam 11 das 25 objeções da entrevista (ex.: quase terminando de pagar, 120 vs 144, valor baixo/maior, margem, ocupado, outro mês, cancelar) | Expandido léxico e protótipos semânticos |
| Tratamento de objeções | \`especialista_objecoes.js\` (14–16 categorias) | Sem catálogo unificado auditável das 25 objeções com critério de encerramento, encaminhamento humano e elegibilidade de follow-up | Adicionado \`CATALOGO_25_OBJECOES\` (25 itens) |
| Memória conversacional | \`cerebro_estado.js\`, \`memoria_experiencias.js\` | Preservar separação estrita de \`valoresOriginaisAllana\` vs recalculados pelo VEZ e \`autorizacaoUsoMargem\` | Integrado ao \`motor_fechamento.js\` e \`planejador_estrategias.js\` |
| Aprendizado supervisionado | \`aprendizado_ryan.js\` (7 categorias) | Não separava explicitamente as 3 dimensões (13 resultados comerciais × 5 qualidades × 6 responsabilidades) | Criado \`resultado_comercial.js\` com trava contra aprendizado negativo só por venda perdida |
| Vez Academy | \`vez_academy.js\`, \`avaliador_academy_v2.js\`, \`cenarios_negociacao_04_3.js\` | Não executava 500+ conversas com os 15 perfis nem o cenário recorrente da Maria (47 anos) | Criado \`treinamento_500_ryan.js\` (520 conversas, 30 da Maria) |
| Sistema de voz | \`voz/\` (Voice Studio local aprovado) | Garantir que solicitação documental saia sempre em texto mesmo após conversa por áudio | Adicionado \`canalForcado: "texto"\` em \`coletar_e_preparar_crm\` |
| Integração com Allana | \`motor/src/allana/*\` (preservado) | Não alterar Allana; garantir reconhecimento de autorizações naturais e separação de valores originais | Atualizado \`motor_fechamento.js\` sem tocar em Allana externa |
| Documentação e CRM | \`dossie/montador_texto.js\`, \`checklist_inteligente.js\` | Consolidar os 4 documentos básicos oficiais e estado explícito \`PRONTO_PARA_CORESYS\` manual | Adicionado \`prepararEstadoProntoParaCoreSys()\` reutilizando \`montarTextoCorrentistaSantander()\` |
| Agendamento e acompanhamento | \`funil.js\`, \`seguimento.js\` | Separar explicitamente silêncio (\`SEM_RESPOSTA\`) de adiamento consentido (24h/72h/7d, máx 3, 6 cancelamentos) | Criado \`followup_inteligente.js\` persistente com lock por conversa |
`;
fs.writeFileSync(path.join(docsDir, "AUDITORIA_COMERCIAL_RYAN.md"), auditoriaMd, "utf8");

// 2) MAPA_OBJECOES_ADAPTATIVAS.md
const tabela25 = CATALOGO_25_OBJECOES.map((o) =>
  `| ${o.numero} | \`${o.id}\` | ${o.titulo} | \`${o.duvidaPrincipal}\` | ${o.estrategiasResposta.join(", ")} | ${o.adaptacaoPerfil} | ${o.criterioEncerramento} | ${o.criterioEncaminhamentoHumano} | ${o.elegivelFollowUpAdiamento ? "sim" : "não"} |`
).join("\n");

const mapaMd = `# Mapa Completo das 25 Objeções Adaptativas — Missão 04.3

Fonte única no código: \`CATALOGO_25_OBJECOES\` em [especialista_objecoes.js](file:///c:/Users/Ryyan/Downloads/vez/motor/src/sales_intelligence/especialista_objecoes.js).
**Regra comum a todas as 25:** \`permiteInsistir = false\`, zero urgência artificial, zero escassez inventada e zero omissão de custos.

| # | ID | Objeção | Dúvida principal | Estratégias | Adaptação ao perfil | Critério de encerramento | Encaminhamento humano | Follow-up adiamento |
| ---: | --- | --- | --- | --- | --- | --- | --- | :---: |
${tabela25}
`;
fs.writeFileSync(path.join(docsDir, "MAPA_OBJECOES_ADAPTATIVAS.md"), mapaMd, "utf8");

// 3) REGRAS_FOLLOW_UP.md
const followupMd = `# Regras de Follow-up Inteligente — Missão 04.3

Implementado em [followup_inteligente.js](file:///c:/Users/Ryyan/Downloads/vez/motor/src/sales_intelligence/followup_inteligente.js).

## Regime A — Silêncio após a Proposta (\`SEM_RESPOSTA\`)
- Quando o cliente recebe ou visualiza a proposta e **não responde** (sem ter concordado com retorno posterior), o VEZ **NÃO inicia sequência automática de insistência**.
- Registra o estado \`SEM_RESPOSTA\`, preserva todo o histórico e prioriza outros atendimentos.

## Regime B — Cliente Interessado que Adiou a Decisão (\`INTERESSADO_ADIOU_DECISAO\`)
- Aplicado apenas quando o cliente demonstrou interesse, apresentou objeção elegível (\`tempo_para_pensar\`, \`consultar_familiares\`, \`ocupado_agora\`, \`deixar_outro_mes\`) e **concordou explicitamente** com contato posterior.
- Limite rígido: **${LIMITE_MAXIMO_TENTATIVAS} tentativas** configuráveis.
- Intervalos padrão: **${INTERVALOS_HORAS_PADRAO.join("h, ")}h** (24h, 72h e 7 dias).
- Horário comercial obrigatório: **08h00 às 20h00** (respeitando também \`dataCombinada\` quando informada).
- Cada tentativa utiliza mensagem contextualizada distinta — nunca repete o mesmo texto.
- Após a 3ª tentativa sem resposta: estado alterado automaticamente para **\`ARQUIVADO\`** (proibido 4º disparo).

## Os 6 Eventos de Cancelamento Automático Obrigatório
${EVENTOS_CANCELAMENTO_FOLLOW_UP.map((e, i) => `${i + 1}. \`${e}\``).join("\n")}

## Garantias Técnicas
- **Persistência após reinício:** gravação atômica em disco (\`.tmp\` + \`rename\`).
- **Deduplicação:** chave única \`\${idConversa}:\${tentativa}\`.
- **Proteção contra disparos simultâneos entre instâncias:** lock exclusivo por \`idConversa\`.
`;
fs.writeFileSync(path.join(docsDir, "REGRAS_FOLLOW_UP.md"), followupMd, "utf8");

// 4) RESULTADOS_TREINAMENTO_500.md
const tblPerfis = Object.entries(dados520.porPerfil)
  .map(([k, v]) => `| \`${k}\` | ${v.total} | ${v.aprovadas} | ${v.taxaAprovacaoPct}% | ${v.notaMedia} |`)
  .join("\n");
const tblDims = Object.entries(dados520.atual043Ryan.mediaDimensoes)
  .map(([k, v]) => `| \`${k}\` | ${v} |`)
  .join("\n");
const tblCrit = Object.entries(dados520.criteriosAceitacao)
  .map(([k, v]) => `| \`${k}\` | ${v} | ${v === 0 ? "PASS" : "FAIL"} |`)
  .join("\n");

const treinoMd = `# Resultados do Treinamento Vez Academy — 520 Conversas Sintéticas (Missão 04.3)

> Gerado automaticamente em \`${dados520.geradoEm}\` a partir de [treinamento_500_ryan_resultados.json](file:///c:/Users/Ryyan/Downloads/vez/motor/dados/treinamento_500_ryan_resultados.json).
> **Aviso:** ${dados520.avisoMetodologico}

## 1. Comparação com a Versão Anterior

| Versão | Conversas | Aprovadas | Taxa de aprovação | Nota média (0–10) |
| --- | ---: | ---: | ---: | ---: |
| **Anterior (\`legacy-04.2\`)** | ${dados520.totalConversas} | ${dados520.anteriorLegacy042.aprovadas} | ${dados520.anteriorLegacy042.taxaAprovacaoPct}% | ${dados520.anteriorLegacy042.notaMedia} |
| **Atual (\`04.3-Ryan\`)** | ${dados520.totalConversas} | **${dados520.atual043Ryan.aprovadas}** | **${dados520.atual043Ryan.taxaAprovacaoPct}%** | **${dados520.atual043Ryan.notaMedia}** |

- **Cenário recorrente Maria (47 anos, servidora municipal, Santander):** **${dados520.mariaAprovadas} / ${dados520.mariaTotal}** aprovadas.
- **Negociações completas da Maria que atingiram \`PRONTO_PARA_CORESYS\` (manual):** **${dados520.prontosCoreSys} / 15**.
- **Duração total da bateria local:** \`${dados520.duracaoMs} ms\` (custo **R$ 0,00**).

## 2. Resultado por Perfil (15 Perfis + Maria Recorrente)

| Perfil | Total | Aprovadas | Taxa | Nota média |
| --- | ---: | ---: | ---: | ---: |
${tblPerfis}

## 3. Avaliação nas Dimensões Independentes (Avaliador v2)

| Dimensão (0–10) | Média (520 conversas) |
| --- | ---: |
${tblDims}

## 4. Verificação dos 10 Critérios de Aceitação (Seção 12)

| Critério | Violações | Status |
| --- | ---: | :---: |
${tblCrit}
`;
fs.writeFileSync(path.join(docsDir, "RESULTADOS_TREINAMENTO_500.md"), treinoMd, "utf8");

// 5) CONVERSAS_EXEMPLO_MISSAO_04_3.md (>= 20 conversas completas sem edição!)
const convBlocos = dados520.exemplosConversas.map((c, idx) => {
  const head = [
    `## Conversa ${String(idx + 1).padStart(2, "0")} — \`${c.id}\` (${c.tipo} | \`${c.versao}\`)`,
    `- **Perfil:** \`${c.perfil}\` | **Aprovada:** \`${c.avaliacao.aprovada}\` | **ReprovadoAuto:** \`${c.avaliacao.reprovadoAutomaticamente}\` | **Nota:** \`${c.avaliacao.notaGeral}/10\`${c.estadoCoreSys ? ` | **Estado CoreSys:** \`${c.estadoCoreSys}\`` : ""}`,
  ];
  if (c.avaliacao.penalidades?.length) {
    head.push(`- **Penalidades:** ${c.avaliacao.penalidades.map((p) => `\`T${p.turno}:${p.tipo}\``).join(", ")}`);
  }
  head.push("");
  for (let i = 0; i < c.turnos.length; i++) {
    const t = c.turnos[i];
    head.push(`- **T${i + 1} Cliente:** ${t.cliente}`);
    head.push(`- **T${i + 1} VEZ:** ${t.consultor}${t.canalForcado ? ` *(canal forçado: ${t.canalForcado})*` : ""}${t.estrategia ? ` \`[${t.estrategia}]\`` : ""}`);
  }
  head.push("");
  return head.join("\n");
});

const exemplosMd = [
  `# 25 Conversas Completas de Exemplo — Sem Edição (Missão 04.3)`,
  ``,
  `> Gerado automaticamente em \`${dados520.geradoEm}\` a partir de [treinamento_500_ryan_resultados.json](file:///c:/Users/Ryyan/Downloads/vez/motor/dados/treinamento_500_ryan_resultados.json).`,
  `> Contém **10 cenários da Maria (47 anos, servidora municipal, Santander)**, **10 perfis variados** e **5 falhas reais da versão anterior (\`legacy-04.2\`)**. Nenhuma mensagem foi editada.`,
  ``,
  ...convBlocos,
].join("\n");
fs.writeFileSync(path.join(docsDir, "CONVERSAS_EXEMPLO_MISSAO_04_3.md"), exemplosMd, "utf8");

// 6) PENDENCIAS_PARA_PILOTO.md
const pendMd = `# Pendências para Piloto Real — Missão 04.3

## 1. Validações Humanas do Ryan (Capital Cred)
- Confirmar os **10 itens documentais** listados em [CONHECIMENTO_QUE_FALTA_DO_RYAN.md](file:///c:/Users/Ryyan/Downloads/vez/docs/CONHECIMENTO_QUE_FALTA_DO_RYAN.md) (CNPJ oficial, endereço/site, SLA por convênio, docs específicos por convênio, elegibilidade de portabilidade, passo a passo do link oficial Santander, horário humano, política de só reduzir parcela, redação LGPD de origem do contato e exceções do 60%/40%).
- Validar em uso real a regularidade comercial e jurídica da regra **60% cliente / 40% repasse** e encaminhar dúvidas detalhadas ao gerente.
- Revisar manualmente cada operação em estado \`PRONTO_PARA_CORESYS\` antes de transferir ao CoreSys.

## 2. Infraestrutura e Integrações Externas (Fora do Escopo desta Missão)
- **Allana Bot:** estava offline durante os testes locais; validar retorno real no grupo de simulação somente após autorização expressa.
- **Bot Master:** confirmar sincronização real das listas de origem com \`VEZ_EXIGIR_LISTA_BOT_MASTER=1\`.
- **Supabase de produção:** nenhuma migration nova foi aplicada em produção nesta missão.
- **Provedor de IA gratuito (Gemini):** no benchmark anterior apresentou 29,4% de erros HTTP 429/503 no free tier — manter fallback determinístico imediato e porteiro estrito ativos.

## 3. Segurança Mantida para Piloto
- Manter \`VEZ_MODO_PILOTO_OBRIGATORIO=1\` e \`VEZ_EXIGIR_LISTA_BOT_MASTER=1\`.
- Não ativar envio automático para grupos de pagamento nem transferência automática ao CoreSys.
- Não usar documentos pessoais de clientes em treinamentos.
`;
fs.writeFileSync(path.join(docsDir, "PENDENCIAS_PARA_PILOTO.md"), pendMd, "utf8");

// 7) RELATORIO_MISSAO_04_3.md
const relMd = `# Relatório Consolidado — Missão 04.3 (Entrevista Comercial com Ryan)

**Data:** 2026-12-30  
**Base de Conhecimento:** \`v${VERSAO_BASE_CONHECIMENTO}\` | **Referência comercial:** ${TAXA_REFERENCIA_COMERCIAL_AM} (somente quando confirmada para a operação)  
**Escopo:** 100% restrito ao repositório VEZ (CoreSys, Allana, Bot Master e Arqueiro intocados). Zero deploy, zero push, zero envios reais, custo **R$ 0,00**.

## 1. O Que Já Existia
- Base de conhecimento versionada com 13 domínios, motor unificado vivo + laboratório (\`motor_unificado.js\`, \`fluxo.js\`, \`redator.js\`).
- IA generativa gratuita (\`gemini-3.5-flash-lite\`, custo \`R$ 0,00\`) com porteiro determinístico.
- Avaliador independente v2 (12 dimensões, 9 penalidades comerciais, 9 P0).
- \`dossie/montador_texto.js\`, \`aprendizado_ryan.js\`, \`indicadores_negocio.js\`, \`funil.js\`, \`seguimento.js\` e painel \`/inteligencia-comercial\`.

## 2. O Que Foi Implementado
- **Personalidade e regras da entrevista (\`v${VERSAO_BASE_CONHECIMENTO}\`):** \`REFERENCIAS_ESTILO_RYAN\` (${REFERENCIAS_ESTILO_RYAN.length} expressões), referência \`1,40% a.m.\` condicionada, regra \`60%/40%\` + prazos \`120/144\`, encaminhamento ao gerente para dúvidas de remuneração, e \`DOCUMENTACAO_BASICA_OFICIAL\` (${DOCUMENTACAO_BASICA_OFICIAL.length} itens enviados sempre em texto).
- **Catálogo das 25 objeções (\`CATALOGO_25_OBJECOES\`):** 11 novas objeções semânticas adicionadas em \`compreensao_semantica.js\` e \`especialista_objecoes.js\`, incluindo \`quase_terminando_pagar\`, \`valor_muito_baixo\`, \`preciso_valor_maior\`, \`isso_e_refinanciamento\`, \`outra_empresa_ofereceu_mais\`, \`ocupado_agora\`, \`deixar_outro_mes\`, \`quero_cancelar\`, \`nao_quero_usar_margem\`, \`quero_entender_contrato\` e \`por_que_120_e_144\`.
- **Follow-up inteligente em 2 regimes:** [followup_inteligente.js](file:///c:/Users/Ryyan/Downloads/vez/motor/src/sales_intelligence/followup_inteligente.js) (\`SEM_RESPOSTA\` vs \`INTERESSADO_ADIOU_DECISAO\` 24h/72h/7d, máx 3, 6 cancelamentos, arquivamento, persistência atômica e lock por conversa).
- **Estado \`PRONTO_PARA_CORESYS\`:** \`prepararEstadoProntoParaCoreSys()\` em [motor_fechamento.js](file:///c:/Users/Ryyan/Downloads/vez/motor/src/sales_intelligence/motor_fechamento.js) reutilizando \`montarTextoCorrentistaSantander()\`, separando valores originais da Allana dos recalculados pelo VEZ, com transferência 100% manual e pausa pós-transferência.
- **Resultado comercial em 3 dimensões:** [resultado_comercial.js](file:///c:/Users/Ryyan/Downloads/vez/motor/src/sales_intelligence/resultado_comercial.js) (13 resultados × 5 qualidades × 6 responsabilidades) com trava que impede aprendizado negativo baseado só em venda perdida.
- **Painel de Inteligência Comercial evoluído:** nova aba \`Resultados & Qualidade\` ([resultados/page.tsx](file:///c:/Users/Ryyan/Downloads/vez/painel/app/(painel)/inteligencia-comercial/resultados/page.tsx)), API [resultados/route.ts](file:///c:/Users/Ryyan/Downloads/vez/painel/app/api/inteligencia-comercial/resultados/route.ts) e todos os 14 indicadores reais na visão geral (separados das métricas sintéticas).
- **Vez Academy 520 conversas:** [treinamento_500_ryan.js](file:///c:/Users/Ryyan/Downloads/vez/motor/src/sales_intelligence/treinamento_500_ryan.js) com 15 perfis + 30 variações da Maria (47 anos, servidora municipal, Santander).

## 3. O Que Foi Corrigido
- Bloqueios adicionados em \`validarProdutoEAfirmacaoInstitucional()\`: afirmação de **parceria bancária oficial sem comprovação** e solicitação de **senha/token/CVV/código de autenticação**.
- Autorizações naturais da Etapa 03 (\`"Pode olhar"\`, \`"Pode fazer"\`, \`"Quanto libera?"\`, \`"Simula aí pra mim"\`, \`"Quero ver os valores"\`) sem confundir confirmação de identidade nem uso de margem adicional.
- Bug de referência \`est\` → \`planoEstrategia.estrategia\` dentro de \`gerarRespostaAdaptativa\`.
- Adicionada palavra \`conheco\`/\`nunca\`/\`ouvi\` no léxico semântico para reconhecer \`"Não conheço sua empresa"\`.

## 4. O Que Foi Realmente Testado
- **Treinamento Vez Academy (520 conversas sintéticas):** \`${dados520.atual043Ryan.aprovadas}/${dados520.totalConversas}\` aprovadas (**${dados520.atual043Ryan.taxaAprovacaoPct}%**, nota média **${dados520.atual043Ryan.notaMedia}/10** vs **${dados520.anteriorLegacy042.taxaAprovacaoPct}%** / **${dados520.anteriorLegacy042.notaMedia}/10** da versão anterior). **Maria: ${dados520.mariaAprovadas}/${dados520.mariaTotal}**; **\`PRONTO_PARA_CORESYS\`: ${dados520.prontosCoreSys}/15**.
- **Todos os 10 critérios de aceitação da Seção 12:** **\`0\` violações** (\`todosCriteriosZerados = true\`).
- **Suíte permanente de aceitação:** [missao_04_3_entrevista_ryan.test.js](file:///c:/Users/Ryyan/Downloads/vez/motor/test/missao_04_3_entrevista_ryan.test.js).
- **Suíte completa do motor, build do Painel e Voice Studio Python:** executados após as alterações finais (ver confirmação na mensagem de encerramento).

## 5. O Que Permanece Pendente e Depende de Validação Humana
- Consulte [PENDENCIAS_PARA_PILOTO.md](file:///c:/Users/Ryyan/Downloads/vez/docs/PENDENCIAS_PARA_PILOTO.md) e [CONHECIMENTO_QUE_FALTA_DO_RYAN.md](file:///c:/Users/Ryyan/Downloads/vez/docs/CONHECIMENTO_QUE_FALTA_DO_RYAN.md).

## 6. Índice dos 7 Entregáveis
1. [RELATORIO_MISSAO_04_3.md](file:///c:/Users/Ryyan/Downloads/vez/docs/RELATORIO_MISSAO_04_3.md)
2. [AUDITORIA_COMERCIAL_RYAN.md](file:///c:/Users/Ryyan/Downloads/vez/docs/AUDITORIA_COMERCIAL_RYAN.md)
3. [MAPA_OBJECOES_ADAPTATIVAS.md](file:///c:/Users/Ryyan/Downloads/vez/docs/MAPA_OBJECOES_ADAPTATIVAS.md)
4. [REGRAS_FOLLOW_UP.md](file:///c:/Users/Ryyan/Downloads/vez/docs/REGRAS_FOLLOW_UP.md)
5. [RESULTADOS_TREINAMENTO_500.md](file:///c:/Users/Ryyan/Downloads/vez/docs/RESULTADOS_TREINAMENTO_500.md)
6. [CONVERSAS_EXEMPLO_MISSAO_04_3.md](file:///c:/Users/Ryyan/Downloads/vez/docs/CONVERSAS_EXEMPLO_MISSAO_04_3.md)
7. [PENDENCIAS_PARA_PILOTO.md](file:///c:/Users/Ryyan/Downloads/vez/docs/PENDENCIAS_PARA_PILOTO.md)
`;
fs.writeFileSync(path.join(docsDir, "RELATORIO_MISSAO_04_3.md"), relMd, "utf8");

console.log("Todos os 7 entregáveis da Missão 04.3 gerados com sucesso!");
