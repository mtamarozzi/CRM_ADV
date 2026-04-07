# CRM Conversations — Message Delivery Status (✓ ✓✓ 🔵)

## Context

This is a CRM system (CRM FVC) built with vanilla JS + pure CSS. The "Conversas" screen already has:
- A reply bar for sending free-text messages via Supabase Edge Function (`send-whatsapp`)
- Template sending via the same Edge Function
- Conversation status (`aberta` / `em_atendimento` / `resolvida`)

Now we need to display **delivery status indicators** on each outbound message (sent by the salesperson), just like WhatsApp's native ✓ ✓✓ 🔵 system.

---

## Database Changes

Two new columns were added to `n8n_chat_histories`:

| Column | Type | Notes |
|---|---|---|
| `meta_message_id` | text | The message ID returned by Meta API after sending (e.g. `wamid.XXX`) |
| `message_status` | text | `'sent'` \| `'delivered'` \| `'read'` \| `'failed'` |

The `message_status` is updated automatically by n8n when the Meta API sends delivery webhooks.

---

## How It Works

1. Salesperson sends a message → Edge Function calls Meta API → Meta returns a `message_id`
2. CRM saves the message to `n8n_chat_histories` including the `meta_message_id` and initial `message_status: 'sent'`
3. Meta sends a webhook to n8n when status changes (delivered / read)
4. n8n updates `message_status` in `n8n_chat_histories` for that `meta_message_id`
5. CRM listens via Supabase Realtime and updates the indicator in real time

---

## Changes Needed

### 1. Capture `meta_message_id` after sending

When the Edge Function returns successfully, extract the message ID from the response and save it:

```js
// After successful send via Edge Function
const result = await response.json();
const metaMessageId = result.data?.messages?.[0]?.id || null;

// Save to n8n_chat_histories including the meta_message_id
await saveMessageToSupabase({
  session_id: currentSessionId,
  message: { type: 'ai', content: messageText },
  meta_message_id: metaMessageId,
  message_status: 'sent',
  created_at: new Date().toISOString()
});
```

### 2. Display status indicators on outbound messages

For every message with `type: 'ai'` (sent by salesperson), show a status indicator at the bottom right of the bubble:

| `message_status` | Indicator | Display |
|---|---|---|
| `sent` | ✓ | Single gray checkmark |
| `delivered` | ✓✓ | Double gray checkmark |
| `read` | ✓✓ | Double blue checkmark |
| `failed` | ✗ | Red X with tooltip "Falha no envio" |
| `null` | (none) | No indicator (received messages) |

CSS example for the indicators:
```css
.msg-status {
  font-size: 11px;
  margin-left: 4px;
  vertical-align: bottom;
}
.msg-status.sent    { color: #8a8a8a; }
.msg-status.delivered { color: #8a8a8a; }
.msg-status.read    { color: #53bdeb; }
.msg-status.failed  { color: #e74c3c; }
```

### 3. Realtime subscription for status updates

Add a Supabase Realtime listener that watches for UPDATE events on `n8n_chat_histories` and refreshes the status indicator of the affected message without re-rendering the entire chat:

```js
supabase
  .channel('message-status')
  .on('postgres_changes', {
    event: 'UPDATE',
    schema: 'public',
    table: 'n8n_chat_histories'
  }, (payload) => {
    const updated = payload.new;
    if (updated.meta_message_id && updated.message_status) {
      // Find the message bubble by meta_message_id and update only the status indicator
      const bubble = document.querySelector(
        `[data-message-id="${updated.meta_message_id}"]`
      );
      if (bubble) {
        const statusEl = bubble.querySelector('.msg-status');
        if (statusEl) {
          statusEl.className = `msg-status ${updated.message_status}`;
          statusEl.textContent = getStatusIcon(updated.message_status);
        }
      }
    }
  })
  .subscribe();

function getStatusIcon(status) {
  switch(status) {
    case 'sent':      return '✓';
    case 'delivered': return '✓✓';
    case 'read':      return '✓✓';
    case 'failed':    return '✗';
    default:          return '';
  }
}
```

### 4. Message bubble markup

Each outbound message bubble must include a `data-message-id` attribute and the status element:

```html
<div class="message outbound" data-message-id="${metaMessageId}">
  <div class="message-content">${messageText}</div>
  <div class="message-footer">
    <span class="message-time">${formattedTime}</span>
    <span class="msg-status ${messageStatus}">${statusIcon}</span>
  </div>
</div>
```

---

## Edge Function — `send-whatsapp` (no changes needed)

The Edge Function already returns the Meta API response, which includes:
```json
{ "data": { "messages": [{ "id": "wamid.XXX" }] } }
```
Just make sure the CRM reads `result.data.messages[0].id` after a successful send.

---

## Responsiveness — MANDATORY

> All UI changes in this project must be fully responsive.

- Status indicators must be visible on all screen sizes (minimum 11px)
- Message footer (time + status) must align correctly on narrow screens
- Use CSS flexbox for the message footer layout

---

## Stack

- Vanilla JS + pure CSS (no React, no Tailwind)
- Supabase JS client v2 with Realtime
- No additional dependencies needed

Return only the updated "Conversas" screen code (vanilla JS + CSS), fully replacing the current version, ready to use.
