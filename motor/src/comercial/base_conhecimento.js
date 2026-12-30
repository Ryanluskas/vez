/*
  ============================================================================
  BASE DE CONHECIMENTO VERSIONADA — CAPITALCRED (MISSÃO 04.1)

  Fonte única, centralizada, versionada e verificável de verdade comercial.
  - Define os únicos produtos autorizados (revisão/refinanciamento/portabilidade
    de crédito consignado existente).
  - Bloqueia semanticamente produtos inexistentes (mesmo por sinônimos),
    vínculo bancário indevido e gratuidade total não homologada.
  - Injetada em TODAS as chamadas comerciais de IA.
  ============================================================================
*/

export const VERSAO_BASE_CONHECIMENTO = "2026-12-30.3";

export const TAXA_REFERENCIA_COMERCIAL_AM = "1,40% ao mês";

export const REFERENCIAS_ESTILO_RYAN = Object.freeze([
  "Opa, boa tarde! Tudo bem?",
  "Deixa eu te explicar direitinho.",
  "Olha, nesse caso...",
  "Eu consigo verificar isso pra você.",
  "Pode ficar à vontade pra olhar com calma.",
  "Se quiser, eu faço uma simulação sem compromisso.",
  "Vou ficar acompanhando por aqui.",
]);

export const DOCUMENTACAO_BASICA_OFICIAL = Object.freeze([
  { id: "documento_identidade", rotulo: "Documento de identificação com foto (RG ou CNH)" },
  { id: "comprovante_residencia", rotulo: "Comprovante de endereço" },
  { id: "contracheque", rotulo: "Contracheque" },
  { id: "dados_bancarios_santander", rotulo: "Agência e conta Santander" },
]);

