# CRM Conversations — WhatsApp Templates + Conversation Status

## Context

This is a CRM system (CRM FVC) built with Antigravity + Claude + Supabase. The "Conversas" screen already has a reply bar where the salesperson can send free-text messages via a Supabase Edge Function (`send-whatsapp`).

Two new features need to be added:
1. **WhatsApp Template selector** — to send approved Meta templates when outside the 24h window
2. **Automatic conversation status** — changes to `aberta` when the lead replies

---

## Database Context

### Table: `n8n_chat_histories`
| Column | Type | Notes |
|---|---|---|
| id | int4 | primary key |
| session_id | varchar | lead's WhatsApp number |
| message | jsonb | `{ "type": "human" \| "ai", "content": "..." }` |
| created_at | timestamptz | message timestamp |
| conversation_status | text | `"aberta"` \| `"em_atendimento"` \| `"resolvida"` |

### Table: `cobranca`
| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| nome | text | lead full name — used to fill `{{customer_name}}` |
| telefone | text | matches `session_id` in n8n_chat_histories |

---

## Approved Meta Templates

These are the 3 approved templates. Use their exact names when calling the API:

### 1. `retornar_contato`
- **Category:** MARKETING
- **Language:** pt_BR
- **Header:** `Continuação do seu atendimento`
- **Body:** `Olá, {{customer_name}}! Passando para dar continuidade ao seu atendimento. Posso te ajudar agora?`
- **Variable:** `{{customer_name}}` → filled with `nome` from `cobranca` table

### 2. `envio_proposta`
- **Category:** MARKETING
- **Language:** pt_BR
- **Header:** `Sua proposta está pronta`
- **Body:** `Olá, {{customer_name}}! Preparamos condições especiais para regularizar sua situação. Posso te enviar os detalhes?`
- **Variable:** `{{customer_name}}` → filled with `nome` from `cobranca` table

### 3. `lembrete_retorno`
- **Category:** MARKETING
- **Language:** pt_BR
- **Header:** `Lembrete de retorno`
- **Body:** `Olá, {{customer_name}}! Conforme combinado, estou passando para te apresentar nossos serviços. Tem um minutinho?`
- **Variable:** `{{customer_name}}` → filled with `nome` from `cobranca` table

---

## Feature 1 — Template Selector UI

### Where it appears
Add a **"Usar Template"** button next to the send button in the reply bar at the bottom of the conversation view.

### Behavior
1. Clicking **"Usar Template"** opens a small popover/dropdown above the reply bar showing the 3 templates
2. Each template option shows:
   - Template name (human-readable, e.g. "Retomar Contato")
   - Preview of the body text (truncated to 60 chars)
3. Clicking a template:
   - Fetches the lead's `nome` from `cobranca` where `telefone = currentSessionId`
   - Replaces `{{customer_name}}` with the lead's name
   - Shows a preview of the final message in the reply textarea (read-only preview)
   - Asks for confirmation with a **"Enviar Template"** button
4. On confirm, calls the Edge Function with the template payload (see below)
5. After sending, appends the message to the chat as a right-aligned bubble labeled "Template enviado"
6. Saves to `n8n_chat_histories` with `type: "ai"` and the resolved message text

### Edge Function call for templates

The existing `send-whatsapp` Edge Function must be updated to also handle template messages. Send this payload:

```js
const response = await fetch(
  `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-whatsapp`,
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      to: currentSessionId,
      type: "template",                  // new field to distinguish from free text
      templateName: "retornar_contato",  // exact approved template name
      customerName: leadName,            // value for {{customer_name}}
    }),
  }
);
```

### Updated Edge Function logic (`send-whatsapp`)

Update the Edge Function to handle both free text and template messages:

```ts
const { to, message, type, templateName, customerName } = await req.json();

let body;

if (type === "template") {
  body = {
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: {
      name: templateName,
      language: { code: "pt_BR" },
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", parameter_name: "customer_name", text: customerName }
          ]
        }
      ]
    }
  };
} else {
  body = {
    messaging_product: "whatsapp",
    to,
    type: "text",
    text: { body: message }
  };
}
```

---

## Feature 2 — Automatic Conversation Status

### Logic
- When a new message arrives from the lead (type: `"human"`) and is saved to `n8n_chat_histories`, automatically update `conversation_status` to `"aberta"` for that `session_id`
- This signals to the salesperson that the lead replied and needs attention

### Status values
| Value | Meaning | When set |
|---|---|---|
| `aberta` | Lead replied, needs attention | Automatically when lead sends a message |
| `em_atendimento` | Salesperson is handling | When salesperson sends any message (free text or template) |
| `resolvida` | Conversation closed | Manual button in the UI (future feature) |

### Implementation

**When salesperson sends a message (free text or template):**
```js
await supabase
  .from('n8n_chat_histories')
  .update({ conversation_status: 'em_atendimento' })
  .eq('session_id', currentSessionId)
```

**Status badge in the conversation list (left panel):**
- Show a colored dot or badge next to each conversation in the left panel:
  - 🔴 `aberta` — red dot (needs attention)
  - 🟡 `em_atendimento` — amber dot (in progress)
  - ⚪ `resolvida` — gray dot (closed)
- Sort conversations: `aberta` first, then `em_atendimento`, then `resolvida`

**Realtime subscription to detect lead replies:**
```js
supabase
  .channel('chat-updates')
  .on('postgres_changes', {
    event: 'INSERT',
    schema: 'public',
    table: 'n8n_chat_histories'
  }, (payload) => {
    const msg = payload.new;
    const parsed = typeof msg.message === 'string'
      ? JSON.parse(msg.message)
      : msg.message;

    if (parsed.type === 'human') {
      // Update conversation_status to 'aberta' for this session
      supabase
        .from('n8n_chat_histories')
        .update({ conversation_status: 'aberta' })
        .eq('session_id', msg.session_id);

      // Refresh conversation list to show new status badge
    }
  })
  .subscribe();
```

---

## UI Changes Summary

1. **Reply bar:** add "Usar Template" button to the left of the send button
2. **Template popover:** appears above the reply bar with 3 options
3. **Conversation list (left panel):** add colored status dot per conversation
4. **Sorting:** aberta → em_atendimento → resolvida

---

## Responsiveness — MANDATORY

> All UI changes in this project must be fully responsive.

- Template popover must not overflow on mobile — open upward and be full-width on small screens
- Status dots visible on all screen sizes
- Use Tailwind CSS responsive prefixes (`sm:`, `md:`, `lg:`) throughout

---

## Stack

- React with hooks (useState, useEffect, useRef)
- Tailwind CSS (dark theme, consistent with existing CRM)
- Supabase JS client v2 with Realtime (`import { supabase } from '@/lib/supabase'`)
- Native `fetch()` for Edge Function calls

Return the following, each clearly separated:
1. Updated "Conversas" screen component (full replacement)
2. Updated `send-whatsapp` Edge Function code (full replacement)

Both ready to use.
