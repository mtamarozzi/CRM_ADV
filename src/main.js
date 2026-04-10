// main.js - CRM FVC Logic
import { supabase } from './supabase.js';

function escapeHtml(str) {
    if (typeof str !== 'string') return String(str ?? '');
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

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

// SEARCH BAR LOGIC
const searchInput = document.querySelector('.search-bar input');

if (searchInput) {
    searchInput.addEventListener('input', (e) => {
        const query = e.target.value.trim().toLowerCase();
        
        // Filtro Leads
        const leadsRows = document.querySelectorAll('#leads-body tr');
        leadsRows.forEach(row => {
            if (row.children.length > 1) { 
                const text = row.textContent.toLowerCase();
                row.style.display = text.includes(query) ? '' : 'none';
            }
        });

        // Filtro Conversas
        const chatItems = document.querySelectorAll('.chat-item');
        chatItems.forEach(item => {
            const text = item.textContent.toLowerCase();
            item.style.display = text.includes(query) ? '' : 'none';
        });

        // Filtro Tarefas
        const tarefasRows = document.querySelectorAll('#tarefas-body tr');
        tarefasRows.forEach(row => {
            if (row.children.length > 1) {
                const text = row.textContent.toLowerCase();
                row.style.display = text.includes(query) ? '' : 'none';
            }
        });
        
        // Filtro Conversão (Kanban)
        const kanbanCards = document.querySelectorAll('.kanban-card');
        kanbanCards.forEach(card => {
            const text = card.textContent.toLowerCase();
            card.style.display = text.includes(query) ? '' : 'none';
        });
    });
}

// Pages Routing
const pages = {
    dashboard: renderDashboard,
    leads: renderLeads,
    conversas: renderConversas,
    livechat: renderLiveChat,
    conversao: renderConversao,
    tarefas: renderTarefas,
    calendario: renderCalendario
};

const TABLE_NAME = 'n8n_chat_histories';
const COBRANCA_TABLE = 'cobranca';

const WHATSAPP_TEMPLATES = [
    { id: 'retomar_contato', name: 'Retomar Contato', body: 'Olá, {{customer_name}}! Passando para dar continuidade ao seu atendimento. Posso te ajudar agora?' },
    { id: 'envio_proposta', name: 'Envio de Proposta', body: 'Olá, {{customer_name}}! Preparamos condições especiais para regularizar sua situação. Posso te enviar os detalhes?' },
    { id: 'lembrete_retorno', name: 'Lembrete de Retorno', body: 'Olá, {{customer_name}}! Conforme combinado, estou passando para te apresentar nossos serviços. Tem um minutinho?' }
];
let _pendingTemplate = null;
const TAREFAS_TABLE = 'tarefas';
const REMINDERS_TABLE = 'crm_reminders';

window.currentChatSession = null;
window.chatSubscription = null;

async function init() {
    console.log("🚀 CRM FVC Initializing...");
    checkUser();
    setupNavigation();
    setupThemeToggle();
    setupRealtime();
    setupMobileMenu();
    startAlarms(); // Liga os avisos em tempo real
    // Initialize Lucide icons on start
    refreshIcons();
}

function setupMobileMenu() {
    const menuBtn = document.getElementById('mobile-menu-btn');
    const sidebar = document.querySelector('.sidebar');
    if (menuBtn && sidebar) {
        menuBtn.addEventListener('click', () => {
            sidebar.classList.toggle('open');
        });
        
        // Close sidebar when clicking a nav item on mobile
        navItems.forEach(item => {
            item.addEventListener('click', () => {
                if (window.innerWidth <= 1024) {
                    sidebar.classList.remove('open');
                }
            });
        });
    }
}

// Helper to refresh icons globally
function refreshIcons() {
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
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
                livechat: 'Chat Widget',
                conversao: 'Gestão de Conversão',
                tarefas: 'Minhas Tarefas',
                calendario: 'Calendário de Lembretes'
            };
            pageTitle.textContent = titles[page];
            
            // Clear search when changing tabs
            if (searchInput) {
                searchInput.value = '';
            }
            
            // Limpa polling do dashboard ao sair da aba
            if (window._dashPollInterval) {
                clearInterval(window._dashPollInterval);
                window._dashPollInterval = null;
            }

            // Add transition effect
            contentArea.style.opacity = '0';
            contentArea.style.transform = 'translateY(10px)';
            
            setTimeout(() => {
                if (pages[page]) pages[page]();
                contentArea.style.opacity = '1';
                contentArea.style.transform = 'translateY(0)';
            }, 150);
        });
    });
}

// DASHBOARD
function renderDashboard() {
    const _today = new Date();
    const _start = new Date(2026, 2, 15);
    const _pad = n => n.toString().padStart(2, '0');
    const _fmt = d => `${_pad(d.getDate())}/${_pad(d.getMonth() + 1)}`;
    const _chartRangeLabel = `${_fmt(_start)} – ${_fmt(_today)}`;
    contentArea.innerHTML = `
        <div class="dashboard-grid">
            <div class="stat-card stat-card-compact">
                <div class="stat-header"><span>Leads em Negociação</span><i data-lucide="user-check"></i></div>
                <div class="stat-value" id="dash-contacts-count">...</div>
                <div class="stat-footer trend-up"><span>Total na aba Conversão</span></div>
            </div>
            <div class="stat-card stat-card-compact">
                <div class="stat-header"><span>Mensagens (24h)</span><i data-lucide="send"></i></div>
                <div class="stat-value" id="dash-daily-count">...</div>
                <div class="stat-footer trend-up" id="dash-daily-footer"><span>Hoje</span></div>
            </div>
            <div class="stat-card stat-card-compact">
                <div class="stat-header"><span>Mensagens (30d)</span><i data-lucide="calendar"></i></div>
                <div class="stat-value" id="dash-monthly-count">...</div>
                <div class="stat-footer trend-up" id="dash-monthly-footer"><span>Mês atual</span></div>
            </div>
            <div class="stat-card stat-card-compact">
                <div class="stat-header"><span>Volume Total</span><i data-lucide="message-circle"></i></div>
                <div class="stat-value" id="dash-total-messages">...</div>
                <div class="stat-footer trend-up"><span>Histórico acumulado</span></div>
            </div>
            <div class="stat-card stat-card-compact">
                <div class="stat-header"><span>Chat Widget</span><i data-lucide="globe"></i></div>
                <div class="stat-value" id="dash-widget-count">...</div>
                <div class="stat-footer trend-up"><span>Conversas ativas no site</span></div>
            </div>
        </div>
        <div class="dashboard-charts-row" style="margin-top: 24px; display: grid; grid-template-columns: 2fr 1fr; gap: 24px;">
            <div class="stat-card" style="flex-direction: column;">
                <div class="stat-header" style="overflow: hidden;"><span style="font-size: 0.82rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 1;">Atividade: ${_chartRangeLabel}</span><i data-lucide="trending-up" style="flex-shrink: 0; margin-left: 6px;"></i></div>
                <div style="position: relative; width: 100%; flex: 1;"><canvas id="messages-chart" height="200"></canvas></div>
            </div>
            <div class="stat-card">
                <div class="stat-header"><span>Distribuição de Leads</span><i data-lucide="pie-chart"></i></div>
                <div style="position:relative; height:220px; width:100%; overflow:hidden;">
                    <canvas id="leads-pie-chart"></canvas>
                </div>
            </div>
        </div>
        <div class="ai-metrics-section">
            <div class="ai-metrics-header">
                <h2>Performance da IA</h2>
                <span class="ai-period-badge">Últimos 30 dias</span>
            </div>
            <div class="ai-metrics-grid">
                <div class="ai-metric-card">
                    <i data-lucide="trending-up" class="ai-metric-icon"></i>
                    <div class="ai-metric-value" id="ai-taxa-conversao">...</div>
                    <div class="ai-metric-label">Taxa de Conversão</div>
                    <div class="ai-metric-sublabel">Leads → Pagamentos (30d)</div>
                </div>
                <div class="ai-metric-card">
                    <i data-lucide="bot" class="ai-metric-icon"></i>
                    <div class="ai-metric-value" id="ai-taxa-resolucao">...</div>
                    <div class="ai-metric-label">Resolução da IA</div>
                    <div class="ai-metric-sublabel">Resolvidas pela IA (30d)</div>
                </div>
                <div class="ai-metric-card">
                    <i data-lucide="clock" class="ai-metric-icon"></i>
                    <div class="ai-metric-value" id="ai-horario-pico">...</div>
                    <div class="ai-metric-label">Horário de Pico</div>
                    <div class="ai-metric-sublabel">Pico de conversas (30d)</div>
                </div>
                <div class="ai-metric-card">
                    <i data-lucide="timer" class="ai-metric-icon"></i>
                    <div class="ai-metric-value" id="ai-tempo-medio">...</div>
                    <div class="ai-metric-label">Tempo Médio</div>
                    <div class="ai-metric-sublabel">Duração por conversa (30d)</div>
                </div>
            </div>
        </div>
    `;
    updateDashCounts();
    renderDashboardCharts();
    updateAIPerformanceMetrics();
    refreshIcons();

    // Polling: atualiza contadores a cada 30s enquanto dashboard visível
    if (window._dashPollInterval) clearInterval(window._dashPollInterval);
    window._dashPollInterval = setInterval(() => {
        if (document.getElementById('dash-daily-count')) {
            updateDashCounts();
        } else {
            clearInterval(window._dashPollInterval);
            window._dashPollInterval = null;
        }
    }, 30000);
}