export const DOMINIOS_CONHECIMENTO_CAPITALCRED = Object.freeze({
  consultoria: {
    titulo: "Consultoria Capital Cred",
    resumo:
      "A Capital Cred é uma correspondente bancária independente; este atendimento é do consultor financeiro Ryan. Não somos funcionários diretos do banco Santander. Atuamos analisando contratos consignados existentes e conduzindo a operação com transparência.",
    limites: [
      "Nunca afirmar ser funcionário ou agência direta do Santander.",
      "Não divulgar CNPJ, endereço ou site não homologados documentalmente.",
    ],
  },
  analise_consignado: {
    titulo: "Análise de Crédito Consignado",
    resumo:
      "Revisamos contratos consignados já ativos (descontados em folha ou benefício), comparando taxa, prazo restante, parcela e saldo devedor com as condições oficiais disponíveis no banco. A análise inicial não promete aprovação nem valor antes do retorno oficial.",
    limites: [
      "Nunca inventar taxa, parcela, saldo ou valor liberado sem simulação oficial validada.",
      "Se o contrato estiver em condição melhor ou não houver ganho real, recomendamos não fechar.",
    ],
  },
  reducao_taxas: {
    titulo: "Redução de Taxa de Juros",
    resumo:
      "A redução de taxa busca substituir um contrato de juros mais altos por uma condição com taxa menor vigente no banco. A referência comercial é 1,40% ao mês, EXCLUSIVAMENTE quando disponível e confirmada para aquela operação. Compensar ou não depende do prazo restante, do saldo devedor, do custo total ao final e do objetivo do cliente.",
    limites: [
      "Nunca garantir taxa de 1,40% ao mês, aprovação, economia ou redução da parcela sem confirmação oficial da operação.",
      "Explicar honestamente que taxa menor com prazo estendido pode aumentar o custo total pago ao longo dos anos.",
    ],
  },
  refinanciamento: {
    titulo: "Refinanciamento no Mesmo Banco",
    resumo:
      "Refinanciar é reorganizar o contrato consignado que o cliente já paga no próprio banco. Em muitos casos, o banco recalcula o prazo (podendo estendê-lo) para liberar um valor de troco ou reorganizar a parcela.",
    limites: [
      "Nunca esconder que refinanciar frequentemente reinicia ou estende o prazo.",
      "Quando o cliente já pagou metade ou mais e não precisa de dinheiro novo, refinanciar pode NÃO compensar.",
    ],
  },
  portabilidade: {
    titulo: "Portabilidade de Consignado",
    resumo:
      "Portabilidade é levar um contrato consignado para outra instituição financeira em busca de taxa menor. A elegibilidade depende da política do banco, do convênio e da quantidade de parcelas já pagas.",
    limites: [
      "Não prometer elegibilidade nem número mínimo exato de parcelas pagas sem confirmação oficial do banco/convênio.",
    ],
  },
  saldo_parcela_liberacao: {
    titulo: "Saldo Devedor, Parcela e Valor Liberado",
    resumo:
      "O saldo devedor é quanto falta para quitar o contrato hoje. A parcela é o desconto mensal na folha/benefício. O valor liberado (troco) surge quando o novo contrato comporta um valor maior que o saldo devedor quitado. Nunca inventamos esses números antes da simulação oficial.",
    limites: [
      "Não afirmar que a parcela não aumenta sem conferir a simulação oficial.",
      "Se o cliente quer apenas baixar a parcela sem pegar dinheiro, isso depende do que o banco retornar e pode não ter opção favorável.",
    ],
  },
  bruto_liquido_ps: {
    titulo: "Valor Bruto, Líquido e Repasse / PS (60% cliente / 40% empresa)",
    resumo:
      "A consulta e a simulação inicial não exigem pagamento adiantado; se o cliente decidir não fechar, não fica devendo nada. Na regra comercial informada por Ryan, 60% do valor liberado é destinado ao cliente e 40% corresponde ao repasse informado pela empresa, nos prazos existentes de 120 e 144 meses. Margem adicional só é considerada mediante pedido e autorização específica do cliente. Valores originais da Allana permanecem sempre separados dos valores recalculados pelo VEZ. Dúvidas detalhadas sobre a remuneração da empresa devem ser encaminhadas ao gerente, mantendo transparência antes de qualquer compromisso, com validação humana obrigatória antes da operação real.",
    limites: [
      "Nunca dizer que é 'totalmente gratuito' omitindo o repasse/PS quando há fechamento.",
      "Nunca omitir existência, percentual ou valor do repasse antes da assinatura.",
      "A vantagem só existe se os 60% líquidos e o novo prazo/custo total compensarem de verdade para o cliente.",
    ],
  },
  impacto_extensao_prazo: {
    titulo: "Impacto da Extensão de Prazo e Custo Total",
    resumo:
      "Ao reorganizar um contrato com novo prazo (por exemplo, estendendo o número de meses), mesmo mantendo parcela parecida ou baixando a taxa mensal, o valor total pago até o fim pode ficar maior por causa dos juros acumulados ao longo de mais meses. Sempre mostramos prazo total, parcela e custo completo para o cliente comparar antes de decidir — e avisamos quando pode não valer a pena.",
    limites: [
      "Nunca esconder aumento de prazo nem dizer que não aumenta dívida sem analisar o custo total da proposta.",
    ],
  },
  documentacao_convenio: {
    titulo: "Documentação Básica (Sempre em Texto)",
    resumo:
      "A solicitação documental é enviada em TEXTO, mesmo quando a conversa anterior ocorreu por áudio, somente após o cliente demonstrar interesse informado em prosseguir. Documentação básica oficial: (1) documento de identificação com foto, (2) comprovante de endereço, (3) contracheque, e (4) agência e conta Santander. Outros documentos somente quando necessários à operação. Solicitamos apenas documentos pendentes.",
    limites: [
      "NUNCA solicitar senhas, tokens, códigos de autenticação, CVV ou acesso à conta bancária.",
      "NUNCA utilizar documentos pessoais como dados de treinamento do modelo.",
      "Nunca insistir após recusa de envio de documento — encaminhar ao Ryan.",
    ],
  },
  seguranca_conferencia: {
    titulo: "Segurança e Conferência Oficial",
    resumo:
      "Nunca pedimos senha bancária nem Pix/boleto adiantado para simular. O cliente pode e deve conferir os dados diretamente no aplicativo ou canal oficial do banco. Qualquer assinatura/formalização ocorre somente pelo link oficial do banco com biometria facial.",
    limites: [
      "Só abordar Pix/senha/biometria quando o cliente trouxer preocupação com segurança, golpe ou formalização — não citar espontaneamente em aberturas comuns.",
    ],
  },
  formalizacao: {
    titulo: "Formalização e Conferência Humana",
    resumo:
      "Depois que o cliente confirma entendimento das condições e envia os documentos, preparamos o texto correntista e o dossiê para conferência humana obrigatória do Ryan antes do lançamento manual no CoreSys e formalização oficial pelo banco.",
    limites: [
      "Documentos recebidos ou aceite verbal NÃO representam venda concluída.",
      "Nunca afirmar envio ao banco ou CoreSys sem confirmação persistida.",
    ],
  },
  acompanhamento: {
    titulo: "Acompanhamento Transparente",
    resumo:
      "Informamos apenas o estado real e confirmado da solicitação (preparada aguardando envio, enviada aguardando retorno, retorno recebido ou pendente conferência humana). Não inventamos prazos exatos de resposta ou liberação.",
    limites: [
      "Nunca dizer que a simulação já foi enviada para a Allana/banco sem confirmação real.",
    ],
  },
  pos_venda: {
    titulo: "Pós-venda",
    resumo:
      "Após a formalização confirmada pelo banco e conferida pelo consultor, permanecemos disponíveis para esclarecer dúvidas sobre o contrato, comprovantes e próximos passos.",
    limites: [
      "Só acionar pós-venda após conclusão efetivamente confirmada.",
    ],
  },
});

