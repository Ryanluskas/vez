const nomes: Record<string, string> = {
  valor: "Simulação de valor",
  prazo: "Prazo e parcelas",
  documentos: "Documentos",
  status: "Andamento",
  saudacao: "Atendimento geral",
  horario: "Horário",
  outro: "Outras dúvidas",
};

export function nomeDaCategoria(categoria: string) {
  return nomes[categoria] ?? categoria;
}
