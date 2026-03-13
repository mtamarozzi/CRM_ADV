// main.js - CRM FVC Logic
import { supabase } from './supabase.js';

// DOM Elements - Login
const loginScreen = document.getElementById('login-screen');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const app = document.getElementById('app');
const logoutBtn = document.getElementById('logout-btn');

// DOM Elements - App
const contentArea = document.getElementById('content-area');
const pageTitle = document.getElementById('page-title');
const navItems = document.querySelectorAll('.nav-item');

// DOM Elements - User Info
const userAvatar = document.getElementById('user-avatar');
const userNameDisplay = document.getElementById('user-name-display');

// MODAL - Ads Lead
const addLeadModal = document.getElementById('add-lead-modal');
const openAddModalBtn = document.getElementById('open-add-modal');
const closeAddModalBtn = document.getElementById('close-add-modal');
const cancelAddModalBtn = document.getElementById('cancel-add-modal');
const addLeadForm = document.getElementById('add-lead-form');

// Pages Routing
const pages = {
    dashboard: renderDashboard,
    leads: renderLeads,
    conversas: renderConversas
};

const TABLE_NAME = 'n8n_chat_histories'; 

async function init() {
    console.log("🚀 CRM FVC Initializing...");
    checkUser();
    setupNavigation();
    setupModalListeners();
}

// AUTH LOGIC
async function checkUser() {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (user) {
        showApp(user);
    } else {
        showLogin();
    }
}

function showLogin() {
    loginScreen.style.display = 'flex';
    app.style.display = 'none';
}

function showApp(user) {
    loginScreen.style.display = 'none';
    app.style.display = 'flex';
    const name = user.email.split('@')[0];
    userAvatar.textContent = name.slice(0, 2).toUpperCase();
    userNameDisplay.textContent = name;
    renderDashboard();
}

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const submitBtn = document.getElementById('login-submit-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Autenticando...';
    loginError.style.display = 'none';
    try {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        showApp(data.user);
    } catch (error) {
        loginError.textContent = 'Falha no login: ' + (error.message || 'Erro desconhecido');
        loginError.style.display = 'block';
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Entrar';
    }
});

logoutBtn.addEventListener('click', async () => {
    await supabase.auth.signOut();
    showLogin();
});

// NAVIGATION LOGIC
function setupNavigation() {
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            const page = item.getAttribute('data-page');
            navItems.forEach(i => i.classList.remove('active'));
            item.classList.add('active');
            const titles = {
                dashboard: 'Painel Geral',
                leads: 'Todos os Leads',
                conversas: 'Histórico de Conversas'
            };
            pageTitle.textContent = titles[page];
            if (pages[page]) pages[page]();
        });
    });
}

// DASHBOARD
function renderDashboard() {
    contentArea.innerHTML = `
        <div class="dashboard-grid">
            <div class="stat-card">
                <div class="stat-header"><span>Contatos Ativos</span><i class="lucide-user-plus"></i></div>
                <div class="stat-value" id="dash-contacts-count">...</div>
                <div class="stat-footer trend-up"><span>Base total Supabase</span></div>
            </div>
            <div class="stat-card">
                <div class="stat-header"><span>Conversas do Dia</span><i class="lucide-send"></i></div>
                <div class="stat-value" id="dash-daily-count">...</div>
                <div class="stat-footer trend-up" id="dash-daily-footer"><span>Hoje</span></div>
            </div>
            <div class="stat-card">
                <div class="stat-header"><span>Conversas do Mês</span><i class="lucide-calendar"></i></div>
                <div class="stat-value" id="dash-monthly-count">...</div>
                <div class="stat-footer trend-up" id="dash-monthly-footer"><span>Mês atual</span></div>
            </div>
            <div class="stat-card">
                <div class="stat-header"><span>Total de Mensagens</span><i class="lucide-message-circle"></i></div>
                <div class="stat-value" id="dash-total-messages">...</div>
                <div class="stat-footer trend-up"><span>Histórico acumulado</span></div>
            </div>
        </div>
    `;
    updateDashCounts();
}

