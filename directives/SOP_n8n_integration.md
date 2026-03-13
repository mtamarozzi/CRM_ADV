# SOP: n8n Workflow Integration

## Objetivo
Definir o processo de criação e manutenção de workflows no n8n seguindo a arquitetura DOE.

## Processo
1. **Descoberta de Templates**: Sempre pesquisar templates existentes antes de criar do zero.
2. **Configuração Explícita**: Nunca confiar em valores padrão. Configurar todos os parâmetros críticos.
3. **Validação Multinível**:
    - Validar nó (minimal/full).
    - Validar conexões do workflow.
    - Validar expressões.
4. **Atribuição**: Se um template for usado, manter a atribuição original.

## Casos de Borda
- **Falha na Autenticação**: Se o MCP retornar erro de auth, instruir o usuário a rodar `notebooklm-mcp-auth`.
- **Nó Não Encontrado**: Se o nó não existir na busca, verificar se o prefixo (`n8n-nodes-base.` ou `@n8n/n8n-nodes-langchain.`) está correto.
