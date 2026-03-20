import json

with open(r'c:\Users\User\Documents\CRM_FVC\Workflow_Json\Pagamento_Asaas_v2.json', 'r', encoding='utf-8') as f:
    wf = json.load(f)

for node in wf['nodes']:
    if node['name'] == 'Gera Resumo IA':
        node['parameters']['options']['systemMessage'] = "Você é um supervisor de vendas. Analise o histórico do chatbot com o cliente e crie um Resumo de Perfil do lead para a equipe humana. IMPORTANTE: Escreva em TERCEIRA PESSOA falando SOBRE o lead (Ex: O cliente tem dívida de X e combinou o pagamento Y). Máximo 35 palavras, foque na dor resolvida e acordo fechado. Não responda ao cliente, apenas resuma."
    elif node['name'] == 'OpenAI Chat Model':
        node['parameters']['options']['maxTokens'] = 150

with open(r'c:\Users\User\Documents\CRM_FVC\Workflow_Json\Pagamento_Asaas_v2.json', 'w', encoding='utf-8') as f:
    json.dump(wf, f, indent=4)

print("Prompt updated.")
