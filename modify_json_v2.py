import json
import uuid

with open(r'c:\Users\User\Documents\CRM_FVC\Workflow_Json\Pagamento_Asaas_v2.json', 'r', encoding='utf-8') as f:
    wf = json.load(f)

# Remove connection from 'Get a row'
if "Get a row" in wf["connections"]:
    if "main" in wf["connections"]["Get a row"]:
        # filter out 'Busca Historico Completo'
        wf["connections"]["Get a row"]["main"][0] = [
            conn for conn in wf["connections"]["Get a row"]["main"][0]
            if conn["node"] != "Busca Historico Completo"
        ]

# Add connection to 'Create a row'
if "Create a row" in wf["connections"]:
    if "main" in wf["connections"]["Create a row"]:
        # check if it's already there to prevent duplicates
        exists = any(conn["node"] == "Busca Historico Completo" for conn in wf["connections"]["Create a row"]["main"][0])
        if not exists:
            wf["connections"]["Create a row"]["main"][0].append({
                "node": "Busca Historico Completo",
                "type": "main",
                "index": 0
            })

# Update queries to use the correct variable just in case
for node in wf['nodes']:
    if node['name'] == 'Busca Historico Completo':
        node['parameters']['query'] = "SELECT string_agg(message->>'content', '\\n' ORDER BY created_at) as historico FROM n8n_chat_histories WHERE session_id = '{{ $('Pega os Dados do Agendamento').item.json['whatsapp usuario'] }}';"
        node['position'] = [1344, 220]
    elif node['name'] == 'Gera Resumo IA':
        node['position'] = [1568, 220]
    elif node['name'] == 'OpenAI Chat Model':
        node['position'] = [1568, 420]
    elif node['name'] == 'Atualiza Cobranca Resumo':
        # Need to update ID since it's now Create a row
        node['parameters']['filters']['conditions'][0]['keyValue'] = "={{ $('Create a row').item.json.id }}"
        node['position'] = [1800, 220]

with open(r'c:\Users\User\Documents\CRM_FVC\Workflow_Json\Pagamento_Asaas_v2.json', 'w', encoding='utf-8') as f:
    json.dump(wf, f, indent=4)

print("Workflow updated successfully")