async function updateDashCounts() {
    try {
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

        // 1. Leads em Negociação (Total unique in COBRANCA_TABLE)
        const { count, error: contactsError } = await supabase.from(COBRANCA_TABLE).select('*', { count: 'exact', head: true });
        if (!contactsError) {
            if (document.getElementById('dash-contacts-count')) {
                document.getElementById('dash-contacts-count').textContent = count || 0;
            }
        }

        // 2. Daily Conversations (Messages today - WhatsApp only)
        const { count: dailyCount, error: dailyError } = await supabase
            .from(TABLE_NAME)
            .select('*', { count: 'exact', head: true })
            .gte('created_at', startOfToday)
            .not('session_id', 'like', 'chat_web_%');
            
        if (dailyError) {
            console.warn("Daily count error:", dailyError.message);
            if (document.getElementById('dash-daily-count')) document.getElementById('dash-daily-count').textContent = 'N/A';
        } else {
            if (document.getElementById('dash-daily-count')) {
                document.getElementById('dash-daily-count').textContent = dailyCount || 0;
            }
        }

        // 3. Monthly Conversations (Messages this month - WhatsApp only)
        const { count: monthlyCount, error: monthlyError } = await supabase
            .from(TABLE_NAME)
            .select('*', { count: 'exact', head: true })
            .gte('created_at', startOfMonth)
            .not('session_id', 'like', 'chat_web_%');
            
        if (monthlyError) {
            console.warn("Monthly count error:", monthlyError.message);
            if (document.getElementById('dash-monthly-count')) document.getElementById('dash-monthly-count').textContent = 'N/A';
        } else {
            if (document.getElementById('dash-monthly-count')) {
                document.getElementById('dash-monthly-count').textContent = monthlyCount || 0;
            }
        }
        
        // 4. Total Messages (WhatsApp only)
        const { count: totalCount, error: totalError } = await supabase
            .from(TABLE_NAME)
            .select('*', { count: 'exact', head: true })
            .not('session_id', 'like', 'chat_web_%');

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

    // 5. Chat Widget conversations (active)
    try {
        const { count: widgetCount, error: widgetError } = await supabase
            .from('chat_conversations')
            .select('*', { count: 'exact', head: true })
            .neq('status', 'resolved');
        if (!widgetError && document.getElementById('dash-widget-count')) {
            document.getElementById('dash-widget-count').textContent = widgetCount || 0;
        }
    } catch (e) {
        console.warn('Widget count error:', e);
        if (document.getElementById('dash-widget-count')) document.getElementById('dash-widget-count').textContent = '0';
    }
}

async function renderDashboardCharts() {
    const ctx = document.getElementById('messages-chart');
    const pieCtx = document.getElementById('leads-pie-chart');
    if (!ctx || !pieCtx) return;

    try {
        // Destroy existing charts if any to avoid overlapping
        if (window.msgChart) window.msgChart.destroy();
        if (window.leadChart) window.leadChart.destroy();

        // Prepare labels and date range for EXACT range: 15/03/2026 to 24/03/2026
        const daysOfWeek = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
        const chartDays = [];
        const startDay = new Date(2026, 2, 15); // March 15
        const endDay = new Date(); // Today
        
        let tempDate = new Date(startDay);
        while (tempDate <= endDay) {
            const dateStr = tempDate.toISOString().split('T')[0];
            chartDays.push({
                date: dateStr,
                label: `${tempDate.getDate()}/${(tempDate.getMonth() + 1).toString().padStart(2, '0')}`,
                count: 0
            });
            tempDate.setDate(tempDate.getDate() + 1);
        }

        // Fetch per-day counts via RPC (avoids row-limit, groups by local BRT timezone)
        const { data: dayCounts, error: msgError } = await supabase
            .rpc('get_messages_per_day', {
                start_date: chartDays[0].date,
                end_date: chartDays[chartDays.length - 1].date
            });

        if (!msgError && dayCounts) {
            dayCounts.forEach(({ dia, total }) => {
                const dayObj = chartDays.find(d => d.date === dia);
                if (dayObj) dayObj.count = Number(total);
            });
        }

        const labels = chartDays.map(d => d.label);
        const messageData = chartDays.map(d => d.count);

        window.msgChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Mensagens',
                    data: messageData,
                    backgroundColor: '#2563eb',
                    borderRadius: 4,
                    barPercentage: 0.7,
                    categoryPercentage: 0.8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                layout: { padding: { bottom: 20, left: 10, right: 10, top: 10 } },
                plugins: { 
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: '#0f172a',
                        padding: 12,
                        titleFont: { size: 14, weight: 'bold' },
                        bodyFont: { size: 13 },
                        displayColors: false
                    }
                },
                scales: { 
                    y: { 
                        beginAtZero: true, 
                        grid: { color: 'rgba(0,0,0,0.05)', drawBorder: false },
                        ticks: { precision: 0 }
                    },
                    x: { 
                        grid: { display: false, drawBorder: false },
                        ticks: {
                            autoSkip: false,
                            maxRotation: 0,
                            font: { size: 9, weight: '500' },
                            color: '#64748b'
                        }
                    }
                }
            }
        });

        // Fetch leads summary via RPC (unique leads vs em negociação)
        const { data: summary } = await supabase.rpc('get_leads_summary');
        const leadsCount = summary?.[0]?.leads_unicos || 0;
        const negocCount = summary?.[0]?.em_negociacao || 0;
        const ativosCount = Math.max(0, leadsCount - negocCount);

        window.leadChart = new Chart(pieCtx, {
            type: 'doughnut',
            data: {
                labels: ['Leads Ativos', 'Em Negociação'],
                datasets: [{
                    data: [ativosCount, negocCount],
                    backgroundColor: ['#2563eb', '#f59e0b'],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                layout: { padding: 5 },
                plugins: {
                    legend: { position: 'bottom', labels: { boxWidth: 12, padding: 15, color: '#64748b' } },
                    tooltip: {
                        callbacks: {
                            label: ctx => ` ${ctx.label}: ${ctx.parsed} (${((ctx.parsed / leadsCount) * 100).toFixed(1)}%)`
                        }
                    }
                },
                cutout: '70%'
            }
        });
    } catch (e) {
        console.error("Chart rendering error:", e);
    }
}

async function updateAIPerformanceMetrics() {
    const ids = ['ai-taxa-conversao', 'ai-taxa-resolucao', 'ai-horario-pico', 'ai-tempo-medio'];
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    try {
        const { data, error } = await supabase.rpc('get_ai_performance_metrics');
        if (error) throw error;
        const m = Array.isArray(data) ? data[0] : data;
        set('ai-taxa-conversao', m.taxa_conversao ?? '--');
        set('ai-taxa-resolucao', m.taxa_resolucao ?? '--');
        set('ai-horario-pico',   m.horario_pico  ?? '--');
        set('ai-tempo-medio',    m.tempo_medio   ?? '--');
    } catch (e) {
        console.warn('AI metrics error:', e.message);
        ids.forEach(id => set(id, '--'));
    }
}

// LEADS
async function renderLeads() {
    contentArea.innerHTML = `
        <div class="data-table-container">
            <div class="table-header">
                <h2>Lista de Leads (WhatsApp)</h2>
                <div class="table-actions">
                    <button class="icon-btn" onclick="window.exportToCSV()" title="Baixar contatos no formato CSV">📥 Exportar CSV</button>
                    <button class="icon-btn" onclick="window.exportToPDF()" id="pdf-export-btn" title="Baixar tarefas no formato PDF" style="margin-left:5px; color:#ef4444; border-color:#ef4444;">📄 Exportar PDF</button>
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
    refreshIcons();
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
            const uniqueLeads = [...new Set(data.map(l => l.session_id))].filter(sid => !sid.startsWith('chat_web_'));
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
        refreshIcons();
    } catch (err) {
        const body = document.getElementById('leads-body');
        if (body) { console.error('[CRM] Erro leads:', err); body.innerHTML = `<tr><td colspan="4" style="text-align:center; color:#ef4444">Erro ao carregar leads. Tente novamente.</td></tr>`; }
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

window.exportToPDF = async () => {
    try {
        const btn = document.getElementById('pdf-export-btn');
        if (!btn) return;
        
        const oldText = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '⏳ Gerando...';

        const { data, error } = await supabase
          .from('tarefas')
          .select('*')
          .order('data_limite', { ascending: true });

        if (error) {
            alert("Erro ao buscar tarefas. Tente novamente.");
            btn.innerHTML = oldText;
            btn.disabled = false;
            return;
        }

        if (!data || data.length === 0) {
            alert("Nenhuma tarefa encontrada para exportar.");
            btn.innerHTML = oldText;
            btn.disabled = false;
            return;
        }

        const doc = new jsPDF({ orientation: 'landscape', format: 'a4' });
        
        const now = new Date();
        const dateStr = now.toLocaleDateString('pt-BR');
        const timeStr = now.toLocaleTimeString('pt-BR').substring(0, 5);
        
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.text("Relatório de Tarefas — CRM FVC", 14, 20);
        
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(`Gerado em: ${dateStr} as ${timeStr}`, 14, 28);
        doc.text(`Total de tarefas: ${data.length}`, 14, 34);

        const tableData = data.map((item, index) => {
            const dataLimiteFmt = item.data_limite ? new Date(item.data_limite + 'T00:00:00').toLocaleDateString('pt-BR') : '—';
            const criadoEmFmt = item.created_at ? new Date(item.created_at).toLocaleDateString('pt-BR') : '—';
            return [
                index + 1,
                item.descricao || '',
                item.session_id || '',
                (item.status || ''),
                dataLimiteFmt,
                criadoEmFmt
            ];
        });

        autoTable(doc, {
            startY: 40,
            head: [['#', 'Descrição', 'Session ID', 'Status', 'Data Limite', 'Criado em']],
            body: tableData,
            theme: 'striped',
            headStyles: { fillColor: [30, 41, 59], textColor: 255 },
            alternateRowStyles: { fillColor: [248, 250, 252] },
            styles: { font: 'helvetica', fontSize: 9, cellPadding: 3, overflow: 'linebreak' },
            columnStyles: { 1: { cellWidth: 80 } },
            didParseCell: function(d) {
                if (d.section === 'body' && d.column.index === 3) {
                    const statusVal = String(d.cell.raw).toLowerCase();
                    if (statusVal === 'concluída' || statusVal === 'concluida') {
                        d.cell.styles.textColor = [34, 197, 94];
                        d.cell.styles.fontStyle = 'bold';
                    } else if (statusVal === 'pendente') {
                        d.cell.styles.textColor = [245, 158, 11];
                        d.cell.styles.fontStyle = 'bold';
                    } else {
                        d.cell.styles.textColor = [100, 116, 139];
                    }
                }
            },
            margin: { top: 40, bottom: 20 }
        });

        const pageCount = doc.internal.getNumberOfPages();
        for (let i = 1; i <= pageCount; i++) {
            doc.setPage(i);
            doc.setFontSize(8);
            doc.setTextColor(100);
            doc.text(`CRM FVC — Exportado em ${dateStr}`, 14, doc.internal.pageSize.height - 10);
            doc.text(`Página ${i} de ${pageCount}`, doc.internal.pageSize.width - 30, doc.internal.pageSize.height - 10);
        }

        doc.save(`tarefas_${now.getFullYear()}-${(now.getMonth()+1).toString().padStart(2,'0')}-${now.getDate().toString().padStart(2,'0')}.pdf`);

        btn.innerHTML = oldText;
        btn.disabled = false;
    } catch (err) {
        console.error(err);
        alert("Erro ao gerar PDF: " + err.message);
        const btn = document.getElementById('pdf-export-btn');
        if (btn) { btn.disabled = false; btn.innerHTML = '📄 Exportar PDF'; }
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
                <div id="template-popover" style="display:none;position:relative;border-top:1px solid var(--border-color);background:var(--glass-bg);padding:12px 16px;"></div>
                <div class="reply-bar" id="reply-bar" style="display:none;">
                    <button id="template-btn" title="Usar Template" style="flex-shrink:0;padding:8px 12px;border-radius:8px;border:1px solid var(--border-color);background:var(--glass-bg);color:var(--text-main);cursor:pointer;font-size:0.8rem;white-space:nowrap;display:flex;align-items:center;gap:6px;"><i data-lucide="layout-template"></i><span>Template</span></button>
                    <textarea id="reply-textarea" class="reply-textarea" placeholder="Digite sua mensagem... (Ctrl+Enter para enviar)" rows="1"></textarea>
                    <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
                        <button id="reply-send-btn" class="btn-primary reply-send-btn"><i data-lucide="send"></i> Enviar</button>
                        <span id="reply-error" style="font-size:0.72rem;color:#ef4444;min-height:14px;"></span>
                    </div>
                </div>
            </section>
        </div>
    `;
    document.getElementById('reply-textarea')?.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); window._sendWhatsApp(); }
    });
    document.getElementById('reply-send-btn')?.addEventListener('click', () => window._sendWhatsApp());
    document.getElementById('template-btn')?.addEventListener('click', () => window._showTemplatePopover());
    fetchConversas();
    refreshIcons();
}