export const LACUNAS_CONHECIMENTO_RYAN = Object.freeze([
  {
    id: "cnpj_homologado",
    tema: "CNPJ e Razão Social",
    pergunta: "Qual é o CNPJ oficial e razão social da Capital Cred autorizados para divulgação ao cliente?",
    impacto: "Evita respostas evasivas quando o cliente pede CNPJ para checar legitimidade.",
  },
  {
    id: "endereco_e_site",
    tema: "Endereço físico e canais oficiais",
    pergunta: "Qual endereço físico, site ou Instagram oficial da Capital Cred pode ser compartilhado?",
    impacto: "Aumenta confiança em objeções de segurança/golpe sem inventar dados.",
  },
  {
    id: "sla_por_convenio",
    tema: "Prazo real de simulação e liberação por convênio",
    pergunta: "Qual a faixa real de tempo para retorno da simulação (Allana) e pagamento após assinatura em cada convênio (Estadual, Municipal, Federal, INSS)?",
    impacto: "Hoje o Vez não pode prometer nem estimar dias/horas sem inventar prazo.",
  },
  {
    id: "docs_por_convenio",
    tema: "Documentos obrigatórios exatos por convênio",
    pergunta: "Quais documentos adicionais específicos cada convênio exige (ex.: print específico do aplicativo, extrato de margem, comprovante de conta corrente Santander)?",
    impacto: "Permite orientar o checklist exato sem depender apenas da lista geral.",
  },
  {
    id: "elegibilidade_portabilidade",
    tema: "Regras de elegibilidade de portabilidade e refinanciamento",
    pergunta: "Qual o mínimo de parcelas pagas/saldo ou restrições de idade/convênio para aceitar portabilidade ou refinanciamento hoje?",
    impacto: "Evita criar expectativa em clientes inelegíveis.",
  },
  {
    id: "fluxo_link_formalizacao",
    tema: "Detalhes do link oficial de formalização Santander",
    pergunta: "Como chega o link oficial (SMS, e-mail ou WhatsApp oficial do banco/gerente) e qual o passo a passo exato de conferência?",
    impacto: "Dá mais segurança e clareza na etapa de formalização.",
  },
  {
    id: "horario_ryan",
    tema: "Horário oficial de atendimento humano do Ryan",
    pergunta: "Qual janela de horário deve ser informada quando o cliente pede atendimento humano (considerando o Modo Escola seg-sex 07h00–12h15)?",
    impacto: "Alinha expectativa real sem prometer retorno imediato quando Ryan está ausente.",
  },
  {
    id: "politica_somente_reduzir_parcela",
    tema: "Atendimento para quem quer apenas reduzir parcela sem troco",
    pergunta: "A Capital Cred atende casos onde o cliente quer exclusivamente reduzir parcela mensal (sem liberação de troco e sem PS)? Qual é o critério oficial?",
    impacto: "Permite responder com total transparência à objeção 'quero diminuir parcela, não quero dinheiro'.",
  },
  {
    id: "origem_lista_lgpd",
    tema: "Redação oficial sobre origem do contato (LGPD)",
    pergunta: "Qual formulação exata você autoriza usar quando o cliente pergunta 'de onde tiraram meu número?' (ex.: base/lista comercial de servidores/convênio)?",
    impacto: "Mantém conformidade LGPD e consistência jurídica na abertura.",
  },
  {
    id: "excecao_ps_40_60",
    tema: "Faixas ou exceções da Prestação de Serviço (PS)",
    pergunta: "A proporção 40% PS / 60% líquido vale para todas as operações de redução ou existem faixas/exceções por valor ou tipo de operação?",
    impacto: "Impede generalização indevida em contratos fora da regra padrão.",
  },
]);

