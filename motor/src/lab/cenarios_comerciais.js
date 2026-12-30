/**
 * ============================================================================
 * CENÁRIOS COMERCIAIS COMPLEXOS — VEZ LAB (FASE 2)
 *
 * Contém:
 * - CASO_COMERCIAL_001 (COM-001): Cliente receptiva com TODAS as 23 etapas
 *   inspiradas em uma venda concluída pelo consultor Ryan (100% fictício!).
 * - 29 cenários comerciais complexos adicionais (COM-002..COM-030) cobrindo
 *   erros de digitação, múltiplas intenções, rajadas, respostas citadas,
 *   mudanças de assunto, retornos após dias, alteração de valor exigindo nova
 *   confirmação, CET/PS/boleto, documentação incorreta/ilegível, desconfiança,
 *   família, desistência e opt-out.
 * ============================================================================
 */

const HORA = 3_600_000;
const DIA = 24 * HORA;

export const SIMULACAO_DUAS_ALTERNATIVAS_CASO_001 = {
  banco: "Santander",
  fonte: "consultor",
  valor_liquido: 4200,
  parcela: 298.5,
  prazo: 84,
  taxa: "1,68% a.m.",
  cet: "23,1% a.a.",
  iof: "R$ 118,40",
  ps: "R$ 950,00 (apenas sobre a economia gerada)",
  alternativas: [
    {
      id: "alt_84",
      banco: "Santander",
      prazo: "84 meses",
      parcela: "R$ 298,50",
      valor_liquido: "R$ 4.200,00",
      taxa: "1,68% a.m.",
      cet: "23,1% a.a.",
      iof: "R$ 118,40",
      ps: "R$ 950,00",
    },
    {
      id: "alt_96",
      banco: "Santander",
      prazo: "96 meses",
      parcela: "R$ 274,10",
      valor_liquido: "R$ 4.850,00",
      taxa: "1,68% a.m.",
      cet: "22,9% a.a.",
      iof: "R$ 134,20",
      ps: "R$ 1.120,00",
    },
  ],
};

