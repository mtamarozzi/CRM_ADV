import json

with open(r'c:\Users\User\Documents\CRM_FVC\Workflow_Json\Pagamento_Asaas_v2.json', 'r', encoding='utf-8') as f:
    wf = json.load(f)

for node in wf['nodes']:
    if node['name'] == 'Atualiza Cobranca Resumo':
        node['parameters']['filters']['conditions'][0]['keyValue'] = "={{ $('Create a row').item.json.id }}"

with open(r'c:\Users\User\Documents\CRM_FVC\Workflow_Json\Pagamento_Asaas_v2.json', 'w', encoding='utf-8') as f:
    json.dump(wf, f, indent=4)

print("Fix applied successfully.")
