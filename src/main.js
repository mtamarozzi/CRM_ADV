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
const themeToggleBtn = document.getElementById('theme-toggle-btn');

// DOM Elements - User Info
const userAvatar = document.getElementById('user-avatar');
const userNameDisplay = document.getElementById('user-name-display');

// REFRESH BUTTON
const refreshBtn = document.getElementById('refresh-dashboard-btn');

// Pages Routing
const pages = {
    dashboard: renderDashboard,
    leads: renderLeads,
    conversas: renderConversas,
    conversao: renderConversao,
    tarefas: renderTarefas
};

const TABLE_NAME = 'n8n_chat_histories'; 
const COBRANCA_TABLE = 'cobranca'; 
const TAREFAS_TABLE = 'tarefas';

window.currentChatSession = null;
window.chatSubscription = null;

async function init() {
    console.log("🚀 CRM FVC Initializing...");
    checkUser();
    setupNavigation();
    setupRefreshListener();
    setupThemeToggle();
    setupRealtime();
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
                leads: 'Gestão de Leads',
                conversas: 'Conversas Ativas',
                conversao: 'Gestão de Conversão',
                tarefas: 'Minhas Tarefas'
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
        const { data: contactsData, error: contactsError } = await supabase.from(TABLE_NAME).select('session_id');
        if (!contactsError) {
            const uniqueContacts = [...new Set((contactsData || []).map(d => d.session_id))].length;
            if (document.getElementById('dash-contacts-count')) {
                document.getElementById('dash-contacts-count').textContent = uniqueContacts;
            }
        }

        // 2. Daily Conversations (Messages today)
        const { count: dailyCount, error: dailyError } = await supabase
            .from(TABLE_NAME)
            .select('*', { count: 'exact', head: true })
            .gte('created_at', startOfToday);
            
        if (dailyError) {
            console.warn("Daily count error:", dailyError.message);
            if (document.getElementById('dash-daily-count')) document.getElementById('dash-daily-count').textContent = 'N/A';
        } else {
            if (document.getElementById('dash-daily-count')) {
                document.getElementById('dash-daily-count').textContent = dailyCount || 0;
            }
        }

        // 3. Monthly Conversations (Messages this month)
        const { count: monthlyCount, error: monthlyError } = await supabase
            .from(TABLE_NAME)
            .select('*', { count: 'exact', head: true })
            .gte('created_at', startOfMonth);
            
        if (monthlyError) {
            console.warn("Monthly count error:", monthlyError.message);
            if (document.getElementById('dash-monthly-count')) document.getElementById('dash-monthly-count').textContent = 'N/A';
        } else {
            if (document.getElementById('dash-monthly-count')) {
                document.getElementById('dash-monthly-count').textContent = monthlyCount || 0;
            }
        }
        
        // 4. Total Messages
        const { count: totalCount, error: totalError } = await supabase
            .from(TABLE_NAME)
            .select('*', { count: 'exact', head: true });

        if (totalError) {
            console.warn("Total count error:", totalError.message);
            if (document.getElementById('dash-total-messages')) document.getElementById('dash-total-messages').textContent = 'N/A';
        } else {
            if (document.getElementById('dash-total-messages')) {
                document.getElementById('dash-total-messages').textContent = totalCount || 0;
            }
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
                    <button class="icon-btn" onclick="fetchLeads()" style="margin-right:10px" title="Atualizar Lista">🔄</button>
                    <button class="icon-btn" onclick="window.exportToCSV()" title="Baixar contatos no formato CSV">📥 Exportar CSV</button>
                </div>
            </div>
            <table>
                <thead>
                    <tr>
                        <th>WhatsApp (session_id)</th>
                        <th>Status</th>
                        <th>Data/Hora</th>
                        <th>Ações</th>
                    </tr>
                </thead>
                <tbody id="leads-body">
                    <tr><td colspan="4" style="text-align:center">Carregando dados...</td></tr>
                </tbody>
            </table>
        </div>
    `;
    fetchLeads();
}

async function fetchLeads() {
    try {
        const [mflowRes, cobrancaRes] = await Promise.all([
            supabase.from(TABLE_NAME).select('session_id, created_at').order('id', { ascending: false }),
            supabase.from(COBRANCA_TABLE).select('*')
        ]);
        if (mflowRes.error) throw mflowRes.error;
        const data = mflowRes.data;

        const cobrancaSet = new Set((cobrancaRes.data || []).flatMap(r => {
            const numbers = [r.session_id, r.whatsapp, r.telefone].filter(Boolean);
            return numbers.map(n => String(n).replace(/\D/g, '').slice(-8));
        }));

        const body = document.getElementById('leads-body');
        if (!body) return;

        if (data && data.length > 0) {
            const latestDate = {};
            data.forEach(l => {
                if (!latestDate[l.session_id] && l.created_at) latestDate[l.session_id] = l.created_at;
            });
            const uniqueLeads = [...new Set(data.map(l => l.session_id))];
            body.innerHTML = uniqueLeads.map(sid => {
                const sidDigits = String(sid).replace(/\D/g, '').slice(-8);
                const inCobranca = sidDigits ? cobrancaSet.has(sidDigits) : false;

                let iaResumoIcon = '';
                if (inCobranca) {
                    const cLead = cobrancaRes.data.find(r => {
                        const n = [r.session_id, r.whatsapp, r.telefone].filter(Boolean);
                        return n.some(x => String(x).replace(/\D/g, '').slice(-8) === sidDigits);
                    });
                    if (cLead && cLead.resumo_ia) {
                        iaResumoIcon = `<div title="${cLead.resumo_ia.replace(/"/g, '&quot;')}" style="cursor:help; display:inline-flex; align-items:center; color:#8b5cf6; font-size:0.85rem; margin-top:4px;"><i class="lucide-bot" style="margin-right:4px;"></i> IA Perfil</div>`;
                    }
                }

                const badgeClass = inCobranca ? 'badge-conversao' : 'badge-lead';
                const badgeText = inCobranca ? 'Negociação' : 'Ativo';
                const dateStr = latestDate[sid]
                    ? new Date(latestDate[sid]).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' })
                    : '—';
                return `
                <tr>
                    <td>
                        <div style="font-weight: 600;">${sid || 'N/A'}</div>
                        ${iaResumoIcon}
                    </td>
                    <td><span class="badge ${badgeClass}">${badgeText}</span></td>
                    <td style="font-size:0.82rem; color:var(--text-muted, #64748b); white-space:nowrap;">${dateStr}</td>
                    <td><button class="icon-btn" onclick="window.viewLeadConversation('${sid}')">Abrir Conversa</button></td>
                </tr>
            `}).join('');
        } else {
            body.innerHTML = '<tr><td colspan="4" style="text-align:center">Nenhum dado encontrado.</td></tr>';
        }
    } catch (err) {
        const body = document.getElementById('leads-body');
        if (body) body.innerHTML = `<tr><td colspan="4" style="text-align:center; color:#ef4444">Erro: ${err.message}</td></tr>`;
    }
}

