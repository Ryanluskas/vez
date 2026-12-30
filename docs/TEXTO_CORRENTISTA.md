# Texto correntista

O modelo oficial é renderizado por `painel/lib/operacao/dossie.mjs`. Ele preserva os títulos, a ordem e os asteriscos do modelo entregue. CPF, matrícula, RG, agência, conta e número de contrato são strings. Cada linha de contrato usa o número completo conferido e a sua parcela.

O cadastro confirmado fornece nome, CPF, cidade e telefone de origem. Documentos conferidos fornecem dados pessoais, bancários e contratos. A proposta aprovada fornece PS, bruto, líquido e margem utilizada. Campos pendentes aparecem na prévia. Uma divergência declarada entre fontes, um número de contrato mascarado e uma soma incompatível bloqueiam o texto final.

O texto final e os documentos validados podem ser baixados em um arquivo `.tar.gz` privado. A operação registra o encaminhamento manual ao CoreSys após conferência humana.