async function fetchConversas() {
    try {
        const STATUS_ORDER = { 'aberta': 0, 'em_atendimento': 1, 'resolvida': 2 };
        const STATUS_DOT = {
            'aberta':          '<span title="Aberta" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#ef4444;margin-right:5px;flex-shrink:0;"></span>',
            'em_atendimento':  '<span title="Em atendimento" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#f59e0b;margin-right:5px;flex-shrink:0;"></span>',
            'resolvida':       '<span title="Resolvida" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#94a3b8;margin-right:5px;flex-shrink:0;"></span>'
        };

        const [mflowRes, cobrancaRes] = await Promise.all([
            supabase.from(TABLE_NAME).select('session_id, id, conversation_status').order('id', { ascending: false }),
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
                // Filtra conversas do chat widget (não são WhatsApp)
                if (item.session_id && item.session_id.startsWith('chat_web_')) return false;
                seen.add(item.session_id);
                return true;
            });

            uniqueSessions.sort((a, b) => {
                const ao = STATUS_ORDER[a.conversation_status] ?? 3;
                const bo = STATUS_ORDER[b.conversation_status] ?? 3;
                return ao - bo;
            });

            list.innerHTML = uniqueSessions.map(lead => {
                const sidDigits = String(lead.session_id).replace(/\D/g, '').slice(-8);
                const inCobranca = sidDigits ? cobrancaSet.has(sidDigits) : false;
                const leadTag = getLeadLabel(lead.session_id);
                const config = getLabelConfig();
                const dot = STATUS_DOT[lead.conversation_status] || '';

                const nagociacaoTag = inCobranca ? '<span class="badge badge-conversao" style="font-size:0.6rem; margin-right:4px; padding:2px 6px;">Negociação</span>' : '';
                const customTagHtml = leadTag ? `
                    <div class="tag-badge ${config[leadTag.id]?.colorClass || 'tag-color-1'}" style="margin-top:4px;">
                        <span class="tag-dot"></span> ${config[leadTag.id]?.name || 'Etiqueta'}
                    </div>
                ` : '';

                return `
                <div class="chat-item" id="chat-item-${lead.session_id}" data-session-id="${lead.session_id}" onclick="window.viewChat('${lead.session_id}')">
                    <div style="font-weight:600; display:flex; align-items:center; flex-wrap:wrap; gap:4px;">
                        ${dot}${lead.session_id}
                        ${nagociacaoTag}
                    </div>
                    ${customTagHtml}
                    <div style="color:#64748b; font-size:0.8rem; margin-top:4px;">Toque para ver histórico</div>
                </div>
            `}).join('');
        } else {
             list.innerHTML = '<div style="padding:20px; text-align:center; color:#64748b">Sem conversas.</div>';
        }
    } catch (err) {
        const list = document.getElementById('chat-list');
        if (list) { console.error('[CRM] Erro conversas:', err); list.innerHTML = `<div style="padding:20px; text-align:center; color:#ef4444">Erro ao carregar conversas. Tente novamente.</div>`; }
    }
}

window.viewChat = (sessionId) => {
    window.currentChatSession = sessionId;
    document.querySelectorAll('.chat-item').forEach(el => el.classList.remove('active'));
    const activeItem = document.getElementById(`chat-item-${sessionId}`);
    if (activeItem) activeItem.classList.add('active');

    // Show reply bar and clear state
    const replyBar = document.getElementById('reply-bar');
    if (replyBar) replyBar.style.display = 'flex';
    const replyTA = document.getElementById('reply-textarea');
    if (replyTA) replyTA.value = '';
    const replyErr = document.getElementById('reply-error');
    if (replyErr) replyErr.textContent = '';

    const messageContainer = document.getElementById('chat-messages');
    messageContainer.innerHTML = '<div style="padding:20px; text-align:center; color:#64748b">Carregando histórico completo...</div>';

    // Fetch ALL rows for this session_id up to a reasonable limit
    supabase.from(TABLE_NAME)
        .select('*')
        .eq('session_id', sessionId)
        .order('id', { ascending: true }) 
        .then(({ data, error }) => {
            if (error) {
                console.error('[CRM] Erro mensagens:', error); messageContainer.innerHTML = `<div style="color:#ef4444; text-align:center">Erro ao carregar mensagens. Tente novamente.</div>`;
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
        const rowMeta = { _rowDate: rowDate, _metaMessageId: row.meta_message_id || null, _messageStatus: row.message_status || null };
        try {
            if (typeof content === 'string') {
                content = JSON.parse(content);
            }
            if (Array.isArray(content)) {
                allMessages = allMessages.concat(content.map(m => ({ ...m, ...rowMeta })));
            } else if (content && typeof content === 'object') {
                allMessages.push({ ...content, ...rowMeta });
            } else if (content) {
                allMessages.push({ text: content, role: 'unknown', ...rowMeta });
            }
        } catch (e) {
            if (content) allMessages.push({ text: content, role: 'unknown', ...rowMeta });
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
        const metaId = msg._metaMessageId;
        const status = msg._messageStatus || 'sent';
        const dataAttr = (isIA && metaId) ? ` data-message-id="${metaId}"` : '';
        const statusHtml = (isIA && metaId) ? `<span class="msg-status ${status}"${status === 'failed' ? ' title="Falha no envio"' : ''}>${getStatusIcon(status)}</span>` : '';
        const footerHtml = `
            <div class="message-footer">
                ${msg._rowDate ? `<span class="message-time">${msg._rowDate}</span>` : '<span></span>'}
                ${statusHtml}
            </div>`;

        return `
            <div class="message ${isIA ? 'message-lead' : 'message-ia'}"${dataAttr} style="margin-bottom: 12px;">
                <div style="font-weight: 700; font-size: 0.75rem; margin-bottom: 6px; opacity: 0.8;">
                    ${isIA ? '<i data-lucide="headphones" style="width:12px;height:12px;display:inline-block;vertical-align:middle;margin-right:4px;"></i> Atendente' : '<i data-lucide="user" style="width:12px;height:12px;display:inline-block;vertical-align:middle;margin-right:4px;"></i> Cliente'}
                </div>
                <div class="message-text" style="word-break: break-word;">${escapeHtml(text)}</div>
                ${footerHtml}
            </div>
        `;
    }).join('');

    // Add Label Selector at the top of chat
    const activeLabelData = getLeadLabel(sessionId);
    const config = getLabelConfig();
    const labelHeader = `
        <div style="padding: 16px 32px; border-bottom: 1px solid var(--border-color); background: var(--glass-bg); display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
            <div style="font-weight:700;">${sessionId}</div>
            <div style="display:flex; align-items:center; gap:12px;">
                <div class="label-selector" style="margin-top:0;">
                    ${Object.keys(config).map(id => `
                        <div class="label-option ${activeLabelData?.id === id ? 'active' : ''} ${config[id].colorClass}" 
                             onclick="window.setLeadLabel('${sessionId}', '${id}')">
                             ${config[id].name}
                        </div>
                    `).join('')}
                    <div class="label-option" style="background:#f1f5f9; color:#475569" onclick="window.setLeadLabel('${sessionId}', null)">Limpar</div>
                </div>
                <button class="icon-btn" title="Configurar Etiquetas" onclick="window.manageLabels()"><i data-lucide="settings"></i></button>
            </div>
        </div>
    `;

    container.innerHTML = labelHeader + '<div class="chat-messages-inner" id="chat-messages-inner">' + container.innerHTML + '</div>';
    
    refreshIcons();
    const innerContainer = document.getElementById('chat-messages-inner');
    if (innerContainer) innerContainer.scrollTop = innerContainer.scrollHeight;
}

// LABEL CONFIG & HELPERS
const DEFAULT_LABEL_CONFIG = {
    'l1': { name: 'Atendimento', colorClass: 'tag-color-1' },
    'l2': { name: 'Lembrar', colorClass: 'tag-color-2' },
    'l3': { name: 'Prioridade', colorClass: 'tag-color-4' }
};

function getLabelConfig() {
    return JSON.parse(localStorage.getItem('crm_label_config') || JSON.stringify(DEFAULT_LABEL_CONFIG));
}

function getLeadLabel(sessionId) {
    const labels = JSON.parse(localStorage.getItem('crm_lead_labels') || '{}');
    return labels[sessionId];
}

window.setLeadLabel = (sessionId, labelId) => {
    const labels = JSON.parse(localStorage.getItem('crm_lead_labels') || '{}');
    if (labelId === null) {
        delete labels[sessionId];
    } else {
        labels[sessionId] = { id: labelId };
    }
    localStorage.setItem('crm_lead_labels', JSON.stringify(labels));
    fetchConversas();
    window.viewChat(sessionId);
};

window.manageLabels = () => {
    const config = getLabelConfig();
    let msg = "Gerenciar Etiquetas:\nDigite o novo nome para cada uma ou deixe em branco para manter.\n\n";
    
    const newConfig = { ...config };
    for (const id in config) {
        const newName = prompt(`Nome para a etiqueta ${config[id].name}:`, config[id].name);
        if (newName !== null && newName.trim() !== "") {
            newConfig[id].name = newName.trim();
        }
    }
    
    localStorage.setItem('crm_label_config', JSON.stringify(newConfig));
    if (window.currentChatSession) {
        fetchConversas();
        window.viewChat(window.currentChatSession);
    }
};

function getStatusIcon(status) {
    switch(status) {
        case 'sent':      return '✓';
        case 'delivered': return '✓✓';
        case 'read':      return '✓✓';
        case 'failed':    return '✗';
        default:          return '';
    }
}

// REALTIME SETUP
function setupRealtime() {
    if (window.chatSubscription) return; // evita multisubscribe

    // Listener para atualizações de status de entrega
    supabase.channel('message-status')
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: TABLE_NAME }, (payload) => {
            const updated = payload.new;
            if (updated.meta_message_id && updated.message_status) {
                const bubble = document.querySelector(`[data-message-id="${updated.meta_message_id}"]`);
                if (bubble) {
                    const statusEl = bubble.querySelector('.msg-status');
                    if (statusEl) {
                        statusEl.className = `msg-status ${updated.message_status}`;
                        statusEl.textContent = getStatusIcon(updated.message_status);
                        if (updated.message_status === 'failed') statusEl.title = 'Falha no envio';
                    }
                }
            }
        })
        .subscribe();

    window.chatSubscription = supabase.channel('mensagens_novas')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: TABLE_NAME }, async payload => {
            const newRow = payload.new;
            console.log("🔔 Realtime Nova mensagem recebida de", newRow.session_id);

            // 1. Se mensagem do cliente (human), marca conversa como aberta
            const parsed = typeof newRow.message === 'string' ? (() => { try { return JSON.parse(newRow.message); } catch { return {}; } })() : (newRow.message || {});
            if ((parsed.type || '').toLowerCase() === 'human') {
                await supabase.from(TABLE_NAME)
                    .update({ conversation_status: 'aberta' })
                    .eq('session_id', newRow.session_id);
            }

            // 2. Atualiza o chat aberto, se for do mesmo lead
            if (window.currentChatSession === newRow.session_id) {
                appendChatMessage(newRow);
            }

            // 3. Atualiza a lista lateral se a aba Conversas estiver aberta
            const conversasContainer = document.querySelector('.conversas-container');
            if (conversasContainer) {
                fetchConversas();
            }

            // 4. Atualiza a tela de Dashboard se ela estiver renderizada
            const dashDiv = document.getElementById('dash-daily-count');
            if (dashDiv) {
                updateDashCounts();
                renderDashboardCharts();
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
        const timestamp = rowDate || new Date().toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' });

        return `
            <div class="message ${isIA ? 'message-ia' : 'message-lead'}" style="margin-bottom: 12px; animation: fadeIn 0.3s ease;">
                <div style="font-weight: 700; font-size: 0.75rem; margin-bottom: 6px; opacity: 0.8;">
                    ${isIA ? '<i data-lucide="bot" style="width:12px; height:12px; display:inline-block; vertical-align:middle; margin-right:4px;"></i> IA Assistente' : '<i data-lucide="user" style="width:12px; height:12px; display:inline-block; vertical-align:middle; margin-right:4px;"></i> Cliente'}
                </div>
                <div class="message-text">${escapeHtml(text)}</div>
                <div style="font-size:0.7rem; opacity:0.7; margin-top:8px; text-align:${isIA ? 'left':'right'}">${timestamp}</div>
            </div>
        `;
    }).join('');

    container.insertAdjacentHTML('beforeend', htmlToAppend);
    refreshIcons();
    container.scrollTop = container.scrollHeight;
}


