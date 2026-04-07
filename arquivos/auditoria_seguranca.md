# Auditoria de Segurança — CRM FVC
Data: 2026-03-29

## Arquitetura
- **Stack:** Vite + Vanilla JS (SPA puro)
- **Backend:** Supabase (Auth + PostgreSQL + Edge Functions + Realtime)
- **Automações:** n8n (workflows externos)
- **Integrações:** WhatsApp/Meta API, Chatwoot, Asaas, Autentique

---

## Resumo do Checklist

```
1.1 ❌  1.2 ✅  1.3 ⚠️  1.4 ⚠️  1.5 ⚠️  1.6 ❌
2.1 ⚠️  2.2 ⚠️  2.3 ⚠️  2.4 ⚠️  2.5 ✅  2.6 ⚠️  2.7 ✅  2.8 ⚠️
3.1 ⬚  3.2 ⬚  3.3 ⚠️  3.4 ⬚  3.5 ⚠️  3.6 ⬚  3.7 ⬚  3.8 ⬚
4.1 ⬚  4.2 ⚠️  4.3 ❌  4.4 ⬚  4.5 ⚠️  4.6 ⚠️
5.1 ❌  5.2 ✅  5.3 ✅  5.4 ⚠️  5.5 ✅
6.1 ❌  6.2 ⚠️  6.3 ⬚
7.1 ⬚  7.2 ⬚
8.1 ⬚  8.2 ⬚  8.3 ⬚
```

---

## Postura Geral: 🔴 CRÍTICO

---

## Plano de Remediação Priorizado

| # | Prioridade | Gravidade | Achado | Arquivo | Esforço | Status |
|---|------------|-----------|--------|---------|---------|--------|
| 1 | 1 | ALTA | Token Chatwoot hardcoded no git | `Workflow_Json/Chatwoot_Webhook_v1.json:21` | 15 min | ✅ CONCLUÍDO |
| 2 | 2 | CRÍTICA | XSS via mensagem WhatsApp em innerHTML | `src/main.js:962` | 30 min | ✅ CONCLUÍDO |
| 3 | 3 | ALTA | XSS via campos de lead no Kanban | `src/main.js:~1295` | 20 min | ✅ CONCLUÍDO |
| 4 | 4 | ALTA | XSS via input do operador no reply | `src/main.js:~1680` | 10 min | ✅ CONCLUÍDO |
| 5 | 5 | ALTA | Sem rate limiting em envio WhatsApp | `src/main.js:~1640` | 45 min | ✅ CONCLUÍDO |
| 6 | 6 | MÉDIA | getSession() em vez de getUser() | `src/main.js:1647` | 10 min | ✅ CONCLUÍDO |
| 7 | 7 | BAIXA | Mensagens de erro do DB expostas ao UI | `src/main.js:589,880,852,1283` | 20 min | ✅ CONCLUÍDO |
| 8 | 8 | BAIXA | Sem validação de env vars no startup | `src/supabase.js:1-8` | 5 min | ✅ CONCLUÍDO |
| 9 | 9 | MÉDIA | Vulnerabilidade picomatch (ReDoS) | `package.json` (dep. transitiva) | 5 min | ✅ CONCLUÍDO |
| 10 | 10 | BAIXA | console.log de diagnóstico em produção | `src/supabase.js:6` | 2 min | ✅ CONCLUÍDO |

**Ação paralela contínua:** Verificar RLS no Supabase Dashboard para todas as tabelas (`mflow`, `cobranca`, `tarefas`, `reminders`).

---

## Detalhamento dos Achados Pendentes

---

### Achado #2 — 🔴 CRÍTICO: XSS via Mensagem WhatsApp
- **Arquivo:** `src/main.js:962`
- **CWE:** CWE-79 (Stored XSS)
- **Impacto:** Qualquer lead pode enviar `<img src=x onerror="...">` pelo WhatsApp. Quando o operador abrir a conversa, o script executa e pode roubar o token de sessão do localStorage.

**Código vulnerável:**
```javascript
// main.js:962 — text vem de msg.content de uma mensagem WhatsApp
<div class="message-text" style="...">${text}</div>
```

**Correção — adicionar função `escapeHtml` no topo de `main.js`:**
```javascript
function escapeHtml(str) {
    if (typeof str !== 'string') return String(str ?? '');
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
```

