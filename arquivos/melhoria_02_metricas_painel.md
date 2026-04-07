# Melhoria 02 — Métricas avançadas no painel

## Contexto

O painel atual do CRM FVC exibe 4 cards fixos (leads em negociação, mensagens 24h, mensagens 30d, volume total) e dois gráficos (atividade por dia e distribuição de leads). Esta melhoria adiciona uma nova seção abaixo dos gráficos existentes com 4 métricas de performance baseadas nos últimos 30 dias.

---

## Arquitetura

### Onde os dados vivem

| Dado | Tabela | Campo |
|---|---|---|
| Histórico de conversas | `n8n_chat_histories` (PostgreSQL) | `session_id`, `created_at`, `message` |
| Conversões (pagamentos) | `cobranca` (Supabase) | `pago`, `telefone`, `created_at` |
| Leads ativos | `n8n_chat_histories` | `session_id` distinct |

### Regra de conversão
Um lead **converteu** quando `pago = true` na tabela `cobranca`.

### Período padrão
Todos os cálculos consideram os **últimos 30 dias** a partir da data atual.

---

## Métricas a implementar

### 1. Taxa de conversão

**Definição:** percentual de leads únicos que chegaram ao `pago = true` nos últimos 30 dias em relação ao total de leads únicos que iniciaram conversa no mesmo período.

**Query PostgreSQL — total de leads únicos (30d):**
```sql
SELECT COUNT(DISTINCT session_id) AS total_leads
FROM n8n_chat_histories
WHERE created_at >= NOW() - INTERVAL '30 days';
```

**Query Supabase — leads que converteram (30d):**
```sql
SELECT COUNT(*) AS total_convertidos
FROM cobranca
WHERE pago = true
  AND created_at >= NOW() - INTERVAL '30 days';
```

**Cálculo no frontend:**
```javascript
const taxaConversao = total_leads > 0
  ? ((total_convertidos / total_leads) * 100).toFixed(1) + '%'
  : '0%';
```

**Exibição:** `4.2%` com subtítulo `Leads → Pagamentos (30d)`

---

### 2. Taxa de resolução da IA

**Definição:** percentual de conversas em que a Mariana chegou ao marcador `#DADOS_COLETADOS` (lead fechou) ou encerrou naturalmente, sem necessidade de intervenção humana — calculado sobre o total de conversas iniciadas nos últimos 30 dias.

**Query PostgreSQL:**
```sql
WITH conversas AS (
  SELECT
    session_id,
    MAX(CASE WHEN message::text LIKE '%#DADOS_COLETADOS%' THEN 1 ELSE 0 END) AS fechou,
    COUNT(*) AS total_msgs
  FROM n8n_chat_histories
  WHERE created_at >= NOW() - INTERVAL '30 days'
  GROUP BY session_id
)
SELECT
  COUNT(*) AS total_conversas,
  SUM(fechou) AS resolvidas_ia,
  ROUND(SUM(fechou)::numeric / NULLIF(COUNT(*), 0) * 100, 1) AS taxa_resolucao
FROM conversas;
```

**Exibição:** `94.3%` com subtítulo `Resolvidas pela IA (30d)`

---

### 3. Horário de pico

**Definição:** hora do dia com maior volume de mensagens recebidas de leads nos últimos 30 dias.

**Query PostgreSQL:**
```sql
SELECT
  EXTRACT(HOUR FROM created_at) AS hora,
  COUNT(*) AS total_msgs
FROM n8n_chat_histories
WHERE created_at >= NOW() - INTERVAL '30 days'
  AND message->>'type' = 'human'
GROUP BY hora
ORDER BY total_msgs DESC
LIMIT 1;
```

**Exibição:** `10h` com subtítulo `Pico de conversas (30d)`

---

### 4. Tempo médio por conversa

**Definição:** média de tempo em minutos entre a primeira e a última mensagem de cada conversa nos últimos 30 dias.

**Query PostgreSQL:**
```sql
SELECT
  ROUND(
    AVG(
      EXTRACT(EPOCH FROM (MAX(created_at) - MIN(created_at))) / 60
    )::numeric,
    0
  ) AS tempo_medio_minutos
FROM n8n_chat_histories
WHERE created_at >= NOW() - INTERVAL '30 days'
GROUP BY session_id
HAVING COUNT(*) > 1;
```

**Exibição:** `42 min` com subtítulo `Duração média por conversa (30d)`

---

## Layout no painel

Adicionar **abaixo dos gráficos existentes** uma nova seção com header e 4 cards em linha:

```
┌─────────────────────────────────────────────────────────────────┐
│  Performance da IA                              Últimos 30 dias  │
├───────────────┬───────────────┬───────────────┬─────────────────┤
│ Taxa de       │ Resolução     │ Horário       │ Tempo médio     │
│ Conversão     │ da IA         │ de Pico       │ por Conversa    │
│               │               │               │                 │
│    4.2%       │   94.3%       │    10h        │    42 min       │
│               │               │               │                 │
│ Leads →       │ Resolvidas    │ Pico de       │ Duração média   │
│ Pagamentos    │ pela IA (30d) │ conversas     │ por conversa    │
└───────────────┴───────────────┴───────────────┴─────────────────┘
```

### Estrutura HTML/CSS sugerida

```html
<!-- Seção Performance da IA -->
<div class="section-header">
  <h2>Performance da IA</h2>
  <span class="period-badge">Últimos 30 dias</span>
</div>

<div class="metrics-grid">

  <!-- Card 1: Taxa de conversão -->
  <div class="metric-card">
    <div class="metric-icon">📈</div>
    <div class="metric-value">{{ taxaConversao }}</div>
    <div class="metric-label">Taxa de Conversão</div>
    <div class="metric-sublabel">Leads → Pagamentos (30d)</div>
  </div>

  <!-- Card 2: Resolução da IA -->
  <div class="metric-card">
    <div class="metric-icon">🤖</div>
    <div class="metric-value">{{ taxaResolucao }}</div>
    <div class="metric-label">Resolução da IA</div>
    <div class="metric-sublabel">Resolvidas pela IA (30d)</div>
  </div>

  <!-- Card 3: Horário de pico -->
  <div class="metric-card">
    <div class="metric-icon">⏰</div>
    <div class="metric-value">{{ horarioPico }}</div>
    <div class="metric-label">Horário de Pico</div>
    <div class="metric-sublabel">Pico de conversas (30d)</div>
  </div>

  <!-- Card 4: Tempo médio -->
  <div class="metric-card">
    <div class="metric-icon">⏱️</div>
    <div class="metric-value">{{ tempoMedio }}</div>
    <div class="metric-label">Tempo Médio</div>
    <div class="metric-sublabel">Duração por conversa (30d)</div>
  </div>

</div>
```

### CSS sugerido (compatível com o tema escuro do CRM FVC)

```css
.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 32px 0 16px;
}

.section-header h2 {
  font-size: 16px;
  font-weight: 600;
  color: #ffffff;
}

.period-badge {
  font-size: 12px;
  color: #888;
  background: rgba(255,255,255,0.06);
  padding: 4px 10px;
  border-radius: 12px;
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-bottom: 32px;
}

.metric-card {
  background: #1e2a35;
  border: 1px solid rgba(255,255,255,0.08);
  border-radius: 12px;
  padding: 20px;
}

.metric-icon {
  font-size: 20px;
  margin-bottom: 12px;
}

.metric-value {
  font-size: 28px;
  font-weight: 700;
  color: #ffffff;
  margin-bottom: 6px;
}

.metric-label {
  font-size: 13px;
  font-weight: 600;
  color: #cccccc;
  margin-bottom: 2px;
}

.metric-sublabel {
  font-size: 11px;
  color: #1A73E8;
}
```

---

## Endpoint de API sugerido

Criar um endpoint único no backend do CRM que retorna todas as métricas de uma vez, evitando múltiplas chamadas:

```
GET /api/metrics/performance?period=30d
```

**Resposta esperada:**
```json
{
  "period": "30d",
  "taxa_conversao": "4.2%",
  "taxa_resolucao": "94.3%",
  "horario_pico": "10h",
  "tempo_medio": "42 min",
  "generated_at": "2026-03-27T14:00:00Z"
}
```

---

## Validação

Após implementação, verificar:

- [ ] Os 4 cards aparecem abaixo dos gráficos existentes
- [ ] Os valores são calculados sobre os últimos 30 dias
- [ ] Taxa de conversão usa `pago = true` como critério
- [ ] Cards existentes (leads em negociação, mensagens 24h, 30d, volume) continuam intactos
- [ ] Layout responsivo mantido em telas menores

---

## Dependências

- Acesso de leitura ao PostgreSQL (`n8n_chat_histories`) — já existente
- Acesso de leitura ao Supabase (`cobranca`) — já existente
- Nenhum workflow do n8n é alterado

---

*CRM FVC — Felipe Viccari Advocacia | Melhoria 02 | v1.0*