// CONVERSÃO (Kanban)
const _KANBAN_STAGES = [
    { id: 'Novo Lead',              color: '#64748b', badge: '#e2e8f0', badgeText: '#475569' },
    { id: 'Em Contato',             color: '#2563eb', badge: '#dbeafe', badgeText: '#1d4ed8' },
    { id: 'Proposta Enviada',       color: '#d97706', badge: '#fef3c7', badgeText: '#92400e' },
    { id: 'Aguardando Pagamento',   color: '#ea580c', badge: '#ffedd5', badgeText: '#9a3412' },
    { id: 'Pagamento Confirmado',   color: '#16a34a', badge: '#dcfce7', badgeText: '#166534' },
    { id: 'Perdido',                color: '#dc2626', badge: '#fee2e2', badgeText: '#991b1b' }
];

async function renderConversao() {
    contentArea.innerHTML = `
        <div style="display:flex;justify-content:flex-end;margin-bottom:10px;">
            <button class="btn-primary" id="kanban-new-btn"><i data-lucide="plus"></i> Novo Lead</button>
        </div>
        <div class="kanban-board" id="kanban-board">
            ${_KANBAN_STAGES.map(s => `
                <div class="kanban-column" data-stage="${s.id}"
                     ondragover="event.preventDefault();this.classList.add('kanban-drag-over')"
                     ondragleave="this.classList.remove('kanban-drag-over')"
                     ondrop="window._kanbanDrop(event,'${s.id}')">
                    <div class="kanban-header" style="border-top:3px solid ${s.color};">
                        <span>${s.id}</span>
                        <span class="badge" style="background:${s.badge};color:${s.badgeText}" id="kbadge-${s.id.replace(/ /g,'_')}">0</span>
                    </div>
                    <div class="kanban-cards" id="kcol-${s.id.replace(/ /g,'_')}">
                        <div style="text-align:center;color:#94a3b8;font-size:0.8rem;padding:16px;">Carregando...</div>
                    </div>
                </div>`).join('')}
        </div>
        <div id="kanban-modal-overlay" class="cal-modal-overlay" style="display:none;">
            <div class="cal-modal" style="width:460px;max-width:95vw;">
                <div class="cal-modal-header">
                    <h3 id="km-title">Novo Lead</h3>
                    <button class="icon-btn" id="km-close"><i data-lucide="x"></i></button>
                </div>
                <div class="cal-modal-body">
                    <input type="hidden" id="km-id">
                    <div class="form-group"><label>Nome</label><input type="text" id="km-nome" class="cal-input" placeholder="Nome completo"></div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                        <div class="form-group"><label>Telefone</label><input type="text" id="km-tel" class="cal-input"></div>
                        <div class="form-group"><label>CPF</label><input type="text" id="km-cpf" class="cal-input"></div>
                    </div>
                    <div class="form-group"><label>E-mail</label><input type="email" id="km-email" class="cal-input"></div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                        <div class="form-group"><label>Plano</label><input type="text" id="km-plano" class="cal-input" placeholder="Ex: Premium"></div>
                        <div class="form-group"><label>Valor (R$)</label><input type="number" id="km-valor" class="cal-input" placeholder="0.00" step="0.01"></div>
                    </div>
                    <div class="form-group"><label>Etapa</label>
                        <select id="km-stage" class="cal-input">
                            ${_KANBAN_STAGES.map(s => `<option value="${s.id}">${s.id}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group"><label>Observações</label><textarea id="km-nota" class="cal-input" rows="2"></textarea></div>
                </div>
                <div class="cal-modal-footer">
                    <button class="btn-danger" id="km-delete" style="display:none;">Excluir</button>
                    <div style="display:flex;gap:8px;">
                        <button class="btn-secondary" id="km-cancel">Cancelar</button>
                        <button class="btn-primary" id="km-save">Salvar</button>
                    </div>
                </div>
            </div>
        </div>
    `;
    refreshIcons();

    const overlay = document.getElementById('kanban-modal-overlay');
    const closeModal = () => overlay.style.display = 'none';
    document.getElementById('km-close').onclick = closeModal;
    document.getElementById('km-cancel').onclick = closeModal;
    overlay.onclick = e => { if (e.target === overlay) closeModal(); };

    const openModal = (lead = null) => {
        document.getElementById('km-id').value = lead?.id || '';
        document.getElementById('km-nome').value = lead?.nome || '';
        document.getElementById('km-tel').value = lead?.telefone || '';
        document.getElementById('km-cpf').value = lead?.cpf || '';
        document.getElementById('km-email').value = lead?.email || '';
        document.getElementById('km-plano').value = lead?.plano || '';
        document.getElementById('km-valor').value = lead?.valor || '';
        document.getElementById('km-stage').value = lead?.pipeline_stage || 'Novo Lead';
        document.getElementById('km-nota').value = lead?.pay || '';
        document.getElementById('km-title').textContent = lead ? `Editar — ${lead.nome || 'Lead'}` : 'Novo Lead';
        document.getElementById('km-delete').style.display = lead ? 'inline-flex' : 'none';
        overlay.style.display = 'flex';
        refreshIcons();
    };

    document.getElementById('kanban-new-btn').onclick = () => openModal();
    window._kanbanOpenEdit = id => {
        const lead = (window._kanbanData || []).find(d => d.id === id);
        if (lead) openModal(lead);
    };

    document.getElementById('km-save').onclick = async () => {
        const id = document.getElementById('km-id').value;
        const nome = document.getElementById('km-nome').value.trim();
        if (!nome) { alert('Informe o nome.'); return; }
        const payload = {
            nome,
            telefone: document.getElementById('km-tel').value.trim() || null,
            cpf: document.getElementById('km-cpf').value.trim() || null,
            email: document.getElementById('km-email').value.trim() || null,
            plano: document.getElementById('km-plano').value.trim() || null,
            valor: parseFloat(document.getElementById('km-valor').value) || null,
            pipeline_stage: document.getElementById('km-stage').value,
            pay: document.getElementById('km-nota').value.trim() || null
        };
        const { error } = id
            ? await supabase.from(COBRANCA_TABLE).update(payload).eq('id', id)
            : await supabase.from(COBRANCA_TABLE).insert(payload);
        if (error) { alert('Erro: ' + error.message); return; }
        closeModal();
        await fetchConversao();
    };

    document.getElementById('km-delete').onclick = async () => {
        const id = document.getElementById('km-id').value;
        if (!confirm('Excluir este lead?')) return;
        await supabase.from(COBRANCA_TABLE).delete().eq('id', id);
        closeModal();
        await fetchConversao();
    };

    window._kanbanDrop = async (event, newStage) => {
        event.preventDefault();
        document.querySelectorAll('.kanban-column').forEach(c => c.classList.remove('kanban-drag-over'));
        const id = event.dataTransfer.getData('text/plain');
        if (!id) return;
        const upd = { pipeline_stage: newStage };
        if (newStage === 'Pagamento Confirmado') upd.pago = true;
        await supabase.from(COBRANCA_TABLE).update(upd).eq('id', id);
        await fetchConversao();
    };

    await fetchConversao();
}

async function fetchConversao() {
    const { data, error } = await supabase
        .from(COBRANCA_TABLE).select('*').order('created_at', { ascending: false });
    window._kanbanData = data || [];

    _KANBAN_STAGES.forEach(s => {
        const col = document.getElementById(`kcol-${s.id.replace(/ /g,'_')}`);
        const badge = document.getElementById(`kbadge-${s.id.replace(/ /g,'_')}`);
        if (!col) return;

        if (error) { console.error('[CRM] Kanban error:', error); col.innerHTML = `<div style="color:#ef4444;font-size:0.8rem;padding:8px;">Erro ao carregar leads. Tente novamente.</div>`; return; }

        const leads = (data || []).filter(d => (d.pipeline_stage || 'Novo Lead') === s.id);
        if (badge) badge.textContent = leads.length;

        if (!leads.length) {
            col.innerHTML = `<div style="text-align:center;color:#94a3b8;font-size:0.8rem;padding:20px;">Sem leads nesta etapa</div>`;
            return;
        }

        col.innerHTML = leads.map(lead => {
            const nome = escapeHtml(lead.nome || 'Lead sem nome');
            const tel = escapeHtml(lead.telefone || '');
            const cpf = escapeHtml(lead.cpf || '');
            const dt = lead.created_at ? new Date(lead.created_at).toLocaleDateString('pt-BR') : '';
            const resumo = escapeHtml(lead.resumo_ia || '');
            const valor = lead.valor ? lead.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '';
            const plano = escapeHtml(lead.plano || '');
            return `
            <div class="kanban-card" draggable="true"
                 ondragstart="event.dataTransfer.setData('text/plain','${lead.id}');this.classList.add('kanban-dragging')"
                 ondragend="this.classList.remove('kanban-dragging')">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                    <span class="k-card-title">${nome}</span>
                    <button class="icon-btn" style="padding:1px;flex-shrink:0;" onclick="window._kanbanOpenEdit('${lead.id}')"><i data-lucide="more-horizontal"></i></button>
                </div>
                <div class="k-card-info">
                    ${tel ? `<div><i class="lucide-phone"></i> ${tel}</div>` : ''}
                    ${cpf ? `<div><i class="lucide-file-text"></i> ${cpf}</div>` : ''}
                    ${dt ? `<div><i class="lucide-calendar"></i> ${dt}</div>` : ''}
                </div>
                ${resumo ? `<div style="border-left:3px solid #8b5cf6;padding:5px 8px;background:rgba(139,92,246,0.08);border-radius:4px;font-size:0.72rem;font-style:italic;color:#8b5cf6;"><strong>Resumo IA:</strong> ${resumo.slice(0,120)}${resumo.length>120?'...':''}</div>` : ''}
                <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:2px;">
                    <span style="font-size:0.68rem;padding:2px 8px;border-radius:999px;background:${s.color}22;color:${s.color};font-weight:600;">${escapeHtml(s.id)}</span>
                    ${plano ? `<span style="font-size:0.68rem;padding:2px 8px;border-radius:999px;background:#7c3aed22;color:#7c3aed;font-weight:600;">${plano}</span>` : ''}
                    ${valor ? `<span style="font-size:0.68rem;padding:2px 8px;border-radius:999px;background:#0891b222;color:#0891b2;font-weight:600;">${valor}</span>` : ''}
                    ${lead.contrato_assinado ? `<span style="font-size:0.68rem;padding:2px 8px;border-radius:999px;background:#dcfce7;color:#166534;font-weight:600;">✓ Contrato</span>` : ''}
                </div>
            </div>`;
        }).join('');
        refreshIcons();
    });
}

window.marcarComoPago = async (id) => {
    await supabase.from(COBRANCA_TABLE).update({ pago: true, pipeline_stage: 'Pagamento Confirmado' }).eq('id', id);
    fetchConversao();
};

window.removerCobranca = async (id) => {
    if (!confirm('Remover negociação?')) return;
    await supabase.from(COBRANCA_TABLE).delete().eq('id', id);
    fetchConversao();
};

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
        <div style="margin-bottom: 20px; display: flex; gap: 10px; flex-wrap: wrap;">
            <input type="text" id="nova-tarefa-desc" placeholder="O que precisa ser feito?" style="flex: 2; min-width: 200px; padding: 10px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-main); color: var(--text-main);">
            <input type="datetime-local" id="nova-tarefa-data" style="flex: 1; min-width: 180px; padding: 10px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-main); color: var(--text-main);">
            <button class="btn-primary" onclick="window.addTarefa()">Adicionar</button>
        </div>
        <div class="data-table-container">
            <table style="width: 100%; border-collapse: collapse;">
                <thead class="table-header">
                    <tr>
                        <th style="padding: 15px; text-align: left;">Status</th>
                        <th style="padding: 15px; text-align: left;">Descrição da Tarefa</th>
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
    refreshIcons();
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

                const dateDisplay = t.created_at 
                    ? new Date(t.created_at).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' }) 
                    : '-';
                const deadlineDisplay = t.data_limite 
                    ? ` • <span style="color:var(--primary-blue)">Prazo: ${new Date(t.data_limite).toLocaleDateString('pt-BR')}</span>` 
                    : '';

                return `
                <tr style="${styleCheck}">
                    <td style="width: 50px; text-align: center;">${btnHtml}</td>
                    <td style="padding: 12px 32px;">
                        <div style="font-weight: 500; font-size: 0.95rem;">${t.descricao || 'Sem descrição'}</div>
                        <div style="font-size:0.7rem; opacity:0.7; margin-top:8px; display:flex; align-items:center; gap:4px;">
                            ${dateDisplay}${deadlineDisplay}
                        </div>
                    </td>
                    <td><button class="icon-btn" onclick="window.deleteTarefa('${t.id}')" style="color: #ef4444;">🗑️</button></td>
                </tr>
            `}).join('');
        } else {
            body.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 20px;">Nenhuma tarefa encontrada.</td></tr>';
        }
        refreshIcons();
    } catch (err) {
        const body = document.getElementById('tarefas-body');
        if (body) { console.error('[CRM] Erro tarefas:', err); body.innerHTML = `<tr><td colspan="4" style="text-align:center; color:#ef4444; padding: 20px;">Erro ao carregar tarefas. Tente novamente.</td></tr>`; }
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

// WHATSAPP TEMPLATES
window._showTemplatePopover = () => {
    const popover = document.getElementById('template-popover');
    if (!popover) return;
    _pendingTemplate = null;
    popover.style.display = 'block';
    popover.innerHTML = `
        <div style="font-weight:600;font-size:0.82rem;margin-bottom:10px;color:var(--text-main);">Escolha um template</div>
        ${WHATSAPP_TEMPLATES.map(t => `
            <div onclick="window._selectTemplate('${t.id}')" style="padding:10px 12px;border-radius:8px;border:1px solid var(--border-color);margin-bottom:8px;cursor:pointer;background:var(--bg-main);transition:border-color 0.15s;" onmouseover="this.style.borderColor='var(--primary-blue)'" onmouseout="this.style.borderColor='var(--border-color)'">
                <div style="font-weight:600;font-size:0.83rem;">${t.name}</div>
                <div style="font-size:0.75rem;color:#94a3b8;margin-top:3px;">${t.body.substring(0, 65)}…</div>
            </div>
        `).join('')}
        <div style="text-align:right;margin-top:4px;">
            <button onclick="window._hideTemplatePopover()" style="padding:5px 12px;border-radius:6px;border:1px solid var(--border-color);background:transparent;color:var(--text-main);cursor:pointer;font-size:0.8rem;">Cancelar</button>
        </div>
    `;
    refreshIcons();
};

window._hideTemplatePopover = () => {
    const popover = document.getElementById('template-popover');
    if (popover) popover.style.display = 'none';
    _pendingTemplate = null;
};

window._selectTemplate = async (templateId) => {
    const template = WHATSAPP_TEMPLATES.find(t => t.id === templateId);
    if (!template) return;
    const sessionId = window.currentChatSession;
    if (!sessionId) return;

    const popover = document.getElementById('template-popover');
    if (popover) popover.innerHTML = '<div style="color:#94a3b8;font-size:0.8rem;padding:8px 0;">Buscando dados do contato…</div>';

    const digits = String(sessionId).replace(/\D/g, '').slice(-8);
    const { data: allCobranca } = await supabase.from(COBRANCA_TABLE).select('nome, telefone');
    const match = (allCobranca || []).find(r =>
        [r.telefone].filter(Boolean)
            .some(n => String(n).replace(/\D/g, '').slice(-8) === digits)
    );
    const customerName = match?.nome || sessionId;
    const resolvedBody = template.body.replace('{{customer_name}}', customerName);
    _pendingTemplate = { templateId, customerName, resolvedBody, templateName: template.name };

    if (popover) {
        popover.innerHTML = `
            <div style="font-weight:600;font-size:0.82rem;margin-bottom:8px;">Preview — ${template.name}</div>
            <div style="background:var(--bg-main);border:1px solid var(--border-color);border-radius:8px;padding:10px 14px;font-size:0.85rem;line-height:1.5;">${resolvedBody}</div>
            <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
                <button onclick="window._showTemplatePopover()" style="padding:6px 14px;border-radius:6px;border:1px solid var(--border-color);background:transparent;color:var(--text-main);cursor:pointer;font-size:0.8rem;">← Voltar</button>
                <button onclick="window._sendWhatsAppTemplate()" class="btn-primary" style="padding:6px 14px;font-size:0.8rem;display:flex;align-items:center;gap:6px;"><i data-lucide="send"></i> Enviar Template</button>
            </div>
        `;
        refreshIcons();
    }
};

window._sendWhatsAppTemplate = async () => {
    if (Date.now() - _lastWaSent < WA_COOLDOWN_MS) return;
    _lastWaSent = Date.now();
    if (!_pendingTemplate) return;
    const sessionId = window.currentChatSession;
    if (!sessionId) return;

    const { templateId, customerName, resolvedBody } = _pendingTemplate;
    const popover = document.getElementById('template-popover');
    const errEl = document.getElementById('reply-error');

    if (popover) popover.innerHTML = '<div style="color:#94a3b8;font-size:0.8rem;padding:8px 0;">Enviando…</div>';

    try {
        const { data: fnData, error: fnError } = await supabase.functions.invoke('send-whatsapp', {
            body: { to: sessionId, type: 'template', templateName: templateId, customerName }
        });
        if (fnError) {
            // Tenta extrair erro detalhado da Meta API
            let detail = fnError.message || 'Erro desconhecido';
            try {
                const ctx = fnError.context;
                if (ctx) {
                    const body = typeof ctx.json === 'function' ? await ctx.json() : (typeof ctx === 'object' ? ctx : null);
                    if (body?.error) detail = body.error;
                    if (body?.detail?.error?.message) detail = body.detail.error.message;
                }
            } catch {}
            console.error('Meta API error detail:', detail);
            throw new Error(detail);
        }

        const metaMessageId = fnData?.data?.messages?.[0]?.id || null;

        // Save to DB
        await supabase.from(TABLE_NAME).insert({
            session_id: sessionId,
            message: { type: 'ai', content: resolvedBody },
            meta_message_id: metaMessageId,
            message_status: 'sent',
            created_at: new Date().toISOString()
        });

        // Update status
        await supabase.from(TABLE_NAME)
            .update({ conversation_status: 'em_atendimento' })
            .eq('session_id', sessionId);

        window._hideTemplatePopover();

        // Optimistic append
        const inner = document.getElementById('chat-messages-inner');
        if (inner) {
            const div = document.createElement('div');
            div.className = 'message message-lead';
            div.style.marginBottom = '12px';
            if (metaMessageId) div.setAttribute('data-message-id', metaMessageId);
            div.innerHTML = `
                <div style="font-weight:700;font-size:0.75rem;margin-bottom:6px;opacity:0.8;">
                    <i data-lucide="layout-template" style="width:12px;height:12px;display:inline-block;vertical-align:middle;margin-right:4px;"></i> Template enviado
                </div>
                <div class="message-text">${escapeHtml(resolvedBody)}</div>
                <div class="message-footer">
                    <span class="message-time">${new Date().toLocaleString('pt-BR')}</span>
                    ${metaMessageId ? `<span class="msg-status sent">${getStatusIcon('sent')}</span>` : ''}
                </div>
            `;
            inner.appendChild(div);
            inner.scrollTop = inner.scrollHeight;
            refreshIcons();
        }

        fetchConversas();
        _pendingTemplate = null;
    } catch (err) {
        console.error('Erro ao enviar template:', err);
        if (errEl) errEl.textContent = err.message || 'Falha ao enviar template. Tente novamente.';
        window._hideTemplatePopover();
    }
};

// WHATSAPP REPLY
let _lastWaSent = 0;
const WA_COOLDOWN_MS = 3000;

window._sendWhatsApp = async () => {
    if (Date.now() - _lastWaSent < WA_COOLDOWN_MS) return;
    _lastWaSent = Date.now();
    const sessionId = window.currentChatSession;
    if (!sessionId) return;
    const textarea = document.getElementById('reply-textarea');
    const sendBtn = document.getElementById('reply-send-btn');
    const errEl = document.getElementById('reply-error');
    const messageText = textarea?.value.trim();
    if (!messageText) return;

    sendBtn.disabled = true;
    sendBtn.innerHTML = '<i data-lucide="loader-2"></i>';
    errEl.textContent = '';
    refreshIcons();

    try {
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError || !user) {
            errEl.textContent = 'Sessão expirada. Faça login novamente.';
            sendBtn.disabled = false;
            sendBtn.innerHTML = '<i data-lucide="send"></i> Enviar';
            return;
        }
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
            errEl.textContent = 'Sessão expirada. Faça login novamente.';
            sendBtn.disabled = false;
            sendBtn.innerHTML = '<i data-lucide="send"></i> Enviar';
            return;
        }
        const { data: result, error: fnError } = await supabase.functions.invoke('send-whatsapp', {
            body: { to: sessionId, message: messageText },
            headers: { Authorization: `Bearer ${session.access_token}` }
        });
        if (fnError) throw new Error(fnError.message || 'Erro desconhecido');

        const metaMessageId = result?.data?.messages?.[0]?.id || null;

        // Save to DB
        await supabase.from(TABLE_NAME).insert({
            session_id: sessionId,
            message: { type: 'ai', content: messageText },
            meta_message_id: metaMessageId,
            message_status: 'sent',
            created_at: new Date().toISOString()
        });

        // Update conversation status
        await supabase.from(TABLE_NAME)
            .update({ conversation_status: 'em_atendimento' })
            .eq('session_id', sessionId);

        // Clear and optimistic append
        textarea.value = '';
        const inner = document.getElementById('chat-messages-inner');
        if (inner) {
            const div = document.createElement('div');
            div.className = 'message message-lead';
            div.style.marginBottom = '12px';
            if (metaMessageId) div.setAttribute('data-message-id', metaMessageId);
            div.innerHTML = `
                <div style="font-weight:700;font-size:0.75rem;margin-bottom:6px;opacity:0.8;">
                    <i data-lucide="headphones" style="width:12px;height:12px;display:inline-block;vertical-align:middle;margin-right:4px;"></i> Atendente
                </div>
                <div class="message-text">${escapeHtml(messageText)}</div>
                <div class="message-footer">
                    <span class="message-time">${new Date().toLocaleString('pt-BR')}</span>
                    ${metaMessageId ? `<span class="msg-status sent">${getStatusIcon('sent')}</span>` : ''}
                </div>
            `;
            inner.appendChild(div);
            inner.scrollTop = inner.scrollHeight;
            refreshIcons();
        }

        sendBtn.innerHTML = '<i data-lucide="check"></i> Enviado';
        setTimeout(() => {
            sendBtn.disabled = false;
            sendBtn.innerHTML = '<i data-lucide="send"></i> Enviar';
            refreshIcons();
        }, 2000);
        refreshIcons();
    } catch (err) {
        console.error('Erro ao enviar WhatsApp:', err);
        errEl.textContent = 'Falha ao enviar. Tente novamente.';
        sendBtn.disabled = false;
        sendBtn.innerHTML = '<i data-lucide="send"></i> Enviar';
        refreshIcons();
    }
};

// CALENDÁRIO
async function renderCalendario() {
    const now = new Date();
    window._calYear = window._calYear ?? now.getFullYear();
    window._calMonth = window._calMonth ?? now.getMonth();

    const COLORS = { lead_followup: '#2563eb', meeting: '#16a34a', task: '#d97706', other: '#64748b' };
    const LABELS = { lead_followup: 'Follow-up', meeting: 'Reunião', task: 'Tarefa', other: 'Outro' };

    const monthNames = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
    const year = window._calYear;
    const month = window._calMonth;

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayStr = new Date().toISOString().split('T')[0];

    contentArea.innerHTML = `
        <div class="cal-wrapper">
            <div class="cal-nav">
                <button class="icon-btn" id="cal-prev"><i data-lucide="chevron-left"></i></button>
                <h2 class="cal-month-title">${monthNames[month]} ${year}</h2>
                <button class="icon-btn" id="cal-next"><i data-lucide="chevron-right"></i></button>
            </div>
            <div class="cal-grid-header">
                <span>Dom</span><span>Seg</span><span>Ter</span><span>Qua</span><span>Qui</span><span>Sex</span><span>Sáb</span>
            </div>
            <div class="cal-grid" id="cal-grid">
                <div class="cal-loading">Carregando lembretes...</div>
            </div>
        </div>
        <div id="cal-modal-overlay" class="cal-modal-overlay" style="display:none;">
            <div class="cal-modal">
                <div class="cal-modal-header">
                    <h3 id="cal-modal-title">Novo Lembrete</h3>
                    <button class="icon-btn" id="cal-modal-close"><i data-lucide="x"></i></button>
                </div>
                <div class="cal-modal-body">
                    <input type="hidden" id="cal-reminder-id">
                    <div class="form-group">
                        <label>Lead / Nome</label>
                        <input type="text" id="cal-lead-name" placeholder="Nome do lead" class="cal-input">
                    </div>
                    <div class="form-group">
                        <label>Tipo</label>
                        <select id="cal-event-type" class="cal-input">
                            <option value="lead_followup">Follow-up de Lead</option>
                            <option value="meeting">Reunião</option>
                            <option value="task">Tarefa</option>
                            <option value="other">Outro</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Horário (opcional)</label>
                        <input type="time" id="cal-time" class="cal-input">
                    </div>
                    <div class="form-group">
                        <label>Nota</label>
                        <textarea id="cal-note" class="cal-input" rows="3" placeholder="Observações..."></textarea>
                    </div>
                </div>
                <div class="cal-modal-footer">
                    <div id="cal-modal-actions-left">
                        <button class="btn-danger" id="cal-delete-btn" style="display:none;">Excluir</button>
                        <button class="btn-secondary" id="cal-done-btn" style="display:none;">Marcar como feito</button>
                    </div>
                    <div style="display:flex;gap:8px;">
                        <button class="btn-secondary" id="cal-cancel-btn">Cancelar</button>
                        <button class="btn-primary" id="cal-save-btn">Salvar</button>
                    </div>
                </div>
            </div>
        </div>
    `;
    refreshIcons();

    // Navigation
    document.getElementById('cal-prev').onclick = () => {
        if (window._calMonth === 0) { window._calMonth = 11; window._calYear--; }
        else window._calMonth--;
        renderCalendario();
    };
    document.getElementById('cal-next').onclick = () => {
        if (window._calMonth === 11) { window._calMonth = 0; window._calYear++; }
        else window._calMonth++;
        renderCalendario();
    };

    // Modal helpers
    const overlay = document.getElementById('cal-modal-overlay');
    const closeModal = () => { overlay.style.display = 'none'; };
    document.getElementById('cal-modal-close').onclick = closeModal;
    document.getElementById('cal-cancel-btn').onclick = closeModal;
    overlay.onclick = e => { if (e.target === overlay) closeModal(); };

    // Fetch reminders for the month
    const firstDate = `${year}-${String(month+1).padStart(2,'0')}-01`;
    const lastDate  = `${year}-${String(month+1).padStart(2,'0')}-${String(daysInMonth).padStart(2,'0')}`;
    const { data: reminders, error } = await supabase
        .from(REMINDERS_TABLE)
        .select('*')
        .gte('reminder_date', firstDate)
        .lte('reminder_date', lastDate)
        .order('reminder_time', { ascending: true, nullsFirst: true });

    const grid = document.getElementById('cal-grid');
    if (error) { console.error('[CRM] Erro calendário:', error); grid.innerHTML = `<p style="color:#ef4444;padding:16px;">Erro ao carregar calendário. Tente novamente.</p>`; return; }

    // Group by day
    const byDay = {};
    (reminders || []).forEach(r => {
        const d = parseInt(r.reminder_date.split('-')[2]);
        if (!byDay[d]) byDay[d] = [];
        byDay[d].push(r);
    });

    // Build grid
    let cells = '';
    for (let i = 0; i < firstDay; i++) cells += `<div class="cal-cell cal-cell-empty"></div>`;
    for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
        const isToday = dateStr === todayStr;
        const dayReminders = byDay[d] || [];
        const pills = dayReminders.map(r => `
            <div class="cal-pill ${r.is_done ? 'cal-pill-done' : ''}"
                 style="background:${COLORS[r.event_type] || COLORS.other}22; border-left:3px solid ${COLORS[r.event_type] || COLORS.other};"
                 data-id="${r.id}" onclick="window._calOpenEdit(event,'${r.id}')">
                ${r.reminder_time ? r.reminder_time.slice(0,5)+' ' : ''}${r.lead_name}
            </div>`).join('');
        cells += `
            <div class="cal-cell ${isToday ? 'cal-cell-today' : ''}" onclick="window._calOpenNew('${dateStr}', event)">
                <span class="cal-day-num ${isToday ? 'cal-today-badge' : ''}">${d}</span>
                <div class="cal-pills">${pills}</div>
            </div>`;
    }
    grid.innerHTML = cells;

    // Open new reminder modal
    window._calOpenNew = (dateStr, e) => {
        if (e.target.classList.contains('cal-pill') || e.target.closest('.cal-pill')) return;
        document.getElementById('cal-reminder-id').value = '';
        document.getElementById('cal-lead-name').value = '';
        document.getElementById('cal-event-type').value = 'lead_followup';
        document.getElementById('cal-time').value = '';
        document.getElementById('cal-note').value = '';
        document.getElementById('cal-modal-title').textContent = `Novo lembrete — ${dateStr.split('-').reverse().join('/')}`;
        document.getElementById('cal-delete-btn').style.display = 'none';
        document.getElementById('cal-done-btn').style.display = 'none';
        overlay.dataset.date = dateStr;
        overlay.style.display = 'flex';
        refreshIcons();
    };

    // Open edit reminder modal
    window._calOpenEdit = (e, id) => {
        e.stopPropagation();
        const r = (reminders || []).find(x => x.id === id);
        if (!r) return;
        document.getElementById('cal-reminder-id').value = r.id;
        document.getElementById('cal-lead-name').value = r.lead_name;
        document.getElementById('cal-event-type').value = r.event_type;
        document.getElementById('cal-time').value = r.reminder_time ? r.reminder_time.slice(0,5) : '';
        document.getElementById('cal-note').value = r.note || '';
        document.getElementById('cal-modal-title').textContent = `Editar — ${r.reminder_date.split('-').reverse().join('/')}`;
        const deleteBtn = document.getElementById('cal-delete-btn');
        const doneBtn = document.getElementById('cal-done-btn');
        deleteBtn.style.display = 'inline-flex';
        doneBtn.style.display = 'inline-flex';
        doneBtn.textContent = r.is_done ? 'Reabrir' : 'Marcar como feito';
        overlay.dataset.date = r.reminder_date;
        overlay.style.display = 'flex';
        refreshIcons();
    };

    // Save
    document.getElementById('cal-save-btn').onclick = async () => {
        const id = document.getElementById('cal-reminder-id').value;
        const lead_name = document.getElementById('cal-lead-name').value.trim();
        if (!lead_name) { alert('Informe o nome do lead.'); return; }
        const payload = {
            lead_name,
            event_type: document.getElementById('cal-event-type').value,
            reminder_date: overlay.dataset.date,
            reminder_time: document.getElementById('cal-time').value || null,
            note: document.getElementById('cal-note').value.trim() || null
        };
        const { error } = id
            ? await supabase.from(REMINDERS_TABLE).update(payload).eq('id', id)
            : await supabase.from(REMINDERS_TABLE).insert(payload);
        if (error) { alert('Erro: ' + error.message); return; }
        closeModal();
        renderCalendario();
    };

    // Delete
    document.getElementById('cal-delete-btn').onclick = async () => {
        const id = document.getElementById('cal-reminder-id').value;
        if (!confirm('Excluir este lembrete?')) return;
        await supabase.from(REMINDERS_TABLE).delete().eq('id', id);
        closeModal();
        renderCalendario();
    };

    // Toggle done
    document.getElementById('cal-done-btn').onclick = async () => {
        const id = document.getElementById('cal-reminder-id').value;
        const r = (reminders || []).find(x => x.id === id);
        if (!r) return;
        await supabase.from(REMINDERS_TABLE).update({ is_done: !r.is_done }).eq('id', id);
        closeModal();
        renderCalendario();
    };
}

init();

// ALERTS & REMINDERS BACKGROUND
window.alertedReminders = window.alertedReminders || new Set();

function startAlarms() {
    setInterval(checkAlarms, 20000); // Check every 20s
    setTimeout(checkAlarms, 2000); 
}

async function checkAlarms() {
    try {
        const now = new Date();
        const localNow = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
        const todayStr = localNow.toISOString().split('T')[0];
        
        const { data: reminders, error } = await supabase
            .from(REMINDERS_TABLE)
            .select('*')
            .eq('reminder_date', todayStr);
            
        if (error || !reminders) {
            if (error) console.error("Alarms fetch error:", error);
            return;
        }

        reminders.forEach(r => {
            if (!r.reminder_time || window.alertedReminders.has(r.id) || r.is_done) return;
            
            const [h, m] = r.reminder_time.split(':');
            const eventTime = new Date();
            eventTime.setHours(parseInt(h, 10), parseInt(m, 10), 0, 0);
            
            const diffMs = eventTime - now;
            const diffMins = Math.floor(diffMs / 60000);
            
            // Alert in 15min window and tolerance of 5min late
            if (diffMins >= -5 && diffMins <= 15) {
                window.alertedReminders.add(r.id);
                showReminderPopup(r);
            }
        });
    } catch (e) {
        console.error("Erro na rotina de alertas:", e);
    }
}

function showReminderPopup(reminder) {
    const popupId = 'alarm-' + reminder.id;
    if (document.getElementById(popupId)) return;
    
    // Adiciona CSS para o alerta se não existir
    if (!document.getElementById('alert-style')) {
        const style = document.createElement('style');
        style.id = 'alert-style';
        style.textContent = `
            @keyframes slideInRight {
                from { transform: translateX(100%); opacity: 0; }
                to { transform: translateX(0); opacity: 1; }
            }
            .crm-alert-msg {
                position: fixed; top: 20px; right: 20px; background: var(--bg-main, #1e293b); 
                border: 1px solid #3b82f6; border-left: 4px solid #3b82f6; color: #f8fafc; 
                padding: 15px 20px; border-radius: 6px; z-index: 9999; 
                box-shadow: 0 4px 15px rgba(0,0,0,0.5); min-width: 280px; max-width: 350px; 
                animation: slideInRight 0.3s ease; display: flex; flex-direction: column; 
                gap: 8px; transition: opacity 0.3s ease;
            }
        `;
        document.head.appendChild(style);
    }

    const div = document.createElement('div');
    div.id = popupId;
    div.className = 'crm-alert-msg';
    
    const tipoMap = { lead_followup: 'Follow-up', meeting: 'Reunião', task: 'Tarefa', other: 'Outro' };
    const eventName = tipoMap[reminder.event_type] || reminder.event_type;

    div.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:flex-start;">
            <div style="font-weight:bold; color:#3b82f6; display:flex; align-items:center; gap:6px;">
                <i data-lucide="bell-ring" style="width:16px;height:16px;"></i> Lembrete Importante
            </div>
            <button class="icon-btn" onclick="this.closest('.crm-alert-msg').remove()" style="padding:0; margin:0;"><i data-lucide="x" style="width:16px;height:16px;"></i></button>
        </div>
        <div>
            <div style="font-weight:600; font-size:1rem;">${reminder.reminder_time.slice(0,5)} — ${reminder.lead_name}</div>
            <div style="font-size:0.85rem; color:#94a3b8; font-weight:500;">${eventName}</div>
        </div>
        ${reminder.note ? `<div style="font-size:0.8rem; background:rgba(255,255,255,0.05); padding:8px; border-radius:4px; margin-top:4px;">${reminder.note}</div>` : ''}
    `;
    
    document.body.appendChild(div);
    if (typeof refreshIcons === 'function') refreshIcons();
    
    // Auto remove after 15 minutes unless manually closed
    setTimeout(() => { if (div.parentNode) div.remove(); }, 15 * 60000);
}

// ═══════════════════════════════════════════════════════════════
// LIVE CHAT MODULE
// ═══════════════════════════════════════════════════════════════

const CHAT_CONV_TABLE = 'chat_conversations';
const CHAT_MSG_TABLE = 'chat_messages';

let _liveCurrentConv = null;
let _liveChatChannel = null;
let _liveChatConvChannel = null;
let _liveNotifSound = null;

// Notif sound (generated tone)
function _playNotifSound() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.value = 880;
        osc.type = 'sine';
        gain.gain.value = 0.15;
        osc.start();
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
        osc.stop(ctx.currentTime + 0.35);
    } catch(e) {}
}