async function updateDashCounts() {
    try {
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

        // 1. All unique contacts
        const { data: contactsData } = await supabase.from(TABLE_NAME).select('session_id');
        const uniqueContacts = [...new Set((contactsData || []).map(d => d.session_id))].length;
        if (document.getElementById('dash-contacts-count')) {
            document.getElementById('dash-contacts-count').textContent = uniqueContacts;
        }

        // 2. Daily Conversations
        const { count: dailyCount } = await supabase
            .from(TABLE_NAME)
            .select('*', { count: 'exact', head: true })
            .gte('created_at', startOfToday);
        if (document.getElementById('dash-daily-count')) {
            document.getElementById('dash-daily-count').textContent = dailyCount || 0;
        }

        // 3. Monthly Conversations
        const { count: monthlyCount } = await supabase
            .from(TABLE_NAME)
            .select('*', { count: 'exact', head: true })
            .gte('created_at', startOfMonth);
        if (document.getElementById('dash-monthly-count')) {
            document.getElementById('dash-monthly-count').textContent = monthlyCount || 0;
        }
        
        // 4. Total Messages (approximated by row count)
        const { count: totalCount } = await supabase
            .from(TABLE_NAME)
            .select('*', { count: 'exact', head: true });
        if (document.getElementById('dash-total-messages')) {
            document.getElementById('dash-total-messages').textContent = totalCount || 0;
        }

    } catch (e) {
        console.error("Dashboard count error:", e);
    }
}

// LEADS
async function renderLeads() {
    contentArea.innerHTML = `
        <div class="data-table-container">
            <div class="table-header">
                <h2>Lista de Leads (WhatsApp)</h2>
                <div class="table-actions">
                    <button class="icon-btn" style="margin-right:15px">Filtros</button>
                    <button class="icon-btn">Exportar</button>
                </div>
            </div>
            <table>
                <thead>
                    <tr>
                        <th>WhatsApp (session_id)</th>
                        <th>Status</th>
                        <th>Ações</th>
                    </tr>
                </thead>
                <tbody id="leads-body">
                    <tr><td colspan="3" style="text-align:center">Carregando dados...</td></tr>
                </tbody>
            </table>
        </div>
    `;
    fetchLeads();
}

async function fetchLeads() {
    try {
        const { data, error } = await supabase.from(TABLE_NAME).select('session_id').order('id', { ascending: false });
        if (error) throw error;
        const body = document.getElementById('leads-body');
        if (!body) return;

        if (data && data.length > 0) {
            const uniqueLeads = [...new Set(data.map(l => l.session_id))];
            body.innerHTML = uniqueLeads.map(sid => `
                <tr>
                    <td style="font-weight: 600;">${sid || 'N/A'}</td>
                    <td><span class="badge badge-lead">Ativo</span></td>
                    <td><button class="icon-btn" onclick="window.viewLeadConversation('${sid}')">Abrir Conversa</button></td>
                </tr>
            `).join('');
        } else {
            body.innerHTML = '<tr><td colspan="3" style="text-align:center">Nenhum dado encontrado.</td></tr>';
        }
    } catch (err) {
        const body = document.getElementById('leads-body');
        if (body) body.innerHTML = `<tr><td colspan="3" style="text-align:center; color:#ef4444">Erro: ${err.message}</td></tr>`;
    }
}

// CONVERSAS
async function renderConversas() {
    contentArea.innerHTML = `
        <div class="conversas-container">
            <aside class="chat-list" id="chat-list">
                <div style="padding:20px; text-align:center; color:#64748b">Buscando chats...</div>
            </aside>
            <section class="chat-window">
                <div class="chat-messages" id="chat-messages">
                    <div style="color:#64748b; text-align:center; margin-top:150px">
                        <i class="lucide-message-circle" style="font-size: 2rem; display: block; margin-bottom: 10px;"></i>
                        Clique em um contato para ler a conversa completa
                    </div>
                </div>
            </section>
        </div>
    `;
    fetchConversas();
}

async function fetchConversas() {
    try {
        const { data, error } = await supabase.from(TABLE_NAME).select('session_id, id').order('id', { ascending: false });
        if (error) throw error;
        const list = document.getElementById('chat-list');
        if (!list) return;

        if (data && data.length > 0) {
            const seen = new Set();
            const uniqueSessions = data.filter(item => {
                if (seen.has(item.session_id)) return false;
                seen.add(item.session_id);
                return true;
            });

            list.innerHTML = uniqueSessions.map(lead => `
                <div class="chat-item" id="chat-item-${lead.session_id}" data-session-id="${lead.session_id}" onclick="window.viewChat('${lead.session_id}')">
                    <div style="font-weight:600">${lead.session_id}</div>
                    <div style="color:#64748b; font-size:0.8rem;">Toque para ver histórico</div>
                </div>
            `).join('');
        } else {
             list.innerHTML = '<div style="padding:20px; text-align:center; color:#64748b">Sem conversas.</div>';
        }
    } catch (err) {
        const list = document.getElementById('chat-list');
        if (list) list.innerHTML = `<div style="padding:20px; text-align:center; color:#ef4444">Erro: ${err.message}</div>`;
    }
}