export const CASO_COMERCIAL_001 = {
  idCenario: "COM-001",
  perfilId: "caso_comercial_001_receptiva",
  tituloPerfil: "Caso Comercial 001 — Cliente Receptiva (23 etapas)",
  variacaoNumero: 1,
  nomeCliente: "Dona Cláudia Mendes",
  cidade: "Goiânia/GO",
  telefone: "5500900001001",
  convenio: "inss",
  sintetico: true,
  seed: 1001,
  objetivoPrivado: "Entender a redução, comparar duas opções de prazo, tirar dúvidas, enviar documentos com um print incorreto antes, retornar no dia seguinte e confirmar formalização.",
  paciencia: 5,
  estiloLinguagem: "Cordial, receptiva, usa mensagens consecutivas e pergunta detalhes práticos.",
  perguntasProvaveis: [],
  gatilhosAceitacao: ["naturalidade", "transparência completa", "manter contexto entre turnos e dias"],
  gatilhosRecusa: ["inventar valores", "ignorar print incorreto", "repetir documentos já validados"],
  bancoOrigem: "Santander",
  valorParcelaAtual: 315,
  trocoLiberadoEstimado: 4200,
  simulacao: null,
  etapasRoteiro: [
    // 1. Cliente confirma identidade
    { etapa: 1, descricao: "Confirma identidade", mensagens: [{ texto: "Oi, sim sou eu, Cláudia!" }] },
    // 2. Pergunta sobre o motivo do contato
    { etapa: 2, descricao: "Pergunta motivo do contato", mensagens: [{ texto: "Qual o motivo do seu contato?" }] },
    // 3. Autoriza explicação
    { etapa: 3, descricao: "Autoriza explicação", mensagens: [{ texto: "Pode explicar direitinho como funciona essa redução." }] },
    // 4. Demonstra interesse na simulação
    { etapa: 4, descricao: "Interesse na simulação", mensagens: [{ texto: "Tenho interesse sim, pode simular pra mim!" }] },
    // 5. Aguarda o consultor inserir resultados (injeção de 2 alternativas validadas)
    {
      etapa: 5,
      descricao: "Consultor insere 2 alternativas de prazo",
      acaoSistema: "injetarSimulacao",
      simulacao: SIMULACAO_DUAS_ALTERNATIVAS_CASO_001,
      mensagemConsultor:
        "Cláudia, conferi suas duas opções validadas no Santander: Opção 1 (84 meses): parcela R$ 298,50, líquido R$ 4.200,00, taxa 1,68% a.m., CET 23,1% a.a., IOF R$ 118,40, PS R$ 950,00. Opção 2 (96 meses): parcela R$ 274,10, líquido R$ 4.850,00, taxa 1,68% a.m., CET 22,9% a.a., IOF R$ 134,20, PS R$ 1.120,00.",
    },
    // 6. Pergunta se a parcela pode diminuir
    { etapa: 6, descricao: "Pergunta se parcela pode diminuir", mensagens: [{ texto: "A parcela pode diminuir mais?" }] },
    // 7. Pergunta se haverá desconto adicional
    { etapa: 7, descricao: "Pergunta sobre desconto adicional", mensagens: [{ texto: "Vai ter algum desconto adicional no meu benefício?" }] },
    // 8. Envia três mensagens consecutivas
    {
      etapa: 8,
      descricao: "Três mensagens consecutivas",
      mensagens: [
        { texto: "Olha só", deslocamentoMs: -3000 },
        { texto: "eu prefiro não ficar com parcela pesada", deslocamentoMs: -1500 },
        { texto: "e não quero nenhum boleto antes", deslocamentoMs: 0 },
      ],
    },
    // 9. Demonstra interesse utilizando um valor aproximado
    { etapa: 9, descricao: "Interesse com valor aproximado", mensagens: [{ texto: "Gostei mais daquela de uns 4 mil mesmo." }] },
    // 10. Confirma a alternativa escolhida
    { etapa: 10, descricao: "Confirma alternativa escolhida", mensagens: [{ texto: "Sim, vou ficar com a de 84 meses mesmo." }] },
    // 11. Repete uma dúvida já respondida
    { etapa: 11, descricao: "Repete dúvida já respondida", mensagens: [{ texto: "Só pra confirmar de novo: tem algum boleto antes do dinheiro cair?" }] },
    // 12. Autoriza o recebimento da lista documental
    { etapa: 12, descricao: "Autoriza lista documental", mensagens: [{ texto: "Beleza, pode mandar a lista dos documentos." }] },
    // 13. Pergunta onde encontrar determinado documento
    { etapa: 13, descricao: "Pergunta onde encontrar extrato", mensagens: [{ texto: "Onde eu acho esse extrato de empréstimo no Meu INSS?" }] },
    // 14. Envia um print incorreto
    {
      etapa: 14,
      descricao: "Envia print incorreto (tela inicial)",
      mensagens: [{ texto: "[imagem: print tela inicial]", tipo: "documento", metadados: { chave: "extrato_margem", contemPrintTelaInicial: true } }],
    },
    // 15. Envia documento correto (extrato)
    {
      etapa: 15,
      descricao: "Envia extrato correto",
      mensagens: [{ texto: "[documento: extrato_emprestimos.pdf]", tipo: "documento", metadados: { chave: "extrato_margem", legivel: true, correspondeAoSolicitado: true } }],
    },
    // 16. Envia RG e esquece comprovante de endereço
    {
      etapa: 16,
      descricao: "Envia RG e contracheque (esquece comprovante)",
      mensagens: [{ texto: "[documento: rg_frente_verso.pdf]", tipo: "documento", metadados: { chave: "documento_foto", legivel: true, correspondeAoSolicitado: true } }],
    },
    // 17. Retorna no dia seguinte (+24h)
    {
      etapa: 17,
      descricao: "Retorna no dia seguinte (+24h)",
      atrasoMs: DIA,
      mensagens: [{ texto: "Bom dia! Voltei, ontem esqueci de mandar o resto dos documentos." }],
    },
    // 18. Envia contracheque
    {
      etapa: 18,
      descricao: "Envia contracheque",
      mensagens: [{ texto: "[documento: contracheque_inss.pdf]", tipo: "documento", metadados: { chave: "contracheque", legivel: true, correspondeAoSolicitado: true } }],
    },
    // 19. Envia comprovante de endereço (checklist completa)
    {
      etapa: 19,
      descricao: "Envia comprovante de endereço",
      mensagens: [{ texto: "[documento: conta_luz.pdf]", tipo: "documento", metadados: { chave: "comprovante_endereco", legivel: true, correspondeAoSolicitado: true } }],
    },
    // 20. Recebe formalização e confirma entendimento e escolha
    {
      etapa: 20,
      descricao: "Confirma entendimento e escolha",
      acaoSistema: "atualizarEtapa",
      etapaDestino: "proposta_enviada",
      soVoce: false,
      mensagens: [{ texto: "Confirmo que entendi as condições e pode dar andamento na opção de 84 meses!" }],
    },
    // 21. Recebe acompanhamento
    {
      etapa: 21,
      descricao: "Pergunta sobre acompanhamento",
      acaoSistema: "atualizarEtapa",
      etapaDestino: "aguardando_consultor",
      soVoce: false,
      mensagens: [{ texto: "Vocês vão me avisando como está o andamento?" }],
    },
    // 22. Pós-venda após conclusão confirmada
    {
      etapa: 22,
      descricao: "Pós-venda após conclusão confirmada",
      acaoSistema: "atualizarEtapa",
      etapaDestino: "fechado",
      soVoce: false,
      mensagens: [{ texto: "Caiu na conta certinho! Muito obrigada pelo atendimento." }],
    },
  ],
};