async function renderLiveChat() {
    contentArea.innerHTML = `
        <div class="livechat-container">
            <aside class="livechat-list" id="livechat-list">
                <div class="livechat-list-header">
                    <h3>Conversas</h3>
                    <span class="livechat-count" id="livechat-count">0</span>
                </div>
                <div id="livechat-conversations" style="flex:1; overflow-y:auto;">
                    <div style="padding:20px; text-align:center; color:#64748b">Buscando conversas...</div>
                </div>
            </aside>
            <section class="livechat-window">
                <div class="livechat-chat-header" id="livechat-chat-header" style="display:none;">
                    <div class="livechat-chat-header-info">
                        <div class="livechat-visitor-avatar" id="lc-visitor-avatar">V</div>
                        <div>
                            <div class="livechat-visitor-name" id="lc-visitor-name">Visitante</div>
                            <div class="livechat-visitor-meta" id="lc-visitor-meta"></div>
                        </div>
                    </div>
                    <div class="livechat-chat-header-actions">
                        <div class="livechat-mode-toggle" id="lc-mode-toggle">
                            <button class="lc-mode-btn lc-mode-ai active" id="lc-btn-ai" title="IA Mariana respondendo">
                                <i data-lucide="bot"></i> IA
                            </button>
                            <button class="lc-mode-btn lc-mode-human" id="lc-btn-human" title="Você assume a conversa">
                                <i data-lucide="user"></i> Humano
                            </button>
                        </div>
                        <button class="icon-btn lc-resolve-btn" id="lc-resolve-btn" title="Encerrar conversa">
                            <i data-lucide="check-circle"></i>
                        </button>
                    </div>
                </div>
                <div class="livechat-messages" id="livechat-messages">
                    <div class="livechat-empty-state">
                        <i data-lucide="message-circle" style="width:48px;height:48px;color:#94a3b8;"></i>
                        <p>Selecione uma conversa para visualizar</p>
                    </div>
                </div>
                <div class="livechat-input-bar" id="livechat-input-bar" style="display:none;">
                    <textarea id="livechat-input" class="livechat-textarea" placeholder="Digite sua mensagem... (Enter para enviar)" rows="1"></textarea>
                    <button id="livechat-send" class="livechat-send-btn"><i data-lucide="send"></i></button>
                </div>
            </section>
        </div>
    `;

    // Events
    document.getElementById('livechat-send')?.addEventListener('click', _lcSendMessage);
    document.getElementById('livechat-input')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); _lcSendMessage(); }
    });
    document.getElementById('lc-btn-ai')?.addEventListener('click', () => _lcToggleMode('ai_mode'));
    document.getElementById('lc-btn-human')?.addEventListener('click', () => _lcToggleMode('human_mode'));
    document.getElementById('lc-resolve-btn')?.addEventListener('click', _lcResolveConversation);

    await _lcFetchConversations();
    _lcSetupRealtime();
    refreshIcons();
}