window.exportToCSV = async () => {
    try {
        const btn = document.querySelector('button[onclick="window.exportToCSV()"]');
        const oldText = btn.textContent;
        btn.textContent = 'Gerando...';

        const [mflowRes, cobrancaRes] = await Promise.all([
            supabase.from(TABLE_NAME).select('session_id').order('id', { ascending: false }),
            supabase.from(COBRANCA_TABLE).select('*')
        ]);
        if (mflowRes.error) throw mflowRes.error;
        const data = mflowRes.data;
        if (!data || data.length === 0) {
            alert("Não existem leads para exportar.");
            btn.textContent = oldText;
            return;
        }

        const cobrancaSet = new Set((cobrancaRes.data || []).flatMap(r => {
            const numbers = [r.session_id, r.whatsapp, r.telefone].filter(Boolean);
            return numbers.map(n => String(n).replace(/\\D/g, '').slice(-8));
        }));

        const uniqueLeads = [...new Set(data.map(l => l.session_id))];
        
        // Montar CSV
        let csvContent = "Telefone,Status,Data Exportado\n";
        const todayStr = new Date().toLocaleDateString('pt-BR');

        uniqueLeads.forEach(sid => {
            const sidDigits = String(sid).replace(/\D/g, '').slice(-8);
            const isEmNegociacao = sidDigits ? cobrancaSet.has(sidDigits) : false;
            const statusStr = isEmNegociacao ? 'Em Negociação' : 'Ativo';
            
            // Format to ensure Excel renders correctly without stripping zeros
            csvContent += `="+"${sid}","${statusStr}","${todayStr}"\n`;
        });
        
        // Bom para caracteres acentuados (UTF-8) no Excel:
        const blob = new Blob(["\ufeff", csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        const timeStr = new Date().toLocaleTimeString('pt-BR').replace(/:/g, 'h').substring(0, 5);
        link.setAttribute("download", `Leads_CRM_${new Date().toISOString().split('T')[0]}_${timeStr}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        btn.textContent = oldText;
    } catch (err) {
        alert("Erro ao exportar CSV: " + err.message);
    }
};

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
        const [mflowRes, cobrancaRes] = await Promise.all([
            supabase.from(TABLE_NAME).select('session_id, id').order('id', { ascending: false }),
            supabase.from(COBRANCA_TABLE).select('*')
        ]);
        if (mflowRes.error) throw mflowRes.error;
        const data = mflowRes.data;
        
        const cobrancaSet = new Set((cobrancaRes.data || []).flatMap(r => {
            const numbers = [r.session_id, r.whatsapp, r.telefone].filter(Boolean);
            return numbers.map(n => String(n).replace(/\\D/g, '').slice(-8));
        }));

        const list = document.getElementById('chat-list');
        if (!list) return;

        if (data && data.length > 0) {
            const seen = new Set();
            const uniqueSessions = data.filter(item => {
                if (seen.has(item.session_id)) return false;
                seen.add(item.session_id);
                return true;
            });

            list.innerHTML = uniqueSessions.map(lead => {
                const sidDigits = String(lead.session_id).replace(/\\D/g, '').slice(-8);
                const inCobranca = sidDigits ? cobrancaSet.has(sidDigits) : false;
                const tagHtml = inCobranca ? '<span class="badge badge-conversao" style="font-size:0.6rem; margin-left:8px; padding:2px 6px;">Negociação</span>' : '';
                return `
                <div class="chat-item" id="chat-item-${lead.session_id}" data-session-id="${lead.session_id}" onclick="window.viewChat('${lead.session_id}')">
                    <div style="font-weight:600; display:flex; align-items:center; flex-wrap:wrap;">${lead.session_id} ${tagHtml}</div>
                    <div style="color:#64748b; font-size:0.8rem; margin-top:4px;">Toque para ver histórico</div>
                </div>
            `}).join('');
        } else {
             list.innerHTML = '<div style="padding:20px; text-align:center; color:#64748b">Sem conversas.</div>';
        }
    } catch (err) {
        const list = document.getElementById('chat-list');
        if (list) list.innerHTML = `<div style="padding:20px; text-align:center; color:#ef4444">Erro: ${err.message}</div>`;
    }
}

window.viewChat = (sessionId) => {
    window.currentChatSession = sessionId;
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
        const rowDate = row.created_at
            ? new Date(row.created_at).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' })
            : null;
        try {
            if (typeof content === 'string') {
                content = JSON.parse(content);
            }
            if (Array.isArray(content)) {
                allMessages = allMessages.concat(content.map(m => ({ ...m, _rowDate: rowDate })));
            } else if (content && typeof content === 'object') {
                allMessages.push({ ...content, _rowDate: rowDate });
            } else if (content) {
                allMessages.push({ text: content, role: 'unknown', _rowDate: rowDate });
            }
        } catch (e) {
            if (content) allMessages.push({ text: content, role: 'unknown', _rowDate: rowDate });
        }
    });

    if (allMessages.length === 0) {
        container.innerHTML = '<div style="color:#64748b; text-align:center; margin-top:20px">Histórico sem mensagens válidas.</div>';
        return;
    }

    container.innerHTML = allMessages.map(msg => {
        const role = (msg.role || msg.sender || msg.type || '').toLowerCase();
        const isIA = role.includes('assistant') || role.includes('ia') || role.includes('bot') || role.includes('ai');
        const text = msg.content || msg.text || msg.message || msg.msg || (typeof msg === 'string' ? msg : JSON.stringify(msg));
        const dateHtml = msg._rowDate ? `<div class="message-time">${msg._rowDate}</div>` : '';

        return `
            <div class="message ${isIA ? 'message-ia' : 'message-lead'}">
                <div class="message-label">${isIA ? '🤖 IA Assistente' : '👤 WhatsApp ('+ sessionId +')'}</div>
                <div class="message-text">${text}</div>
                ${dateHtml}
            </div>
        `;
    }).join('');
    
    container.scrollTop = container.scrollHeight;
}

// REALTIME SETUP
function setupRealtime() {
    if (window.chatSubscription) return; // evita multisubscribe

    window.chatSubscription = supabase.channel('mensagens_novas')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: TABLE_NAME }, payload => {
            const newRow = payload.new;
            console.log("🔔 Realtime Nova mensagem recebida de", newRow.session_id);
            
            // 1. Atualiza o chat aberto, se for do mesmo lead
            if (window.currentChatSession === newRow.session_id) {
                appendChatMessage(newRow);
            }
            
            // 2. Atualiza a lista lateral se a aba Conversas estiver aberta
            const conversasContainer = document.querySelector('.conversas-container');
            if (conversasContainer) {
                // Ao invés de redesenhar tudo, idealmente você moveria o lead pro topo
                // Mas por simplicidade, podemos chamar fetchConversas:
                fetchConversas();
            }
            
            // 3. Atualiza a tela de Dashboard se ela estiver renderizada
            const dashDiv = document.getElementById('dash-totals-mflow');
            if (dashDiv && typeof fetchDashboardData === 'function') {
                fetchDashboardData();
            }
        })
        .subscribe();
}

function appendChatMessage(row) {
    const container = document.getElementById('chat-messages');
    if (!container) return;

    let content = row.message;
    let msgsToAppend = [];
    try {
        if (typeof content === 'string') content = JSON.parse(content);
        if (Array.isArray(content)) msgsToAppend = content;
        else if (content && typeof content === 'object') msgsToAppend.push(content);
        else if (content) msgsToAppend.push({ text: content, role: 'unknown' });
    } catch(e) {
        if (content) msgsToAppend.push({ text: content, role: 'unknown' });
    }

    const rowDate = row.created_at
        ? new Date(row.created_at).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' })
        : null;
    const htmlToAppend = msgsToAppend.map(msg => {
        const role = (msg.role || msg.sender || msg.type || '').toLowerCase();
        const isIA = role.includes('assistant') || role.includes('ia') || role.includes('bot') || role.includes('ai');
        const text = msg.content || msg.text || msg.message || msg.msg || (typeof msg === 'string' ? msg : JSON.stringify(msg));
        const dateHtml = rowDate ? `<div class="message-time">${rowDate}</div>` : '';

        return `
            <div class="message ${isIA ? 'message-ia' : 'message-lead'}">
                <div class="message-label">${isIA ? '🤖 IA Assistente' : '👤 WhatsApp ('+ window.currentChatSession +')'}</div>
                <div class="message-text">${text}</div>
                ${dateHtml}
            </div>
        `;
    }).join('');

    container.insertAdjacentHTML('beforeend', htmlToAppend);
    container.scrollTop = container.scrollHeight;
}


// CONVERSÃO (Kanban)
async function renderConversao() {
    contentArea.innerHTML = `
        <div class="data-table-container" style="background:transparent; box-shadow:none;">
            <div class="table-header" style="background:white; border-radius: var(--radius-md) var(--radius-md) 0 0; margin-bottom:20px;">
                <h2>Agrupamento de Negociações</h2>
                <div class="table-actions">
                    <button class="icon-btn" onclick="renderConversao()"><i class="lucide-refresh-cw"></i></button>
                </div>
            </div>
            <div class="kanban-board" id="kanban-board">
                <div style="text-align:center; width:100%; color:#64748b;">Carregando Kanban...</div>
            </div>
        </div>
    `;
    fetchConversao();
}

async function fetchConversao() {
    try {
        const { data, error } = await supabase.from(COBRANCA_TABLE).select('*').order('created_at', { ascending: false });
        if (error) throw error;
        const board = document.getElementById('kanban-board');
        if (!board) return;

        console.log("Cobranca Data:", data);

        if (data && data.length > 0) {
            const columnGerado = data.filter(d => !d.Pago);
            const columnPago = data.filter(d => d.Pago === true);

            board.innerHTML = `
                <div class="kanban-column">
                    <div class="kanban-header">
                        <span>Aguardando Pagamento</span>
                        <span class="badge" style="background:#e2e8f0; color:#475569">${columnGerado.length}</span>
                    </div>
                    <div class="kanban-cards">
                        ${columnGerado.map(renderKanbanCard).join('') || '<div style="text-align:center; color:#94a3b8; font-size:0.85rem; padding:20px;">Sem cartões</div>'}
                    </div>
                </div>
                <div class="kanban-column">
                    <div class="kanban-header">
                        <span>Pagamento Confirmado (Pago)</span>
                        <span class="badge" style="background:#dcfce7; color:#166534">${columnPago.length}</span>
                    </div>
                    <div class="kanban-cards">
                        ${columnPago.map(renderKanbanCard).join('') || '<div style="text-align:center; color:#94a3b8; font-size:0.85rem; padding:20px;">Sem cartões</div>'}
                    </div>
                </div>
            `;
        } else {
            board.innerHTML = '<div style="padding:20px; text-align:center; width:100%; color:#64748b">Nenhuma negociação encontrada na tabela cobranca.</div>';
        }
    } catch (err) {
        const board = document.getElementById('kanban-board');
        if (board) board.innerHTML = `<div style="padding:20px; text-align:center; width:100%; color:#ef4444">Erro ao carregar tabela cobranca: ${err.message}</div>`;
    }
}

function renderKanbanCard(lead) {
    const nome = lead.nome || lead.session_id || 'Lead sem nome';
    const email = lead.email || '';
    const whatsapp = lead.whatsapp || lead.session_id || 'N/A';
    const cpf = lead.cpf || '';
    const dataCriacao = lead.created_at ? new Date(lead.created_at).toLocaleDateString('pt-BR') : '';
    const resumoIA = lead.resumo_ia || '';
    
    return `
        <div class="kanban-card">
            <div class="k-card-title">${nome}</div>
            <div class="k-card-info">
                <div><i class="lucide-phone" style="font-size:0.8rem"></i> ${whatsapp}</div>
                ${email ? `<div style="margin-top:4px"><i class="lucide-mail" style="font-size:0.8rem"></i> ${email}</div>` : ''}
                ${cpf ? `<div style="margin-top:4px"><i class="lucide-file-text" style="font-size:0.8rem"></i> CPF: ${cpf}</div>` : ''}
                ${dataCriacao ? `<div style="margin-top:4px"><i class="lucide-calendar" style="font-size:0.8rem"></i> Inserido: ${dataCriacao}</div>` : ''}
            </div>
            ${resumoIA ? `
            <div class="ia-summary" style="margin-top:10px; padding:8px; background:var(--bg-light); border-left:3px solid #8b5cf6; font-size:0.8rem; color:var(--text-light); border-radius:4px;">
                <strong style="color:#8b5cf6;"><i class="lucide-bot" style="font-size:0.8rem; margin-right:4px;"></i>Resumo da IA:</strong><br/>
                ${resumoIA.replace(/\n/g, '<br/>')}
            </div>` : ''}
            <div class="k-card-actions">
                <button class="icon-btn" title="Abrir Conversa" onclick="window.viewLeadConversation('${lead.session_id}')"><i class="lucide-message-square" style="font-size:1rem"></i></button>
            </div>
        </div>
    `;
}

// THEME (DARK MODE)
function setupThemeToggle() {
    // Check saved theme or system preference
    const savedTheme = localStorage.getItem('theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    
    if (savedTheme === 'dark' || (!savedTheme && prefersDark)) {
        document.body.setAttribute('data-theme', 'dark');
        updateThemeIcon('dark');
    }

    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', () => {
            const currentTheme = document.body.getAttribute('data-theme');
            const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
            
            document.body.setAttribute('data-theme', newTheme);
            localStorage.setItem('theme', newTheme);
            updateThemeIcon(newTheme);
        });
    }
}

function updateThemeIcon(theme) {
    if (!themeToggleBtn) return;
    if (theme === 'dark') {
        themeToggleBtn.textContent = '☀️';
    } else {
        themeToggleBtn.textContent = '🌒';
    }
}

// TAREFAS
async function renderTarefas() {
    contentArea.innerHTML = `
        <div style="margin-bottom: 20px; display: flex; gap: 10px;">
            <input type="text" id="nova-tarefa-desc" placeholder="O que precisa ser feito?" style="flex: 1; padding: 10px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-main); color: var(--text-main);">
            <input type="date" id="nova-tarefa-data" style="padding: 10px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-main); color: var(--text-main);">
            <button class="btn-primary" onclick="window.addTarefa()">Adicionar</button>
        </div>
        <div class="data-table-container">
            <table style="width: 100%; border-collapse: collapse;">
                <thead class="table-header">
                    <tr>
                        <th style="padding: 15px; text-align: left;">Status</th>
                        <th style="padding: 15px; text-align: left;">Descrição</th>
                        <th style="padding: 15px; text-align: left;">Vencimento</th>
                        <th style="padding: 15px; text-align: left;">Ações</th>
                    </tr>
                </thead>
                <tbody id="tarefas-body">
                    <tr><td colspan="4" style="text-align:center; padding: 20px;">Buscando tarefas... (Crie a tabela no Supabase primeiro)</td></tr>
                </tbody>
            </table>
        </div>
    `;
    fetchTarefas();
}

async function fetchTarefas() {
    try {
        const { data, error } = await supabase.from(TAREFAS_TABLE).select('*').order('created_at', { ascending: false });
        // if table does not exist it throws error, handled nicely below
        if (error) throw error;
        
        const body = document.getElementById('tarefas-body');
        if (!body) return;

        if (data && data.length > 0) {
            body.innerHTML = data.map(t => {
                const isDone = t.status === 'concluida';
                const styleCheck = isDone ? 'text-decoration: line-through; opacity: 0.6;' : '';
                const btnHtml = isDone 
                    ? `<button class="icon-btn" onclick="window.toggleTarefa('${t.id}', 'pendente')" title="Reabrir">✅</button>` 
                    : `<button class="icon-btn" onclick="window.toggleTarefa('${t.id}', 'concluida')" title="Concluir">⬜</button>`;

                return `
                <tr style="${styleCheck}">
                    <td style="width: 50px; text-align: center;">${btnHtml}</td>
                    <td>${t.descricao || 'Sem descrição'}</td>
                    <td>${t.data_limite ? new Date(t.data_limite).toLocaleDateString('pt-BR') : '-'}</td>
                    <td><button class="icon-btn" onclick="window.deleteTarefa('${t.id}')" style="color: #ef4444;">🗑️</button></td>
                </tr>
            `}).join('');
        } else {
            body.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 20px;">Nenhuma tarefa encontrada.</td></tr>';
        }
    } catch (err) {
        const body = document.getElementById('tarefas-body');
        if (body) body.innerHTML = `<tr><td colspan="4" style="text-align:center; color:#ef4444; padding: 20px;">Erro (Crie a tabela 'tarefas' no Supabase): ${err.message}</td></tr>`;
    }
}

window.addTarefa = async () => {
    const desc = document.getElementById('nova-tarefa-desc').value;
    const data = document.getElementById('nova-tarefa-data').value;
    if (!desc.trim()) return alert("Digite a descrição da tarefa!");
    
    try {
        const payload = { descricao: desc, status: 'pendente' };
        if (data) payload.data_limite = data;
        
        const { error } = await supabase.from(TAREFAS_TABLE).insert([payload]);
        if (error) throw error;
        
        document.getElementById('nova-tarefa-desc').value = '';
        document.getElementById('nova-tarefa-data').value = '';
        fetchTarefas();
    } catch (e) {
        alert("Erro ao adicionar tarefa: " + e.message);
    }
};

window.toggleTarefa = async (id, newStatus) => {
    try {
        const { error } = await supabase.from(TAREFAS_TABLE).update({ status: newStatus }).eq('id', id);
        if (error) throw error;
        fetchTarefas();
    } catch (e) {
        alert("Erro ao atualizar tarefa: " + e.message);
    }
};

window.deleteTarefa = async (id) => {
    if(!confirm("Tem certeza que deseja excluir esta tarefa?")) return;
    try {
        const { error } = await supabase.from(TAREFAS_TABLE).delete().eq('id', id);
        if (error) throw error;
        fetchTarefas();
    } catch (e) {
        alert("Erro ao remover tarefa: " + e.message);
    }
};

// REFRESH LISTENER
function setupRefreshListener() {
    if (!refreshBtn) return;
    refreshBtn.addEventListener('click', () => {
        const icon = refreshBtn.querySelector('i');
        if (icon) icon.classList.add('spin');
        
        const activePage = document.querySelector('.nav-item.active');
        if (activePage) {
            const page = activePage.getAttribute('data-page');
            if (pages[page]) pages[page]();
        }
        
        setTimeout(() => {
            if (icon) icon.classList.remove('spin');
        }, 800);
    });
}

init();
