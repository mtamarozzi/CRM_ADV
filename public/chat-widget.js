/**
 * CRM FVC — Live Chat Widget
 * Widget embeddable para sites de clientes
 * 
 * Uso:
 * <script>
 *   window.CRM_FVC_CHAT = {
 *     supabaseUrl: 'https://xulikstntjbovzrcsqkq.supabase.co',
 *     supabaseKey: 'SUA_ANON_KEY',
 *     webhookUrl: 'https://webhook.hubautomacao.pro/webhook/chat-widget-message',
 *     primaryColor: '#2563eb',
 *     greeting: 'Olá! Como posso te ajudar?',
 *     title: 'Chat ao Vivo',
 *     subtitle: 'Resposta em instantes',
 *     position: 'bottom-right',
 *     requireInfo: false
 *   };
 * </script>
 * <script src="https://SEU-DOMINIO/chat-widget.js" defer></script>
 */

(function () {
  'use strict';

  // ─── Config ──────────────────────────────────────────────
  const CFG = Object.assign({
    supabaseUrl: '',
    supabaseKey: '',
    webhookUrl: '',
    primaryColor: '#2563eb',
    greeting: '',
    title: 'Chat ao Vivo',
    subtitle: 'Atendimento instantâneo',
    position: 'bottom-right',
    requireInfo: false,
    brandLogo: '',
    zIndex: 99999
  }, window.CRM_FVC_CHAT || {});

  if (!CFG.supabaseUrl || !CFG.supabaseKey) {
    console.error('[CRM FVC Chat] supabaseUrl e supabaseKey são obrigatórios.');
    return;
  }

  if (!CFG.webhookUrl) {
    console.warn('[CRM FVC Chat] webhookUrl não configurada. A IA não responderá automaticamente.');
  }

  // ─── Supabase Client (minimalista, sem SDK pesado) ───────
  const SUPA_REST = CFG.supabaseUrl + '/rest/v1';
  const SUPA_REALTIME = CFG.supabaseUrl.replace('https://', 'wss://') + '/realtime/v1/websocket?apikey=' + CFG.supabaseKey + '&vsn=1.0.0';
  const HEADERS = {
    'apikey': CFG.supabaseKey,
    'Authorization': 'Bearer ' + CFG.supabaseKey,
    'Content-Type': 'application/json',
    'Prefer': 'return=representation'
  };

  // ─── State ───────────────────────────────────────────────
  let visitorId = localStorage.getItem('crm_fvc_visitor_id');
  if (!visitorId) {
    visitorId = 'v_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
    localStorage.setItem('crm_fvc_visitor_id', visitorId);
  }

  let conversationId = localStorage.getItem('crm_fvc_conv_id') || null;
  let isOpen = false;
  let messages = [];
  let isTyping = false;
  let ws = null;
  let wsHeartbeat = null;
  let infoCollected = !CFG.requireInfo || !!localStorage.getItem('crm_fvc_visitor_name');

  // ─── Inject Styles ──────────────────────────────────────
  const styleEl = document.createElement('style');
  styleEl.textContent = getCSSContent();
  document.head.appendChild(styleEl);

  // ─── Build DOM ──────────────────────────────────────────
  const root = document.createElement('div');
  root.id = 'crm-fvc-chat-root';
  root.innerHTML = buildHTML();
  document.body.appendChild(root);

  // ─── DOM References ─────────────────────────────────────
  const fab = root.querySelector('#crm-chat-fab');
  const panel = root.querySelector('#crm-chat-panel');
  const closeBtn = root.querySelector('#crm-chat-close');
  const msgContainer = root.querySelector('#crm-chat-messages');
  const inputField = root.querySelector('#crm-chat-input');
  const sendBtn = root.querySelector('#crm-chat-send');
  const infoForm = root.querySelector('#crm-chat-info-form');
  const chatBody = root.querySelector('#crm-chat-body');
  const typingEl = root.querySelector('#crm-chat-typing');
  const badge = root.querySelector('#crm-chat-badge');

  // ─── Events ─────────────────────────────────────────────
  fab.addEventListener('click', toggleChat);
  closeBtn.addEventListener('click', toggleChat);
  sendBtn.addEventListener('click', sendMessage);
  inputField.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  if (infoForm) {
    infoForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = root.querySelector('#crm-chat-name').value.trim();
      const email = root.querySelector('#crm-chat-email')?.value.trim() || '';
      if (name) {
        localStorage.setItem('crm_fvc_visitor_name', name);
        if (email) localStorage.setItem('crm_fvc_visitor_email', email);
        infoCollected = true;
        infoForm.style.display = 'none';
        chatBody.style.display = 'flex';
        initConversation();
      }
    });
  }

  // Auto-init if info not required
  if (infoCollected && !CFG.requireInfo) {
    if (infoForm) infoForm.style.display = 'none';
    chatBody.style.display = 'flex';
  }

  // ─── CTA Button Integration ─────────────────────────────
  // Abre o chat quando qualquer link com href="#abrir-chat" for clicado
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href*="#abrir-chat"], button[onclick*="abrir-chat"]');
    if (link) {
      e.preventDefault();
      e.stopPropagation();
      if (!isOpen) toggleChat();
      // Limpa o hash da URL sem recarregar a página
      if (window.location.hash.includes('abrir-chat')) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      return false;
    }
    // Intercepta links completos que contenham #abrir-chat (ex: https://site.com#abrir-chat)
    const fullLink = e.target.closest('a[href*="abrir-chat"]');
    if (fullLink) {
      const href = fullLink.getAttribute('href') || '';
      if (href.includes('#abrir-chat')) {
        e.preventDefault();
        e.stopPropagation();
        if (!isOpen) toggleChat();
        history.replaceState(null, '', window.location.pathname + window.location.search);
        return false;
      }
    }
  }, true); // useCapture = true para interceptar antes do browser

  // Abre o chat se a URL já contém #abrir-chat (acesso direto)
  if (window.location.hash === '#abrir-chat') {
    setTimeout(() => {
      if (!isOpen) toggleChat();
      // Limpa o hash após abrir
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }, 500);
  }

  // Detecta mudança de hash em tempo real
  window.addEventListener('hashchange', () => {
    if (window.location.hash === '#abrir-chat') {
      if (!isOpen) toggleChat();
      // Limpa o hash após abrir
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  });

  // ─── Functions ──────────────────────────────────────────

  function toggleChat() {
    isOpen = !isOpen;
    panel.classList.toggle('crm-chat-open', isOpen);
    fab.classList.toggle('crm-chat-fab-hidden', isOpen);

    if (isOpen) {
      badge.style.display = 'none';
      badge.textContent = '0';
      if (infoCollected) {
        initConversation();
      }
      setTimeout(() => inputField?.focus(), 300);
    }
  }

  async function initConversation() {
    if (conversationId) {
      await loadMessages();
      connectRealtime();
      return;
    }

    // Create new conversation
    const body = {
      visitor_id: visitorId,
      visitor_name: localStorage.getItem('crm_fvc_visitor_name') || 'Visitante',
      visitor_email: localStorage.getItem('crm_fvc_visitor_email') || null,
      source: 'widget',
      status: 'ai_mode',
      page_url: window.location.href
    };

    try {
      const res = await fetch(SUPA_REST + '/chat_conversations', {
        method: 'POST',
        headers: HEADERS,
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (data && data.length > 0) {
        conversationId = data[0].id;
        localStorage.setItem('crm_fvc_conv_id', conversationId);

        // Send greeting as AI message
        await insertMessage('ai', 'Assistente', CFG.greeting);
        await loadMessages();
        connectRealtime();
      }
    } catch (err) {
      console.error('[CRM FVC Chat] Erro ao criar conversa:', err);
    }
  }

  async function loadMessages() {
    if (!conversationId) return;
    try {
      const res = await fetch(
        SUPA_REST + '/chat_messages?conversation_id=eq.' + conversationId + '&order=created_at.asc&select=*',
        { headers: HEADERS }
      );
      messages = await res.json();
      renderMessages();
    } catch (err) {
      console.error('[CRM FVC Chat] Erro ao carregar mensagens:', err);
    }
  }

  function renderMessages() {
    if (!msgContainer) return;
    msgContainer.innerHTML = messages.map(msg => {
      const isVisitor = msg.sender_type === 'visitor';
      const senderLabel = msg.sender_type === 'ai' ? '👩‍💼 Mariana'
        : msg.sender_type === 'human' ? '👨‍💼 Atendente'
          : '';
      const time = new Date(msg.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

      return `
        <div class="crm-chat-msg ${isVisitor ? 'crm-chat-msg-visitor' : 'crm-chat-msg-agent'}">
          ${!isVisitor ? `<div class="crm-chat-msg-sender">${senderLabel}</div>` : ''}
          <div class="crm-chat-msg-bubble ${isVisitor ? 'crm-chat-bubble-visitor' : 'crm-chat-bubble-agent'}">${escapeHtml(msg.content)}</div>
          <div class="crm-chat-msg-time ${isVisitor ? 'crm-chat-time-right' : ''}">${time}</div>
        </div>
      `;
    }).join('');

    msgContainer.scrollTop = msgContainer.scrollHeight;
  }

  async function sendMessage() {
    const text = inputField.value.trim();
    if (!text) return;

    inputField.value = '';
    inputField.style.height = 'auto';

    if (!conversationId) {
      await initConversation();
    }

    // 1. Insert visitor message into Supabase
    await insertMessage('visitor', localStorage.getItem('crm_fvc_visitor_name') || 'Visitante', text);

    // Show typing indicator
    showTyping(true);

    // O n8n será notificado automaticamente via Supabase Database Webhook
    // Não é necessário chamar o webhook diretamente do browser
  }

  let _lastWebhookCall = 0;
  async function notifyWebhook(content) {
    // Debounce: ignora chamadas dentro de 3 segundos
    const now = Date.now();
    if (now - _lastWebhookCall < 3000) return;
    _lastWebhookCall = now;

    try {
      fetch(CFG.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversation_id: conversationId,
          content: content,
          sender_type: 'visitor',
          sender_name: localStorage.getItem('crm_fvc_visitor_name') || 'Visitante',
          visitor_id: visitorId,
          page_url: window.location.href
        })
      }).catch(() => {});
    } catch (err) {
      console.error('[CRM FVC Chat] Erro ao notificar webhook:', err);
    }
  }

  async function insertMessage(senderType, senderName, content) {
    try {
      const res = await fetch(SUPA_REST + '/chat_messages', {
        method: 'POST',
        headers: HEADERS,
        body: JSON.stringify({
          conversation_id: conversationId,
          sender_type: senderType,
          sender_name: senderName,
          content: content
        })
      });
      const data = await res.json();
      if (data && data.length > 0) {
        messages.push(data[0]);
        renderMessages();
      }
    } catch (err) {
      console.error('[CRM FVC Chat] Erro ao enviar mensagem:', err);
    }
  }

  function showTyping(show) {
    isTyping = show;
    if (typingEl) {
      typingEl.style.display = show ? 'flex' : 'none';
      if (show) msgContainer.scrollTop = msgContainer.scrollHeight;
    }
  }

  // ─── Supabase Realtime (via native WebSocket) ───────────
  function connectRealtime() {
    if (ws) return;

    try {
      ws = new WebSocket(SUPA_REALTIME);

      ws.onopen = () => {
        // Join channel for chat_messages
        const joinMsg = {
          topic: 'realtime:public:chat_messages',
          event: 'phx_join',
          payload: {
            config: {
              broadcast: { self: false },
              postgres_changes: [{
                event: 'INSERT',
                schema: 'public',
                table: 'chat_messages',
                filter: 'conversation_id=eq.' + conversationId
              }]
            }
          },
          ref: '1'
        };
        ws.send(JSON.stringify(joinMsg));

        // Heartbeat every 30s
        wsHeartbeat = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: 'hb' }));
          }
        }, 30000);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.event === 'postgres_changes' && data.payload?.data) {
            const record = data.payload.data.record;
            if (record && record.conversation_id === conversationId) {
              // Avoid duplicates by ID
              if (!messages.find(m => m.id === record.id)) {
                // Only add non-visitor messages from Realtime
                // Visitor messages are already added locally via insertMessage()
                if (record.sender_type !== 'visitor') {
                  messages.push(record);
                  renderMessages();
                  showTyping(false);

                  // If chat is closed, show badge
                  if (!isOpen) {
                    const count = parseInt(badge.textContent || '0') + 1;
                    badge.textContent = count;
                    badge.style.display = 'flex';
                  }
                }
              }
            }
          }
        } catch (e) { /* ignore parse errors */ }
      };

      ws.onclose = () => {
        clearInterval(wsHeartbeat);
        ws = null;
        // Reconnect after 3s
        setTimeout(connectRealtime, 3000);
      };

      ws.onerror = () => {
        ws.close();
      };

    } catch (e) {
      console.error('[CRM FVC Chat] WebSocket error:', e);
    }
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ─── HTML Template ──────────────────────────────────────
  function buildHTML() {
    const posClass = CFG.position === 'bottom-left' ? 'crm-chat-left' : 'crm-chat-right';

    return `
      <!-- FAB Button -->
      <button id="crm-chat-fab" class="crm-chat-fab ${posClass}" aria-label="Abrir chat">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="m3 21 1.9-5.7a8.5 8.5 0 1 1 3.8 3.8z"/>
        </svg>
        <span id="crm-chat-badge" class="crm-chat-badge" style="display:none">0</span>
      </button>

      <!-- Chat Panel -->
      <div id="crm-chat-panel" class="crm-chat-panel ${posClass}">
        <!-- Header -->
        <div class="crm-chat-header">
          <div class="crm-chat-header-info">
            <div class="crm-chat-header-avatar">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/><path d="M12 3C9.5 3 8 4.5 8 4.5S9 3.5 12 3.5 16 4.5 16 4.5 14.5 3 12 3z"/></svg>
            </div>
            <div>
              <div class="crm-chat-header-title">${escapeHtml(CFG.title)}</div>
              <div class="crm-chat-header-subtitle">
                <span class="crm-chat-online-dot"></span>
                ${escapeHtml(CFG.subtitle)}
              </div>
            </div>
          </div>
          <button id="crm-chat-close" class="crm-chat-close-btn" aria-label="Fechar chat">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
          </button>
        </div>

        <!-- Info Form (if requireInfo) -->
        ${CFG.requireInfo ? `
        <form id="crm-chat-info-form" class="crm-chat-info-form">
          <p class="crm-chat-info-text">Antes de começar, como podemos te chamar?</p>
          <input id="crm-chat-name" type="text" placeholder="Seu nome" required class="crm-chat-info-input" />
          <input id="crm-chat-email" type="email" placeholder="Seu e-mail (opcional)" class="crm-chat-info-input" />
          <button type="submit" class="crm-chat-info-btn">Iniciar Chat</button>
        </form>
        ` : ''}

        <!-- Chat Body -->
        <div id="crm-chat-body" class="crm-chat-body" style="${CFG.requireInfo && !infoCollected ? 'display:none' : 'display:flex'}">
          <div id="crm-chat-messages" class="crm-chat-messages"></div>
          
          <!-- Typing indicator -->
          <div id="crm-chat-typing" class="crm-chat-typing" style="display:none">
            <div class="crm-chat-typing-dots">
              <span></span><span></span><span></span>
            </div>
            <span class="crm-chat-typing-text">Digitando...</span>
          </div>

          <!-- Input -->
          <div class="crm-chat-input-bar">
            <textarea id="crm-chat-input" class="crm-chat-input" placeholder="Digite sua mensagem..." rows="1"></textarea>
            <button id="crm-chat-send" class="crm-chat-send-btn" aria-label="Enviar">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>
            </button>
          </div>
        </div>

        <!-- Footer -->
        <div class="crm-chat-footer">
          <span>Powered by <strong>CRM FVC</strong></span>
        </div>
      </div>
    `;
  }

  // ─── CSS Content ────────────────────────────────────────
  function getCSSContent() {
    const pc = CFG.primaryColor;
    const z = CFG.zIndex;

    return `
      #crm-fvc-chat-root * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }

      /* ─── FAB ─── */
      .crm-chat-fab {
        position: fixed;
        bottom: 24px;
        width: 60px;
        height: 60px;
        border-radius: 50%;
        background: ${pc};
        color: #fff;
        border: none;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: ${z};
        box-shadow: 0 4px 24px rgba(37,99,235,0.35), 0 2px 8px rgba(0,0,0,0.15);
        transition: all 0.3s cubic-bezier(0.4,0,0.2,1);
        animation: crm-chat-fab-pulse 2s infinite;
      }
      .crm-chat-fab:hover {
        transform: scale(1.1);
        box-shadow: 0 6px 32px rgba(37,99,235,0.45), 0 4px 12px rgba(0,0,0,0.2);
      }
      .crm-chat-fab-hidden { opacity: 0; pointer-events: none; transform: scale(0.5); }
      .crm-chat-right { right: 24px; }
      .crm-chat-left { left: 24px; }

      @keyframes crm-chat-fab-pulse {
        0%, 100% { box-shadow: 0 4px 24px rgba(37,99,235,0.35), 0 2px 8px rgba(0,0,0,0.15); }
        50% { box-shadow: 0 4px 32px rgba(37,99,235,0.55), 0 2px 12px rgba(0,0,0,0.2); }
      }

      /* ─── Badge ─── */
      .crm-chat-badge {
        position: absolute;
        top: -4px;
        right: -4px;
        min-width: 22px;
        height: 22px;
        border-radius: 11px;
        background: #ef4444;
        color: #fff;
        font-size: 12px;
        font-weight: 700;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0 6px;
        border: 2px solid #fff;
        animation: crm-chat-badge-pop 0.3s ease;
      }
      @keyframes crm-chat-badge-pop {
        0% { transform: scale(0); }
        50% { transform: scale(1.2); }
        100% { transform: scale(1); }
      }

      /* ─── Panel ─── */
      .crm-chat-panel {
        position: fixed;
        bottom: 24px;
        width: 400px;
        max-width: calc(100vw - 32px);
        height: 600px;
        max-height: calc(100vh - 48px);
        border-radius: 20px;
        background: #ffffff;
        z-index: ${z + 1};
        display: flex;
        flex-direction: column;
        overflow: hidden;
        box-shadow: 0 20px 60px rgba(0,0,0,0.15), 0 8px 24px rgba(0,0,0,0.1);
        transform: translateY(20px) scale(0.95);
        opacity: 0;
        pointer-events: none;
        transition: all 0.35s cubic-bezier(0.4,0,0.2,1);
      }
      .crm-chat-panel.crm-chat-right { right: 24px; }
      .crm-chat-panel.crm-chat-left { left: 24px; }
      .crm-chat-panel.crm-chat-open {
        opacity: 1;
        pointer-events: all;
        transform: translateY(0) scale(1);
      }

      /* ─── Header ─── */
      .crm-chat-header {
        background: linear-gradient(135deg, ${pc}, ${adjustColor(pc, -30)});
        color: #fff;
        padding: 18px 20px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-shrink: 0;
      }
      .crm-chat-header-info { display: flex; align-items: center; gap: 12px; }
      .crm-chat-header-avatar {
        width: 42px;
        height: 42px;
        border-radius: 50%;
        background: rgba(255,255,255,0.2);
        display: flex;
        align-items: center;
        justify-content: center;
        backdrop-filter: blur(4px);
      }
      .crm-chat-header-title { font-weight: 700; font-size: 15px; }
      .crm-chat-header-subtitle { font-size: 12px; opacity: 0.9; display: flex; align-items: center; gap: 6px; }
      .crm-chat-online-dot {
        width: 8px; height: 8px; border-radius: 50%;
        background: #34d399;
        display: inline-block;
        animation: crm-chat-dot-blink 2s infinite;
      }
      @keyframes crm-chat-dot-blink {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.4; }
      }
      .crm-chat-close-btn {
        background: rgba(255,255,255,0.15);
        border: none;
        color: #fff;
        cursor: pointer;
        width: 36px;
        height: 36px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background 0.2s;
      }
      .crm-chat-close-btn:hover { background: rgba(255,255,255,0.3); }

      /* ─── Info Form ─── */
      .crm-chat-info-form {
        padding: 24px 20px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        flex: 1;
      }
      .crm-chat-info-text { font-size: 14px; color: #475569; line-height: 1.5; }
      .crm-chat-info-input {
        padding: 12px 16px;
        border: 1.5px solid #e2e8f0;
        border-radius: 12px;
        font-size: 14px;
        outline: none;
        transition: border-color 0.2s;
      }
      .crm-chat-info-input:focus { border-color: ${pc}; }
      .crm-chat-info-btn {
        padding: 12px;
        background: ${pc};
        color: #fff;
        border: none;
        border-radius: 12px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: opacity 0.2s;
      }
      .crm-chat-info-btn:hover { opacity: 0.9; }

      /* ─── Chat Body ─── */
      .crm-chat-body {
        flex: 1;
        display: flex;
        flex-direction: column;
        min-height: 0;
      }

      /* ─── Messages ─── */
      .crm-chat-messages {
        flex: 1;
        overflow-y: auto;
        padding: 20px 16px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        scroll-behavior: smooth;
        background: #f8fafc;
      }
      .crm-chat-messages::-webkit-scrollbar { width: 4px; }
      .crm-chat-messages::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }

      .crm-chat-msg { display: flex; flex-direction: column; max-width: 85%; animation: crm-chat-msg-in 0.25s ease; }
      @media (max-width: 480px) {
        .crm-chat-msg { max-width: 90%; }
      }
      .crm-chat-msg-visitor { align-self: flex-end; align-items: flex-end; }
      .crm-chat-msg-agent { align-self: flex-start; align-items: flex-start; }

      @keyframes crm-chat-msg-in {
        0% { opacity: 0; transform: translateY(8px); }
        100% { opacity: 1; transform: translateY(0); }
      }

      .crm-chat-msg-sender {
        font-size: 11px;
        font-weight: 600;
        color: #64748b;
        margin-bottom: 2px;
        padding-left: 4px;
      }

      .crm-chat-msg-bubble {
        padding: 10px 16px;
        border-radius: 18px;
        font-size: 14px;
        line-height: 1.5;
        word-break: break-word;
        white-space: pre-wrap;
      }
      .crm-chat-bubble-visitor {
        background: ${pc};
        color: #fff;
        border-bottom-right-radius: 4px;
      }
      .crm-chat-bubble-agent {
        background: #fff;
        color: #1e293b;
        border: 1px solid #e2e8f0;
        border-bottom-left-radius: 4px;
      }
      .crm-chat-msg-time {
        font-size: 10px;
        color: #94a3b8;
        margin-top: 2px;
        padding: 0 4px;
      }
      .crm-chat-time-right { text-align: right; }

      /* ─── Typing ─── */
      .crm-chat-typing {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 4px 20px 8px;
      }
      .crm-chat-typing-dots {
        display: flex;
        gap: 4px;
      }
      .crm-chat-typing-dots span {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #94a3b8;
        animation: crm-chat-dot-bounce 1.2s infinite;
      }
      .crm-chat-typing-dots span:nth-child(2) { animation-delay: 0.15s; }
      .crm-chat-typing-dots span:nth-child(3) { animation-delay: 0.3s; }
      @keyframes crm-chat-dot-bounce {
        0%, 60%, 100% { transform: translateY(0); }
        30% { transform: translateY(-6px); }
      }
      .crm-chat-typing-text { font-size: 12px; color: #94a3b8; }

      /* ─── Input Bar ─── */
      .crm-chat-input-bar {
        display: flex;
        align-items: flex-end;
        gap: 8px;
        padding: 12px 16px;
        border-top: 1px solid #f1f5f9;
        background: #fff;
      }
      .crm-chat-input {
        flex: 1;
        border: 1.5px solid #e2e8f0;
        border-radius: 14px;
        padding: 10px 16px;
        font-size: 14px;
        resize: none;
        max-height: 100px;
        outline: none;
        transition: border-color 0.2s;
        font-family: inherit;
      }
      .crm-chat-input:focus { border-color: ${pc}; }
      .crm-chat-send-btn {
        width: 42px;
        height: 42px;
        border-radius: 50%;
        background: ${pc};
        color: #fff;
        border: none;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        transition: all 0.2s;
      }
      .crm-chat-send-btn:hover { opacity: 0.9; transform: scale(1.05); }

      /* ─── Footer ─── */
      .crm-chat-footer {
        padding: 8px 16px;
        text-align: center;
        font-size: 11px;
        color: #94a3b8;
        background: #fff;
        border-top: 1px solid #f1f5f9;
        flex-shrink: 0;
      }

      /* ─── Mobile ─── */
      @media (max-width: 480px) {
        .crm-chat-panel {
          width: 100vw;
          height: 100vh;
          max-width: 100vw;
          max-height: 100vh;
          bottom: 0;
          right: 0 !important;
          left: 0 !important;
          border-radius: 0;
        }
      }
    `;
  }

  // Helper: darken/lighten color
  function adjustColor(hex, amount) {
    hex = hex.replace('#', '');
    const num = parseInt(hex, 16);
    let r = Math.min(255, Math.max(0, (num >> 16) + amount));
    let g = Math.min(255, Math.max(0, ((num >> 8) & 0x00FF) + amount));
    let b = Math.min(255, Math.max(0, (num & 0x0000FF) + amount));
    return '#' + (0x1000000 + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

})();