window.viewChat = (sessionId) => {
    document.querySelectorAll('.chat-item').forEach(el => el.classList.remove('active'));
    const activeItem = document.getElementById(`chat-item-${sessionId}`);
    if (activeItem) activeItem.classList.add('active');

    const messageContainer = document.getElementById('chat-messages');
    messageContainer.innerHTML = '<div style="padding:20px; text-align:center; color:#64748b">Carregando histórico completo...</div>';

    // Fetch ALL rows for this session_id up to a reasonable limit
    supabase.from(TABLE_NAME)
        .select('*')
        .eq('session_id', sessionId)
        .order('id', { ascending: true }) 
        .then(({ data, error }) => {
            if (error) {
                messageContainer.innerHTML = `<div style="color:#ef4444; text-align:center">Erro ao carregar: ${error.message}</div>`;
                return;
            }
            if (data && data.length > 0) {
                renderFullChatHistory(data, sessionId);
            } else {
                messageContainer.innerHTML = '<div style="color:#64748b; text-align:center">Nenhuma mensagem encontrada.</div>';
            }
        });
};

window.viewLeadConversation = (sessionId) => {
    const conversasNav = document.querySelector('[data-page="conversas"]');
    if (conversasNav) conversasNav.click();
    setTimeout(() => window.viewChat(sessionId), 200);
};

function renderFullChatHistory(rows, sessionId) {
    const container = document.getElementById('chat-messages');
    let allMessages = [];
    
    rows.forEach(row => {
        let content = row.message;
        try {
            if (typeof content === 'string') {
                content = JSON.parse(content);
            }
            if (Array.isArray(content)) {
                allMessages = allMessages.concat(content);
            } else if (content && typeof content === 'object') {
                allMessages.push(content);
            } else if (content) {
                allMessages.push({ text: content, role: 'unknown' });
            }
        } catch (e) {
            if (content) allMessages.push({ text: content, role: 'unknown' });
        }
    });

    if (allMessages.length === 0) {
        container.innerHTML = '<div style="color:#64748b; text-align:center; margin-top:20px">Histórico sem mensagens válidas.</div>';
        return;
    }

    container.innerHTML = allMessages.map(msg => {
        const role = (msg.role || msg.sender || msg.type || '').toLowerCase();
        const isIA = role.includes('assistant') || role.includes('ia') || role.includes('bot');
        const text = msg.content || msg.text || msg.message || msg.msg || (typeof msg === 'string' ? msg : JSON.stringify(msg));

        return `
            <div class="message ${isIA ? 'message-ia' : 'message-lead'}">
                <div class="message-label">${isIA ? '🤖 IA Assistente' : '👤 WhatsApp ('+ sessionId +')'}</div>
                <div class="message-text">${text}</div>
            </div>
        `;
    }).join('');
    
    container.scrollTop = container.scrollHeight;
}

// MODAL - NOVO LEAD
function setupModalListeners() {
    if (!openAddModalBtn) return;
    openAddModalBtn.onclick = () => addLeadModal.style.display = 'flex';
    closeAddModalBtn.onclick = () => addLeadModal.style.display = 'none';
    cancelAddModalBtn.onclick = () => addLeadModal.style.display = 'none';
    window.onclick = (e) => { if (e.target == addLeadModal) addLeadModal.style.display = 'none'; };

    addLeadForm.onsubmit = async (e) => {
        e.preventDefault();
        const phone = document.getElementById('lead-phone').value;
        const submitBtn = addLeadForm.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Gravando...';
        try {
            const { error } = await supabase.from(TABLE_NAME).insert([{ session_id: phone, message: [] }]); 
            if (error) throw error;
            addLeadModal.style.display = 'none';
            addLeadForm.reset();
            if (document.querySelector('.nav-item.active').getAttribute('data-page') === 'leads') {
                renderLeads();
            }
            alert('Lead cadastrado!');
        } catch (error) {
            alert('Erro: ' + error.message);
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Salvar Lead';
        }
    };
}

init();