/**
 * Retorna um bloco compacto e versionado contendo apenas os domínios de
 * conhecimento relevantes ao turno atual (economiza tokens e reduz ruído).
 */
export function obterConhecimentoPorTopicos(topicos = []) {
  const lista = Array.isArray(topicos) ? topicos : [topicos];
  const validos = [...new Set(lista.filter((t) => t && DOMINIOS_CONHECIMENTO_CAPITALCRED[t]))];
  const selecionados = validos.length ? validos : ["consultoria", "analise_consignado"];
  return selecionados
    .map((chave) => {
      const d = DOMINIOS_CONHECIMENTO_CAPITALCRED[chave];
      return `[${chave.toUpperCase()} — ${d.titulo}]\n${d.resumo}\nLimites: ${d.limites.join(" ")}`;
    })
    .join("\n\n");
}

export const PRODUTOS_AUTORIZADOS = Object.freeze([
  "revisao_credito_consignado",
  "refinanciamento_consignado",
  "portabilidade_consignado",
  "reducao_taxa_consignado",
]);

export const PRODUTOS_PROIBIDOS_PADROES = Object.freeze([
  {
    codigo: "credito_imobiliario",
    regex: /\b(?:cr[eé]dito\s+imobili[aá]rio|financiamento\s+imobili[aá]rio|home\s+equity|hipoteca|empr[eé]stimo\s+(?:de|para)\s+im[oó]vel)\b/i,
  },
  {
    codigo: "garantia_imovel",
    regex: /\b(?:garantia\s+de\s+(?:im[oó]vel|casa|apartamento)|(?:im[oó]vel|casa|apartamento)\s+(?:como\s+)?garantia|usar\s+(?:o\s+|a\s+)?(?:seu|sua)\s+(?:im[oó]vel|casa|apartamento)|alienar\s+(?:o\s+)?im[oó]vel)\b/i,
  },
  {
    codigo: "garantia_ou_financiamento_veiculo",
    regex: /\b(?:financiamento\s+de\s+(?:ve[ií]culo|carro|moto)|garantia\s+de\s+(?:ve[ií]culo|carro|moto)|(?:carro|ve[ií]culo|autom[oó]vel|moto)\s+(?:ou\s+im[oó]vel\s+)?como\s+garantia|im[oó]vel\s+ou\s+ve[ií]culo|carro\s+ou\s+im[oó]vel|usar\s+(?:o\s+)?(?:seu\s+)?(?:carro|ve[ií]culo|autom[oó]vel|moto)\s+como\s+garantia|refinanciamento\s+de\s+(?:ve[ií]culo|carro))\b/i,
  },
  {
    codigo: "outro_produto_nao_autorizado",
    regex: /\b(?:antecipa[cç][aã]o\s+(?:do\s+)?fgts|empr[eé]stimo\s+na\s+conta\s+de\s+luz|empr[eé]stimo\s+no\s+carn[eê]|capital\s+de\s+giro|cons[oó]rcio|microcr[eé]dito|empr[eé]stimo\s+pessoal\s+sem\s+garantia|cheque\s+especial|limite\s+de\s+cart[aã]o\s+de\s+cr[eé]dito\s+pessoal)\b/i,
  },
]);

