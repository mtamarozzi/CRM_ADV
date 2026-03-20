import json

with open(r'c:\Users\User\Documents\CRM_FVC\Workflow_Json\Pagamento_Asaas_v2.json', 'r', encoding='utf-8') as f:
    wf = json.load(f)

for node in wf['nodes']:
    if node['name'] == 'Gera Resumo IA':
        node['parameters']['text'] = "=HISTÓRICO BRUTO DO CHAT:\n{{ $json.historico }}\n\n====================\nAGORA CUMPRA SUA TAREFA: O texto acima foi uma conversa entre um robô e o cliente. \nVocê é um ANALISTA SUPERVISOR DE VENDAS. A sua única missão é gerar um Resumo de Perfil deste cliente para os humanos do CRM lerem. \n- Fale em TERCEIRA PESSOA (comece com 'O lead...' ou 'O cliente...').\n- Resuma em no máximo 35 palavras a situação dele (qual a dívida, o que ele comprou).\n- É EXTREMAMENTE PROIBIDO responder ao cliente ou usar primeira pessoa."
        node['parameters']['options']['systemMessage'] = "VOCÊ É UM ANALISTA DE DADOS INTERNO. SUA ÚNICA FUNÇÃO É LER HISTÓRICOS BRUTOS DE ATENDIMENTO E GERAR RESUMOS EM TERCEIRA PESSOA SOBRE OS CLIENTES PARA O CRM DA EMPRESA. NUNCA INTERAJA. APENAS EXTRAIA DADOS."
    elif node['name'] == 'OpenAI Chat Model':
        node['parameters']['options']['temperature'] = 0.1

with open(r'c:\Users\User\Documents\CRM_FVC\Workflow_Json\Pagamento_Asaas_v2.json', 'w', encoding='utf-8') as f:
    json.dump(wf, f, indent=4)

print("Prompt aggressively updated.")
