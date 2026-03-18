import json
import uuid

with open(r'c:\Users\User\Documents\CRM_FVC\Workflow_Json\Pagamento_Asaas_v2.json', 'r', encoding='utf-8') as f:
    wf = json.load(f)

# Nodes creation
# 1. Postgres query
node_postgres_id = str(uuid.uuid4())
node_postgres = {
    "parameters": {
        "operation": "executeQuery",
        "query": "SELECT string_agg(message->>'content', '\\n' ORDER BY created_at) as historico FROM n8n_chat_histories WHERE session_id = '{{ $json.telefone }}';",
        "options": {}
    },
    "id": node_postgres_id,
    "name": "Busca Historico Completo",
    "type": "n8n-nodes-base.postgres",
    "typeVersion": 2.2,
    "position": [ 1120, 480 ],
    "credentials": { "postgres": { "id": "Nzr3pm3IKhz9LpHf", "name": "Postgres account" } }
}

# 2. LLM Chain
node_llm_chain_id = str(uuid.uuid4())
node_llm_chain = {
    "parameters": {
        "promptType": "define",
        "text": "={{ $json.historico }}",
        "options": {
            "systemMessage": "Você é um assistente do CRM FVC. Sua tarefa única é: Ler o histórico completo da negociação com o cliente e gerar um \"Resumo do Perfil\" em até 35 palavras. Mencione qual foi a dor principal dele e os pontos-chave da venda. Seja direto, conciso e objetivo. Não use aspas."
        }
    },
    "id": node_llm_chain_id,
    "name": "Gera Resumo IA",
    "type": "@n8n/n8n-nodes-langchain.chainLlm",
    "typeVersion": 1.4,
    "position": [ 1360, 480 ]
}

# 3. LLM Model
node_llm_model_id = str(uuid.uuid4())
node_llm_model = {
    "parameters": {
        "model": {
            "__rl": True,
            "value": "gpt-4o-mini",
            "mode": "list",
            "cachedResultName": "gpt-4o-mini"
        },
        "options": {
            "temperature": 0.2,
            "maxTokens": 100
        }
    },
    "id": node_llm_model_id,
    "name": "OpenAI Chat Model",
    "type": "@n8n/n8n-nodes-langchain.lmChatOpenAi",
    "typeVersion": 1,
    "position": [ 1360, 680 ],
    "credentials": { "openAiApi": { "id": "5TsOdsxrfvmTJLwT", "name": "OpenAi account" } }
}

# 4. Supabase Update
node_supabase_update_id = str(uuid.uuid4())
node_supabase_update = {
    "parameters": {
        "operation": "update",
        "tableId": "cobranca",
        "filters": {
            "conditions": [
                {
                    "keyName": "id",
                    "condition": "eq",
                    "keyValue": "={{ $('Get a row').item.json.id }}"
                }
            ]
        },
        "fieldsUi": {
            "fieldValues": [
                {
                    "fieldId": "resumo_ia",
                    "fieldValue": "={{ $json.text }}"
                }
            ]
        }
    },
    "id": node_supabase_update_id,
    "name": "Atualiza Cobranca Resumo",
    "type": "n8n-nodes-base.supabase",
    "typeVersion": 1,
    "position": [ 1620, 480 ],
    "credentials": { "supabaseApi": { "id": "VbmFBMASzI4At0Fm", "name": "Supabase account" } }
}

# Add nodes
wf['nodes'].extend([node_postgres, node_llm_chain, node_llm_model, node_supabase_update])

# Ensure Connections from "Get a row" include the new path
if "Get a row" in wf["connections"]:
    if "main" in wf["connections"]["Get a row"]:
        # Add parallel connection
        wf["connections"]["Get a row"]["main"][0].append({
            "node": "Busca Historico Completo",
            "type": "main",
            "index": 0
        })

# Add connections for the new branch
wf["connections"]["Busca Historico Completo"] = {
    "main": [ [ { "node": "Gera Resumo IA", "type": "main", "index": 0 } ] ]
}
wf["connections"]["OpenAI Chat Model"] = {
    "ai_languageModel": [ [ { "node": "Gera Resumo IA", "type": "ai_languageModel", "index": 0 } ] ]
}
wf["connections"]["Gera Resumo IA"] = {
    "main": [ [ { "node": "Atualiza Cobranca Resumo", "type": "main", "index": 0 } ] ]
}

with open(r'c:\Users\User\Documents\CRM_FVC\Workflow_Json\Pagamento_Asaas_v2.json', 'w', encoding='utf-8') as f:
    json.dump(wf, f, indent=4)

print("Workflow updated successfully")
