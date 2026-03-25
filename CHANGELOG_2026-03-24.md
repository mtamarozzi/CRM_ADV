# Changelog — 24/03/2026
## CRM FVC — Resumo de todas as alterações realizadas na sessão

---

## 1. Gráfico de Barras — Atividade de Mensagens (Dashboard)

**Problema:** O gráfico mostrava apenas um dia (16/03) e o título ultrapassava a borda do card.

**Causa raiz:** O Supabase tem limite de 1.000 linhas por query. Com 4.014+ mensagens em 9 dias, a query retornava apenas parte dos dados e o agrupamento por dia falhava no client.

**Solução:**
- Criada função RPC no Supabase: `get_messages_per_day(start_date, end_date)`
  - Agrupa mensagens por dia usando `AT TIME ZONE 'America/Sao_Paulo'` (horário de Brasília)
  - Processa o agrupamento no servidor, eliminando o problema do limite de linhas
- `renderDashboardCharts()` atualizado para chamar `supabase.rpc('get_messages_per_day', ...)`
- Período do gráfico: 15/03 até a data atual (dinâmico)
- Corrigido overflow do título com `overflow: hidden` no `.stat-header`

---

## 2. Gráfico de Pizza — Distribuição de Leads

**Problema:** O gráfico mostrava apenas um risco fino para "Em Negociação" (leads do Kanban).

**Causa raiz:** `totalLeads` contava todas as ~4.014 linhas da tabela `n8n_chat_histories` em vez dos leads únicos.

**Solução:**
- Criada função RPC: `get_leads_summary()`
  - Retorna `COUNT(DISTINCT session_id)` da tabela `n8n_chat_histories` = 254 leads únicos
  - Retorna `COUNT(*)` da tabela `cobranca` = leads no pipeline
- Proporção corrigida: 254 leads totais vs 3 em negociação — gráfico agora exibe corretamente

---

## 3. Escala Global do Sistema

**Problema:** O CRM parecia "com zoom", mostrando pouca informação sem rolar a tela.

**Solução (src/style.css):**
- `html { font-size: 13px; }` — reduz toda a escala baseada em `rem`
- `--sidebar-width: 280px → 220px`
- `--radius-lg: 20px → 14px`, `--radius-md: 12px → 8px`
- Padding do sidebar: `32px 24px → 20px 16px`
- Margem do logo: `48px → 24px`
- Padding dos stat-cards: `24px → 16px`
- Colunas do Kanban: `min-width 360px → 240px`, `width 380px → 260px`

---

## 4. Tela Calendário — Nova Funcionalidade

**Arquivo:** `src/main.js` — função `renderCalendario()`

**Funcionalidades implementadas:**
- Calendário mensal navegável (mês anterior / próximo)
- Integração com tabela Supabase `crm_reminders`
- Criação de lembretes clicando em qualquer dia
- Visualização de lembretes como pills coloridos nas células do calendário
- Modal de criação com campos: título, descrição, hora, cor
- Modal de detalhe com opção de excluir o lembrete
- Destaque visual no dia atual
- Estado persistido em `window._calYear` e `window._calMonth`

**CSS adicionado (src/style.css):**
- `.cal-wrapper`, `.cal-nav`, `.cal-grid`, `.cal-cell`, `.cal-pill`
- `.cal-modal`, `.cal-modal-overlay`

**index.html:**
- Adicionado item de navegação "Calendário" no sidebar

---

## 5. Tela Conversão — Kanban Pipeline

**Arquivo:** `src/main.js` — substituição completa de `renderConversao()`

**6 etapas do pipeline:**
| Etapa | Cor |
|---|---|
| Novo Lead | Cinza |
| Em Contato | Azul |
| Proposta Enviada | Âmbar |
| Aguardando Pagamento | Laranja |
| Pagamento Confirmado | Verde |
| Perdido | Vermelho |

**Funcionalidades implementadas:**
- Colunas com contagem de cards por etapa (badge)
- Cards exibem: nome, telefone, CPF, data, plano (badge), valor (BRL), contrato assinado (badge verde), resumo IA (bloco com borda roxa)
- Drag & Drop nativo HTML5 entre colunas (`dragstart`, `dragover`, `drop`)
- Persistência da etapa no Supabase: `cobranca.pipeline_stage`
- Botão "+ NOVO LEAD" por coluna — abre modal de criação
- Clique no card — abre modal de edição completa
- Exclusão de lead com confirmação
- Estado vazio por coluna: "Sem leads nesta etapa"
- Migração Supabase aplicada: `ALTER TABLE cobranca ADD COLUMN pipeline_stage text DEFAULT 'Novo Lead'`