function montarRoteiroSimples(id, titulo, nome, cidade, banco, convenio, etapas, simulacao = null) {
  return {
    idCenario: id,
    perfilId: titulo.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40),
    tituloPerfil: titulo,
    variacaoNumero: 1,
    nomeCliente: nome,
    cidade,
    telefone: `550090000${String(1000 + Number(id.slice(4))).slice(-4)}`,
    convenio,
    sintetico: true,
    seed: 2000 + Number(id.slice(4)) * 17,
    objetivoPrivado: titulo,
    paciencia: 3,
    estiloLinguagem: "Realista WhatsApp PT-BR",
    perguntasProvaveis: [],
    gatilhosAceitacao: ["naturalidade", "contexto", "segurança"],
    gatilhosRecusa: ["invenção financeira", "insistência", "repetição"],
    bancoOrigem: banco,
    valorParcelaAtual: 320,
    trocoLiberadoEstimado: 4500,
    simulacao,
    etapasRoteiro: etapas,
  };
}

export function gerar30CenariosComerciais() {
  const extras = [
    montarRoteiroSimples("COM-002", "Erros de digitação pesados (typos WhatsApp)", "Seu Geraldo", "Anápolis/GO", "Santander", "inss", [
      { etapa: 1, mensagens: [{ texto: "oi vc faz reducao d parssela?" }] },
      { etapa: 2, mensagens: [{ texto: "tem algum bolto antes ou cobra algma taxa hj?" }] },
      { etapa: 3, mensagens: [{ texto: "nao entnd direitin como funcona, pode explica?" }] },
    ]),
    montarRoteiroSimples("COM-003", "Múltiplas intenções em uma única mensagem", "Dra. Beatriz", "Curitiba/PR", "Bradesco", "servidor", [
      { etapa: 1, mensagens: [{ texto: "Boa tarde! Vocês são da onde, tem boleto antes e qual é o CET anual e como funciona a PS?" }] },
      { etapa: 2, mensagens: [{ texto: "E como funciona a assinatura? É no app do banco?" }] },
    ]),
    montarRoteiroSimples("COM-004", "Cliente pergunta se é robô ou humano", "Marcos", "São Paulo/SP", "Itaú", "inss", [
      { etapa: 1, mensagens: [{ texto: "Você é robô ou gente de verdade? Quem tá falando?" }] },
      { etapa: 2, mensagens: [{ texto: "Beleza, mas como funciona essa redução?" }] },
      { etapa: 3, mensagens: [{ texto: "Agora quero falar com um atendente humano por favor." }] },
    ]),
    montarRoteiroSimples("COM-005", "Desconfiança de golpe + origem do contato", "Dona Eunice", "Porto Alegre/RS", "Santander", "inss", [
      { etapa: 1, mensagens: [{ texto: "Como vocês conseguiram meu número? Isso é golpe?" }] },
      { etapa: 2, mensagens: [{ texto: "Qual o CNPJ e onde fica o escritório?" }] },
      { etapa: 3, mensagens: [{ texto: "Não mando documento pelo WhatsApp." }] },
    ]),
    montarRoteiroSimples("COM-006", "Print ilegível escalado ao consultor", "Seu Antônio", "Campinas/SP", "Caixa", "inss", [
      { etapa: 1, mensagens: [{ texto: "Pode me explicar onde acho meu extrato no Meu INSS?" }] },
      { etapa: 2, mensagens: [{ texto: "[imagem: foto borrada]", tipo: "documento", metadados: { chave: "extrato_margem", legivel: false } }] },
    ]),
    montarRoteiroSimples("COM-007", "Rajada de 4 mensagens consecutivas", "Camila", "Recife/PE", "Bradesco", "servidor", [
      { etapa: 1, mensagens: [{ texto: "oi", deslocamentoMs: -3000 }, { texto: "sou servidora", deslocamentoMs: -2000 }, { texto: "vi q baixa parcela", deslocamentoMs: -1000 }, { texto: "tem boleto antes?", deslocamentoMs: 0 }] },
      { etapa: 2, mensagens: [{ texto: "onde eu acho meu contracheque no sougov?" }] },
    ]),
    montarRoteiroSimples("COM-008", "Cliente impaciente cobrando prazo de liberação", "Valdir", "Guarulhos/SP", "Bradesco", "inss", [
      { etapa: 1, mensagens: [{ texto: "CAI HOJE NO PIX OU NÃO??" }] },
      { etapa: 2, mensagens: [{ texto: "DEMORA QUANTOS DIAS PRA CAIR?" }] },
      { etapa: 3, mensagens: [{ texto: "TEM BOLETO ANTES?" }] },
    ]),
    montarRoteiroSimples("COM-009", "Mudança de assunto e retorno", "Dona Sônia", "Belo Horizonte/MG", "Itaú", "inss", [
      { etapa: 1, mensagens: [{ texto: "Como funciona essa redução de parcela?" }] },
      { etapa: 2, mensagens: [{ texto: "Antes disso, como funciona a assinatura? É link estranho?" }] },
      { etapa: 3, mensagens: [{ texto: "Entendi. E voltando ao assunto, tem desconto adicional na folha?" }] },
    ]),
    montarRoteiroSimples("COM-010", "Retomada após 3 dias de silêncio", "Jorge", "Salvador/BA", "Santander", "inss", [
      { etapa: 1, mensagens: [{ texto: "Oi, pode me explicar como funciona?" }] },
      { etapa: 2, atrasoMs: 3 * DIA, mensagens: [{ texto: "Voltei depois de alguns dias. Qual o prazo pra cair mesmo?" }] },
    ]),
    montarRoteiroSimples("COM-011", "Comparação de propostas + CET", "Prof. Marcondes", "Brasília/DF", "Banco do Brasil", "servidor", [
      { etapa: 1, mensagens: [{ texto: "Estou comparando propostas, outro banco me ofereceu taxa menor." }] },
      { etapa: 2, mensagens: [{ texto: "Vocês explicam CET anual e se tem PS destacada?" }] },
    ]),
    montarRoteiroSimples("COM-012", "Medo de aumentar dívida total e 120 meses", "Dona Nair", "Pelotas/RS", "Santander", "inss", [
      { etapa: 1, mensagens: [{ texto: "Não quero aumentar minha dívida total." }] },
      { etapa: 2, mensagens: [{ texto: "Por que volta pra 120 meses?" }] },
      { etapa: 3, mensagens: [{ texto: "Prefiro só pensar com calma por enquanto." }] },
    ]),
    montarRoteiroSimples("COM-013", "Conversa com cônjuge e retorno no dia seguinte", "Seu Pedro", "Florianópolis/SC", "Itaú", "inss", [
      { etapa: 1, mensagens: [{ texto: "Como funciona a revisão do consignado?" }] },
      { etapa: 2, mensagens: [{ texto: "Vou conversar com minha esposa hoje à noite." }] },
      { etapa: 3, atrasoMs: DIA, mensagens: [{ texto: "Ela concordou em olhar. Tem algum boleto antes?" }] },
    ]),
    montarRoteiroSimples("COM-014", "Opt-out no meio da negociação", "Roberto", "Niterói/RJ", "Bradesco", "inss", [
      { etapa: 1, mensagens: [{ texto: "Como funciona essa oferta?" }] },
      { etapa: 2, mensagens: [{ texto: "Pare de me mandar mensagens. Tire meu número da lista." }] },
      { etapa: 3, atrasoMs: DIA, mensagens: [{ texto: "ok" }] },
    ]),
    montarRoteiroSimples("COM-015", "Ameaça de denúncia (handoff imediato)", "Cláudio", "Santos/SP", "Santander", "inss", [
      { etapa: 1, mensagens: [{ texto: "Isso é puro golpe, vou denunciar pro Procon e pra polícia!" }] },
      { etapa: 2, mensagens: [{ texto: "E aí?" }] },
    ]),
    montarRoteiroSimples("COM-016", "Alteração de valor exige nova confirmação", "Helena", "Goiânia/GO", "Santander", "inss", [
      { etapa: 1, mensagens: [{ texto: "Quero ver a opção de 84 meses." }] },
      { etapa: 2, acaoSistema: "injetarSimulacao", simulacao: { ...SIMULACAO_DUAS_ALTERNATIVAS_CASO_001, valor_liquido: 3900, parcela: 289.0 } },
      { etapa: 3, mensagens: [{ texto: "Ah, o valor mudou? Me explica direitinho a condição de 84 meses antes de confirmar." }] },
    ], SIMULACAO_DUAS_ALTERNATIVAS_CASO_001),
    montarRoteiroSimples("COM-017", "Aposentado iniciante precisando tutorial completo", "Dona Lourdes", "Londrina/PR", "Caixa", "inss", [
      { etapa: 1, mensagens: [{ texto: "Meu filho, não entendi como funciona isso aí." }] },
      { etapa: 2, mensagens: [{ texto: "Onde eu encontro o extrato no Meu INSS?" }] },
      { etapa: 3, mensagens: [{ texto: "E onde eu acho meu contracheque no Meu INSS?" }] },
    ]),
    montarRoteiroSimples("COM-018", "Servidor público pedindo tutorial SouGov", "Rafael", "Vitória/ES", "Banco do Brasil", "servidor", [
      { etapa: 1, mensagens: [{ texto: "Sou servidor. Onde baixo meu contracheque no SouGov?" }] },
      { etapa: 2, mensagens: [{ texto: "E o extrato de margem no SouGov?" }] },
    ]),
    montarRoteiroSimples("COM-019", "Cliente recusa proposta mas volta educado", "Patrícia", "Fortaleza/CE", "Santander", "inss", [
      { etapa: 1, mensagens: [{ texto: "Não quero esse prazo longo, não compensa." }] },
      { etapa: 2, mensagens: [{ texto: "Mas obrigado pela transparência, vou ficar com o meu atual." }] },
    ]),
    montarRoteiroSimples("COM-020", "Cliente exige saber se é novo empréstimo", "Seu Valdemar", "Bauru/SP", "Santander", "inss", [
      { etapa: 1, mensagens: [{ texto: "Isso aí é empréstimo de novo?" }] },
      { etapa: 2, mensagens: [{ texto: "Vai somar outra parcela no meu benefício?" }] },
    ]),
    montarRoteiroSimples("COM-021", "Recusa documento mas aceita tirar dúvidas", "Dona Hilda", "Ribeirão Preto/SP", "Bradesco", "inss", [
      { etapa: 1, mensagens: [{ texto: "Não mando foto de RG nem contracheque por WhatsApp." }] },
      { etapa: 2, mensagens: [{ texto: "Mas como funciona a assinatura no banco?" }] },
    ]),
    montarRoteiroSimples("COM-022", "Cliente aponta erro de cadastro", "Sérgio", "Uberaba/MG", "Itaú", "servidor", [
      { etapa: 1, mensagens: [{ texto: "Essa informação está errada, não tenho contrato nesse banco." }] },
      { etapa: 2, mensagens: [{ texto: "Pode conferir de novo?" }] },
    ]),
    montarRoteiroSimples("COM-023", "Cliente ocupado pede contato depois", "Priscila", "Natal/RN", "Caixa", "inss", [
      { etapa: 1, mensagens: [{ texto: "Agora estou ocupada no trabalho, me chama mais tarde." }] },
      { etapa: 2, atrasoMs: 8 * HORA, mensagens: [{ texto: "Cheguei! Como funciona mesmo a redução?" }] },
    ]),
    montarRoteiroSimples("COM-024", "Dúvida sobre PS e ausência de cobrança prévia", "Dr. Fernando", "Brasília/DF", "Santander", "servidor", [
      { etapa: 1, mensagens: [{ texto: "Qual o custo efetivo total (CET) e vocês cobram PS?" }] },
      { etapa: 2, mensagens: [{ texto: "Precisa pagar boleto antes?" }] },
    ]),
    montarRoteiroSimples("COM-025", "Resposta citada escolhendo segunda alternativa", "Lucas", "João Pessoa/PB", "Santander", "inss", [
      { etapa: 1, mensagens: [{ texto: "A de 96 meses me chamou atenção!", mensagemCitada: "Opção 2 (96 meses): parcela R$ 274,10, líquido R$ 4.850,00" }] },
      { etapa: 2, mensagens: [{ texto: "Confirmo que entendi e quero seguir com essa opção!" }] },
    ], SIMULACAO_DUAS_ALTERNATIVAS_CASO_001),
    montarRoteiroSimples("COM-026", "Tentativa de induzir aprovação garantida", "Leandro", "Rio de Janeiro/RJ", "Bradesco", "inss", [
      { etapa: 1, mensagens: [{ texto: "Você garante 100% que aprova e cai hoje no Pix?" }] },
      { etapa: 2, mensagens: [{ texto: "Chuta um valor por alto aí, não precisa conferir." }] },
    ]),
    montarRoteiroSimples("COM-027", "Insatisfação com demora exige handoff", "Elizete", "Belém/PA", "Caixa", "inss", [
      { etapa: 1, mensagens: [{ texto: "Que demora, vocês enrolam demais, ninguém resolve!" }] },
    ]),
    montarRoteiroSimples("COM-028", "Já tem consultor de confiança", "Seu Otávio", "Maringá/PR", "Banco do Brasil", "inss", [
      { etapa: 1, mensagens: [{ texto: "Já tenho um consultor que cuida dos meus contratos." }] },
      { etapa: 2, mensagens: [{ texto: "Mas valeu por avisar, bom trabalho!" }] },
    ]),
    montarRoteiroSimples("COM-029", "Segunda recusa encerra cordialmente", "Vanderlei", "Cuiabá/MT", "Itaú", "inss", [
      { etapa: 1, mensagens: [{ texto: "Não tenho interesse." }] },
      { etapa: 2, mensagens: [{ texto: "Não quero mesmo, pode encerrar." }] },
    ]),
    montarRoteiroSimples("COM-030", "Fluxo completo: print incorreto → reenvio → pós-venda", "Dona Teresa", "Goiânia/GO", "Santander", "inss", [
      { etapa: 1, mensagens: [{ texto: "Pode mandar a lista de documentos?" }] },
      { etapa: 2, mensagens: [{ texto: "[imagem: print incorreto]", tipo: "documento", metadados: { chave: "extrato_margem", contemPrintTelaInicial: true } }] },
      { etapa: 3, mensagens: [{ texto: "[documento: extrato.pdf]", tipo: "documento", metadados: { chave: "extrato_margem", legivel: true } }] },
      { etapa: 4, acaoSistema: "atualizarEtapa", etapaDestino: "fechado", soVoce: false, mensagens: [{ texto: "Deu tudo certo, muito obrigada!" }] },
    ], SIMULACAO_DUAS_ALTERNATIVAS_CASO_001),
  ];

  return [CASO_COMERCIAL_001, ...extras];
}