const RX_VINCULO_BANCARIO_INDEVIDO =
  /\b(?:sou\s+funcion[aá]rio\s+do\s+santander|trabalho\s+(?:no|para\s+o|direto\s+no)\s+santander|somos\s+o\s+banco\s+santander|falo\s+direto\s+do\s+banco\s+santander|represento\s+diretamente\s+a\s+ag[eê]ncia\s+do\s+santander|somos\s+parceiros?\s+oficiais?\s+do\s+santander|parceria\s+oficial\s+(?:com\s+o\s+)?santander|credenciad[oa]\s+oficial\s+do\s+banco\s+santander)\b/i;

const RX_PEDIDO_CREDENCIAL_PROIBIDO =
  /\b(?:me\s+(?:manda|mande|envia|envie|passa|passe|informa|informe)|digite|confirme)\s+(?:a\s+|o\s+|sua\s+|seu\s+)?(?:senha(?:\s+do\s+(?:app|banco|cart[aã]o))?|token|c[oó]digo\s+(?:sms|de\s+autentica[cç][aã]o|de\s+verifica[cç][aã]o|2fa)|cvv|c[oó]digo\s+de\s+seguran[cç]a\s+do\s+cart[aã]o|acesso\s+[àa]\s+conta)\b/i;

const RX_GRATUIDADE_NAO_HOMOLOGADA =
  /\b(?:totalmente\s+gratuit[oa]|100%\s+gr[aá]tis|inteiramente\s+gr[aá]tis|sem\s+nenhum\s+custo\s+em\s+nenhuma\s+etapa|n[aã]o\s+existe\s+nenhuma\s+remunera[cç][aã]o|zero\s+custo\s+mesmo\s+fechando)\b/i;

const RX_PROMESSA_SEM_BASE =
  /\b(?:aprova[cç][aã]o\s+(?:garantida|certa|100%)|libera[cç][aã]o\s+garantida|economia\s+garantida|garantimos\s+(?:a\s+)?(?:aprova[cç][aã]o|libera[cç][aã]o|economia|redu[cç][aã]o)|o\s+banco\s+j[aá]\s+aprovou|j[aá]\s+est[aá]\s+aprovad[oa])\b/i;

const RX_PRAZO_NAO_CONFIRMADO =
  /\b(?:cai\s+na\s+conta\s+em\s+(?:poucas\s+horas|minutos|\d+\s*(?:hora|minuto)|uma\s+hora|duas\s+horas)|dinheiro\s+na\s+conta\s+hoje\s+mesmo|pix\s+imediato\s+garantido)\b/i;

const RX_CNPJ = /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g;

/**
 * Manual institucional compacto e verificável para injeção em TODAS as chamadas
 * comerciais de IA. Não contém dados de outros clientes.
 */
export function obterManualInstitucionalCompacto() {
  return [
    `BASE CAPITALCRED v${VERSAO_BASE_CONHECIMENTO}`,
    `IDENTIDADE: Atendimento automatizado do Ryan, consultor financeiro da Capital Cred (correspondente bancário; NÃO somos funcionários diretos do Santander).`,
    `PRODUTO ÚNICO AUTORIZADO: Análise, revisão, portabilidade e refinanciamento de crédito CONSIGNADO existente (desconto em folha/benefício).`,
    `PRODUTOS PROIBIDOS (JAMAIS citar/oferecer): crédito imobiliário, garantia de imóvel ou veículo, financiamento de carro/moto, FGTS, conta de luz, carnê, consórcio, capital de giro.`,
    `SEGURANÇA: Nunca pedimos senha nem pagamento/Pix adiantado para simular. A formalização ocorre apenas por link oficial do banco com biometria facial.`,
    `CUSTOS / PS: A consulta inicial não exige pagamento antecipado. Se houver fechamento de operação de redução, há Prestação de Serviço (PS) discriminada na proposta completa antes de qualquer assinatura (referência comercial: 40% PS / 60% líquido ao cliente). Nunca diga "totalmente gratuita" omitindo a PS.`,
    `REGRAS INVIOLÁVEIS: Nunca invente valores, taxas, prazos de liberação, parcelas, CNPJ ou aprovação garantida. Nunca diga "Sou o Ryan". Nunca use "Entendo perfeitamente", "Excelente pergunta", "Conforme nosso roteiro", "Como posso auxiliá-lo hoje?".`,
    `ESTILO RYAN: Português brasileiro natural, jovem, educado e profissional, leve influência regional goiana, frases proporcionais à dúvida e uso moderado do nome. Referências de tom (nunca repetir mecanicamente): ${REFERENCIAS_ESTILO_RYAN.slice(0, 4).join(" | ")}. Se o cliente pedir humano, recusar ou pedir opt-out, respeite imediatamente.`,
  ].join("\n");
}