**CSS adicionado (src/style.css):**
- `.kanban-drag-over`, `.kanban-dragging`
- `.btn-danger`

---

## 6. Tela Conversas — Resposta WhatsApp

**Arquivo:** `src/main.js`

**Funcionalidades implementadas:**
- Barra de resposta (reply bar) na parte inferior do painel de chat
  - Textarea com placeholder "Digite sua mensagem... (Ctrl+Enter para enviar)"
  - Botão "Enviar" com ícone
  - Atalho `Ctrl+Enter` / `Cmd+Enter` para enviar
  - Spinner de loading durante o envio
  - Mensagem de erro abaixo do input em caso de falha (textarea preservada)
  - Verde "Enviado" em caso de sucesso + limpeza do textarea
- Bolhas de mensagem corrigidas:
  - `type: "human"` (lead/cliente) → esquerda, fundo escuro, label "Cliente"
  - `type: "ai"` (atendente) → direita, fundo azul, label "Atendente"
- Ao trocar de conversa: reply bar aparece, textarea limpa, erro limpo
- Auto-scroll para o final do histórico ao enviar ou ao abrir chat
- Salva mensagem enviada em `n8n_chat_histories` com `{ type: 'ai', content }` (UI otimista)

**Edge Function Supabase — `send-whatsapp` (v3):**
- Recebe `{ to, message }` via POST
- Injeta `WHATSAPP_TOKEN` e `WHATSAPP_PHONE_NUMBER_ID` do servidor (secrets do Supabase)
- Chama a API da Meta: `POST /v19.0/{PHONE_NUMBER_ID}/messages`
- Retorna `{ success: true }` ou `{ error: "..." }`
- JWT obrigatório (`verify_jwt: true`) — somente usuários autenticados podem enviar
- CORS configurado para o CRM

**CSS adicionado (src/style.css):**
- `.reply-bar` — flex, borda superior, padding com `env(safe-area-inset-bottom)` para iOS
- `.reply-textarea` — resize none, foco com outline azul
- `.reply-send-btn` — min 44px touch target (acessibilidade mobile)
- Tema escuro para `.reply-textarea`

---

## 7. Migrações Supabase Aplicadas

| Migration | Descrição |
|---|---|
| `get_messages_per_day` | RPC que agrupa mensagens por dia (BRT) |
| `get_leads_summary` | RPC que retorna leads únicos e leads no pipeline |
| `add_pipeline_stage_to_cobranca` | Adiciona coluna `pipeline_stage` na tabela `cobranca` |

---

## 8. Commit Gerado

```
commit dac16b0
feat(crm): Calendário, Kanban Pipeline e Resposta WhatsApp via Edge Function

- Tela Calendário: CRUD de lembretes com integração Supabase (crm_reminders)
- Tela Conversão: Kanban com 6 etapas, drag & drop, modais de criação/edição
- Tela Conversas: barra de resposta WhatsApp com Edge Function send-whatsapp
- Correção gráfico de barras via RPC get_messages_per_day (bypassa limite 1000 rows)
- Correção gráfico de pizza via RPC get_leads_summary (leads únicos)
- Redução de escala global (font-size 13px) para exibir mais informação na tela
- CSS: reply-bar, kanban, calendário, escala responsiva
```

**Arquivos modificados:**
- `src/main.js`
- `src/style.css`
- `index.html`
- `crm_calendar_prompt.md` (novo)
- `crm_conversations_reply_prompt_v2.md` (novo)
- `crm_kanban_pipeline_prompt.md` (novo)

---

## Pendente

- **Push para o GitHub:** O repositório `hubfelipeviccariadv/crm_fvc` não foi encontrado no GitHub. O commit está salvo localmente. Para fazer o push, crie o repositório no GitHub e execute:
  ```bash
  git push origin master
  ```
- **Secrets do Supabase:** Configurar `WHATSAPP_TOKEN` e `WHATSAPP_PHONE_NUMBER_ID` nas variáveis de ambiente da Edge Function no painel do Supabase para que o envio de WhatsApp funcione em produção.