**Aplicar em todos os pontos de innerHTML com dados externos:**
```javascript
<div class="message-text">${escapeHtml(text)}</div>
```

---

### Achado #3 — 🟠 ALTA: XSS via Campos de Lead no Kanban
- **Arquivo:** `src/main.js:~1295`
- **CWE:** CWE-79 (Stored XSS)
- **Impacto:** Campos `nome`, `telefone`, `cpf`, `resumo_ia` de leads renderizados sem escape no Kanban.

**Correção:**
```javascript
col.innerHTML = leads.map(lead => {
    const nome = escapeHtml(lead.nome || 'Lead sem nome');
    const tel = escapeHtml(lead.telefone || '');
    const cpf = escapeHtml(lead.cpf || '');
    const id = escapeHtml(String(lead.id));
    return `
        <div onclick="window._kanbanOpenEdit('${id}')" ...>
            <span class="k-card-title">${nome}</span>
            ${tel ? `<div>${tel}</div>` : ''}
            ${cpf ? `<div>${cpf}</div>` : ''}
        </div>
    `;
}).join('');
```

---

### Achado #4 — 🟠 ALTA: XSS via Input do Operador no Reply
- **Arquivo:** `src/main.js:~1680`
- **CWE:** CWE-79 (XSS)

**Correção:**
```javascript
// Trocar innerHTML por textContent para o conteúdo da mensagem:
const textDiv = document.createElement('div');
textDiv.className = 'message-text';
textDiv.textContent = messageText;
div.appendChild(textDiv);
```

---

### Achado #5 — 🟠 ALTA: Sem Rate Limiting em Envio WhatsApp
- **Arquivo:** `src/main.js:~1640`
- **CWE:** CWE-770
- **Impacto:** Spam de mensagens WhatsApp gerando custos na Meta API.

**Correção no frontend (mínimo):**
```javascript
let _lastSent = 0;
window._sendWhatsApp = async () => {
    if (Date.now() - _lastSent < 3000) return; // 3s cooldown
    _lastSent = Date.now();
    // ... resto da função
};
```
**Correção completa:** Adicionar rate limiting na Edge Function `send-whatsapp` (máx. X mensagens/minuto por operador).

---

### Achado #6 — 🟡 MÉDIA: getSession() em vez de getUser()
- **Arquivo:** `src/main.js:1647`
- **CWE:** CWE-287

**Código vulnerável:**
```javascript
const { data: { session } } = await supabase.auth.getSession(); // ← não valida server-side
```

**Correção:**
```javascript
const { data: { user }, error } = await supabase.auth.getUser();
if (error || !user) {
    errEl.textContent = 'Sessão expirada. Faça login novamente.';
    return;
}
const { data: { session } } = await supabase.auth.getSession();
// session.access_token ainda pode ser usado para o header
```

---

### Achado #7 — 🟡 BAIXA: Mensagens de Erro Expostas ao UI
- **Arquivo:** `src/main.js:589, 880, 852, 1283`
- **CWE:** CWE-209

**Correção:**
```javascript
// Antes:
body.innerHTML = `<tr><td>Erro: ${err.message}</td></tr>`;
// Depois:
console.error('[CRM] Erro:', err);
body.innerHTML = '<tr><td>Erro ao carregar dados. Tente novamente.</td></tr>';
```

---

### Achado #8 — 🟢 BAIXA: Sem Validação de Env Vars
- **Arquivo:** `src/supabase.js:1-8`

**Correção:**
```javascript
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY são obrigatórias');
}
export const supabase = createClient(supabaseUrl, supabaseAnonKey);
```

---

### Achado #9 — 🟡 MÉDIA: Vulnerabilidade picomatch (ReDoS)
- **Dependência transitiva do Vite**

**Correção:**
```bash
npm audit fix
```

---

### Achado #10 — 🟢 BAIXA: console.log em Produção
- **Arquivo:** `src/supabase.js:6`

**Correção:** Remover o bloco `console.log("🔍 Diagnóstico Supabase:", {...})` completamente.

---

## O Que Está Bem Feito ✅
- `.gitignore` cobre todos os arquivos `.env`
- `getUser()` na verificação inicial de autenticação
- Supabase SDK para todas as queries (sem SQL injection)
- `package-lock.json` commitado
- Sem pacotes suspeitos ou alucinados
- `anon key` sem `service_role`
- JWT bearer token passado corretamente nas Edge Functions