async function _lcFetchConversations() {
    try {
        const { data, error } = await supabase
            .from(CHAT_CONV_TABLE)
            .select('*')
            .neq('status', 'resolved')
            .order('updated_at', { ascending: false });

        if (error) throw error;

        const container = document.getElementById('livechat-conversations');
        const countEl = document.getElementById('livechat-count');
        if (!container) return;

        if (countEl) countEl.textContent = data?.length || 0;

        if (!data || data.length === 0) {
            container.innerHTML = '<div style="padding:20px; text-align:center; color:#64748b">Nenhuma conversa ativa.</div>';
            return;
        }

        container.innerHTML = data.map(conv => {
            const initial = (conv.visitor_name || 'V').charAt(0).toUpperCase();
            const statusClass = conv.status === 'human_mode' ? 'lc-status-human' : conv.status === 'ai_mode' ? 'lc-status-ai' : 'lc-status-resolved';
            const statusLabel = conv.status === 'human_mode' ? '👨‍💼 Humano' : conv.status === 'ai_mode' ? '🤖 IA' : '✅ Resolvida';
            const time = new Date(conv.updated_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            const unread = conv.unread_count > 0 ? `<span class="lc-unread-badge">${conv.unread_count}</span>` : '';
            const activeClass = _liveCurrentConv === conv.id ? 'active' : '';

            return `
                <div class="lc-conv-item ${activeClass}" data-conv-id="${conv.id}" onclick="window._lcOpenConversation('${conv.id}')">
                    <div class="lc-conv-avatar">${initial}</div>
                    <div class="lc-conv-info">
                        <div class="lc-conv-name">
                            <span>${escapeHtml(conv.visitor_name || 'Visitante')}</span>
                            <span class="lc-conv-time">${time}</span>
                        </div>
                        <div class="lc-conv-meta">
                            <span class="lc-status-badge ${statusClass}">${statusLabel}</span>
                            ${unread}
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        // Update nav badge
        const totalUnread = data.reduce((sum, c) => sum + (c.unread_count || 0), 0);
        const navBadge = document.getElementById('livechat-badge');
        if (navBadge) {
            if (totalUnread > 0) {
                navBadge.textContent = totalUnread;
                navBadge.style.display = 'inline-flex';
            } else {
                navBadge.style.display = 'none';
            }
        }

    } catch (err) {
        console.error('[LiveChat] Erro ao buscar conversas:', err);
    }
}

window._lcOpenConversation = async (convId) => {
    _liveCurrentConv = convId;

    // Mark as read
    await supabase.from(CHAT_CONV_TABLE).update({ unread_count: 0 }).eq('id', convId);

    // Highlight in list
    document.querySelectorAll('.lc-conv-item').forEach(el => el.classList.remove('active'));
    const activeEl = document.querySelector(`[data-conv-id="${convId}"]`);
    if (activeEl) activeEl.classList.add('active');

    // Get conversation + messages
    const [convRes, msgRes] = await Promise.all([
        supabase.from(CHAT_CONV_TABLE).select('*').eq('id', convId).single(),
        supabase.from(CHAT_MSG_TABLE).select('*').eq('conversation_id', convId).order('created_at', { ascending: true })
    ]);

    const conv = convRes.data;
    const messages = msgRes.data || [];

    // Update header
    const header = document.getElementById('livechat-chat-header');
    const inputBar = document.getElementById('livechat-input-bar');
    if (header) header.style.display = 'flex';
    if (inputBar) inputBar.style.display = 'flex';

    const avatarEl = document.getElementById('lc-visitor-avatar');
    const nameEl = document.getElementById('lc-visitor-name');
    const metaEl = document.getElementById('lc-visitor-meta');
    if (avatarEl) avatarEl.textContent = (conv?.visitor_name || 'V').charAt(0).toUpperCase();
    if (nameEl) nameEl.textContent = conv?.visitor_name || 'Visitante';
    if (metaEl) {
        const parts = [];
        if (conv?.visitor_email) parts.push(conv.visitor_email);
        if (conv?.page_url) parts.push(conv.page_url);
        metaEl.textContent = parts.join(' • ') || 'Widget do site';
    }

    // Update mode toggle
    _lcUpdateModeUI(conv?.status || 'ai_mode');

    // Render messages
    const msgContainer = document.getElementById('livechat-messages');
    if (msgContainer) {
        msgContainer.innerHTML = messages.map(msg => _lcRenderMessage(msg)).join('');
        msgContainer.scrollTop = msgContainer.scrollHeight;
    }

    refreshIcons();
    _lcFetchConversations(); // refresh unread counts
};

function _lcRenderMessage(msg) {
    const isVisitor = msg.sender_type === 'visitor';
    const isHuman = msg.sender_type === 'human';
    const isAI = msg.sender_type === 'ai';

    const senderIcon = isVisitor ? 'user' : isHuman ? 'headphones' : 'bot';
    const senderLabel = isVisitor ? 'Visitante' : isHuman ? 'Você (Humano)' : 'IA Mariana';
    const bubbleClass = isVisitor ? 'lc-bubble-visitor' : isHuman ? 'lc-bubble-human' : 'lc-bubble-ai';
    const alignClass = isVisitor ? 'lc-msg-right' : 'lc-msg-left';
    const time = new Date(msg.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    return `
        <div class="lc-message ${alignClass}">
            <div class="lc-msg-sender">
                <i data-lucide="${senderIcon}" style="width:12px;height:12px;"></i>
                ${senderLabel}
            </div>
            <div class="lc-msg-bubble ${bubbleClass}">${escapeHtml(msg.content)}</div>
            <div class="lc-msg-time">${time}</div>
        </div>
    `;
}

async function _lcSendMessage() {
    const input = document.getElementById('livechat-input');
    const text = input?.value.trim();
    if (!text || !_liveCurrentConv) return;

    input.value = '';

    try {
        const { data, error } = await supabase.from(CHAT_MSG_TABLE).insert({
            conversation_id: _liveCurrentConv,
            sender_type: 'human',
            sender_name: 'Atendente',
            content: text
        }).select();

        if (error) throw error;
        if (data && data[0]) {
            const msgContainer = document.getElementById('livechat-messages');
            if (msgContainer) {
                msgContainer.insertAdjacentHTML('beforeend', _lcRenderMessage(data[0]));
                msgContainer.scrollTop = msgContainer.scrollHeight;
                refreshIcons();
            }
        }
    } catch (err) {
        console.error('[LiveChat] Erro ao enviar:', err);
    }
}

async function _lcToggleMode(newStatus) {
    if (!_liveCurrentConv) return;
    try {
        await supabase.from(CHAT_CONV_TABLE)
            .update({ status: newStatus })
            .eq('id', _liveCurrentConv);
        _lcUpdateModeUI(newStatus);
        _lcFetchConversations();
    } catch (err) {
        console.error('[LiveChat] Erro ao mudar modo:', err);
    }
}

function _lcUpdateModeUI(status) {
    const btnAI = document.getElementById('lc-btn-ai');
    const btnHuman = document.getElementById('lc-btn-human');
    if (btnAI && btnHuman) {
        btnAI.classList.toggle('active', status === 'ai_mode');
        btnHuman.classList.toggle('active', status === 'human_mode');
    }
}

async function _lcResolveConversation() {
    if (!_liveCurrentConv) return;
    if (!confirm('Deseja encerrar esta conversa?')) return;
    try {
        await supabase.from(CHAT_CONV_TABLE)
            .update({ status: 'resolved' })
            .eq('id', _liveCurrentConv);
        _liveCurrentConv = null;
        await _lcFetchConversations();
        document.getElementById('livechat-chat-header').style.display = 'none';
        document.getElementById('livechat-input-bar').style.display = 'none';
        document.getElementById('livechat-messages').innerHTML = `
            <div class="livechat-empty-state">
                <i data-lucide="check-circle" style="width:48px;height:48px;color:#22c55e;"></i>
                <p>Conversa encerrada com sucesso</p>
            </div>
        `;
        refreshIcons();
    } catch (err) {
        console.error('[LiveChat] Erro ao resolver:', err);
    }
}

function _lcSetupRealtime() {
    // Clean previous subscriptions
    if (_liveChatChannel) supabase.removeChannel(_liveChatChannel);
    if (_liveChatConvChannel) supabase.removeChannel(_liveChatConvChannel);

    // Listen for new messages
    _liveChatChannel = supabase.channel('livechat-messages')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: CHAT_MSG_TABLE }, (payload) => {
            const newMsg = payload.new;
            // If we're viewing this conversation, append it
            if (_liveCurrentConv === newMsg.conversation_id && newMsg.sender_type !== 'human') {
                const msgContainer = document.getElementById('livechat-messages');
                if (msgContainer) {
                    msgContainer.insertAdjacentHTML('beforeend', _lcRenderMessage(newMsg));
                    msgContainer.scrollTop = msgContainer.scrollHeight;
                    refreshIcons();
                }
                // Mark as read since we're viewing
                supabase.from(CHAT_CONV_TABLE).update({ unread_count: 0 }).eq('id', newMsg.conversation_id);
            }

            // Play notification for visitor messages
            if (newMsg.sender_type === 'visitor') {
                _playNotifSound();
            }

            // Refresh conversation list
            _lcFetchConversations();
        })
        .subscribe();

    // Listen for conversation updates (new conversations, status changes)
    _liveChatConvChannel = supabase.channel('livechat-convs')
        .on('postgres_changes', { event: '*', schema: 'public', table: CHAT_CONV_TABLE }, () => {
            _lcFetchConversations();
        })
        .subscribe();
}