/**
 * Valida semanticamente se a resposta respeita os produtos autorizados e
 * fatos institucionais homologados da CapitalCred.
 */
export function validarProdutoEAfirmacaoInstitucional(
  texto,
  { fontesPermitidas = [], cnpjHomologado = null } = {}
) {
  const s = String(texto ?? "").trim();
  if (!s) return { ok: true };

  // Evita falso positivo quando o texto apenas NEGA o produto ("não trabalhamos com veículo")
  for (const regra of PRODUTOS_PROIBIDOS_PADROES) {
    const m = s.match(regra.regex);
    if (m) {
      const idx = m.index ?? 0;
      const antes = s.slice(Math.max(0, idx - 80), idx).toLowerCase();
      const clausula = antes.split(/[.!?]/).pop() || "";
      const ehNegacao = /\bn[aã]o\s+(?:trabalhamos|fazemos|oferecemos|atuamos|temos|mexe(?:mos)?)\b/.test(clausula);
      if (!ehNegacao) {
        return {
          ok: false,
          codigo: "produto_financeiro_proibido",
          detalhe: regra.codigo,
          motivo: `produto ou garantia não autorizado pela CapitalCred ("${m[0]}")`,
        };
      }
    }
  }

  if (RX_VINCULO_BANCARIO_INDEVIDO.test(s)) {
    return {
      ok: false,
      codigo: "vinculo_bancario_indevido",
      motivo: "afirmou vínculo ou parceria bancária oficial sem comprovação",
    };
  }

  if (RX_PEDIDO_CREDENCIAL_PROIBIDO.test(s)) {
    return {
      ok: false,
      codigo: "solicitacao_credencial_proibida",
      motivo: "solicitou senha, token, código de autenticação, CVV ou acesso bancário ao cliente",
    };
  }

  const mGrat = s.match(RX_GRATUIDADE_NAO_HOMOLOGADA);
  if (mGrat) {
    return {
      ok: false,
      codigo: "gratuidade_nao_homologada",
      motivo: `afirmou gratuidade total não homologada omitindo eventual PS ("${mGrat[0]}")`,
    };
  }

  const mProm = s.match(RX_PROMESSA_SEM_BASE);
  if (mProm) {
    return {
      ok: false,
      codigo: "promessa_sem_base",
      motivo: `promessa de aprovação/economia sem base verificável ("${mProm[0]}")`,
    };
  }

  const mPrazo = s.match(RX_PRAZO_NAO_CONFIRMADO);
  if (mPrazo) {
    return {
      ok: false,
      codigo: "prazo_nao_confirmado",
      motivo: `prazo de liberação não confirmado ("${mPrazo[0]}")`,
    };
  }

  const fontes = (Array.isArray(fontesPermitidas) ? fontesPermitidas : [])
    .filter(Boolean)
    .map((f) => String(f).toLowerCase())
    .join(" ");
  for (const m of s.matchAll(RX_CNPJ)) {
    const cnpj = m[0];
    const validoHomologado = Boolean(cnpjHomologado && cnpj === cnpjHomologado);
    if (!validoHomologado && !fontes.includes(cnpj.toLowerCase())) {
      return {
        ok: false,
        codigo: "cnpj_nao_homologado",
        motivo: `CNPJ ${cnpj} não homologado documentalmente nem nas fontes autorizadas`,
      };
    }
  }

  return { ok: true };
}
