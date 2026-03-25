# CRM Conversations — WhatsApp Reply (Secure via Supabase Edge Function)

## Context

This is a CRM system (CRM FVC) built with Antigravity + Claude + Supabase. The "Conversas" screen already displays active conversations loaded from the Supabase table `n8n_chat_histories`.

### Table: `n8n_chat_histories`

| Column | Type | Notes |
|---|---|---|
| id | int4 | primary key |
| session_id | varchar | WhatsApp phone number of the lead (e.g. `5511993485466`) |
| message | jsonb | message content (JSON object) |
| created_at | timestamptz | message timestamp |

The `message` field is a JSONB object. Inspect existing rows to confirm the exact format before inserting — it likely follows the pattern:
```json
{ "type": "human", "content": "message text here" }
```
or for AI messages:
```json
{ "type": "ai", "content": "message text here" }
```

The goal is to add the ability for the salesperson to **reply directly to the lead via WhatsApp** from inside the CRM.

**Security:** The Meta API token is stored as a Supabase Secret. The CRM never calls the Meta API directly — it calls a **Supabase Edge Function** (`send-whatsapp`) that injects the token server-side.

---

## Current Screen Layout

The screen already has:
- Left panel listing active conversations grouped by `session_id`
- Right panel showing the message history of the selected conversation
- Action buttons at the top: "Atendimento", "Lembrar", "Prioridade", "Limpar"
- A settings icon (gear) per conversation

---

## What Needs to Be Added

### 1. Reply input bar (bottom of the right panel)

- **Textarea** for typing the message (placeholder: "Digite sua mensagem...")
- **Send button** ("Enviar") that calls the Edge Function
- `Ctrl+Enter` / `Cmd+Enter` shortcut to send
- Disable button and show loading spinner while sending
- Show green check on success, error message on failure
- Clear textarea only on success — preserve on failure so the user can retry

### 2. Sent messages appear immediately

After a successful send:
- Append the sent message to local state immediately (optimistic UI)
- Save to `n8n_chat_histories`:

```js
await supabase.from('n8n_chat_histories').insert({
  session_id: currentSessionId,
  message: { type: 'ai', content: messageText },
  created_at: new Date().toISOString()
})
```

> Use `type: 'ai'` for salesperson messages to match the existing pattern for assistant messages in the table.

- Auto-scroll the message list to the bottom

### 3. Message bubbles

- **Received (lead / type: "human"):** left-aligned bubble, dark background
- **Sent (salesperson / type: "ai"):** right-aligned bubble, blue/accent background, labeled "Atendente"

---

## Edge Function Call

```js
const { data: { session } } = await supabase.auth.getSession();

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
      message: messageText,
    }),
  }
);

const result = await response.json();

if (!response.ok) {
  // show error: result.error
} else {
  // success: save to Supabase and update UI
}
```

---

## Error Handling

- Show error below the input bar: "Falha ao enviar. Tente novamente."
- Log full error to console
- Do NOT clear message input on failure

---

## Responsiveness — MANDATORY

> All UI changes in this project must be fully responsive.

- **Desktop (≥1024px):** Two-panel layout. Reply bar anchored to the bottom of the right panel.
- **Tablet (768px–1023px):** Same two-panel layout. Reply bar anchored bottom-right.
- **Mobile (<768px):** Single panel. Tapping a conversation opens full-screen chat. Back button returns to the list. Reply bar full-width, anchored to the bottom, respects iOS keyboard with `env(safe-area-inset-bottom)`.
- Use Tailwind CSS responsive prefixes (`sm:`, `md:`, `lg:`) throughout
- Textarea resizes fluidly on small screens
- Send button minimum 44px touch target on mobile

---

## UX Details

- Reply bar always visible when a conversation is selected
- Clear textarea when switching conversations
- Auto-scroll message list to bottom on send or new message

---

## Stack

- React with hooks (useState, useEffect, useRef)
- Tailwind CSS (dark theme, consistent with existing CRM)
- Supabase JS client v2 (`import { supabase } from '@/lib/supabase'`)
- Native `fetch()` for the Edge Function call

Return only the updated component code for the "Conversas" screen, fully replacing the current version, ready to use.
