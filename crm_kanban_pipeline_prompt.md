# CRM Kanban Pipeline — Conversão Screen

## Context

This is a CRM system (CRM FVC) built with Antigravity + Claude + Supabase. The current "Conversão" screen shows leads grouped in a basic list layout. The goal is to replace it with a fully functional **Kanban pipeline board**, where each lead is an individual card that can be moved between pipeline stages.

The existing data comes from the Supabase table **`cobranca`**, which already has the following columns:

| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| nome | text | lead full name |
| telefone | text | phone number |
| cpf | text | Brazilian tax ID |
| email | text | email address |
| plano | text | service plan |
| valor | numeric | deal value |
| pago | bool | payment status |
| contrato_id | text | contract reference |
| contrato_assinado | bool | contract signed? |
| resumo_ia | text | AI-generated summary |
| pipeline_stage | text | current Kanban stage |
| created_at | timestamptz | insertion date |

---

## Goal

Rebuild the "Conversão" screen as a **Kanban pipeline board** with the following pipeline stages (columns):

1. **Novo Lead** — lead just entered the system
2. **Em Contato** — salesperson has reached out
3. **Proposta Enviada** — proposal was sent
4. **Aguardando Pagamento** — waiting for payment confirmation
5. **Pagamento Confirmado** — deal closed, payment received
6. **Perdido** — lead did not convert

Each column must show a **badge with the count** of cards in that stage.

---

## Card Design

Each lead card must display:

- **nome** (bold, prominent)
- **telefone** (secondary info, with phone icon)
- **cpf** (subtle, smaller text)
- **created_at** formatted as DD/MM/YYYY
- **resumo_ia** — displayed as a highlighted block with a purple left border, italic text, labeled "Resumo da IA:" (only if the field is not null)
- **plano** — shown as a small badge (e.g. "Plano Premium")
- **valor** — formatted as BRL currency (e.g. R$ 299,00)
- **contrato_assinado** — show a green "Contrato assinado" badge if true
- A **kebab menu (⋯)** with options: Edit, Move to stage, Delete

Card accent color per stage:
- Novo Lead = gray
- Em Contato = blue
- Proposta Enviada = amber
- Aguardando Pagamento = orange
- Pagamento Confirmado = green
- Perdido = red

---

## Features

1. **Drag and drop** between columns to move a lead to a different stage (use @dnd-kit/core or react-beautiful-dnd)
2. **Add new lead** button at the top of each column (+ NOVO LEAD)
3. Clicking "+ NOVO LEAD" opens a modal with fields: nome, telefone, cpf, email, plano, valor
4. Clicking an existing card opens a **detail modal** showing all lead info and allowing editing of all fields
5. Stage changes must be **persisted in Supabase**: `supabase.from('cobranca').update({ pipeline_stage: newStage }).eq('id', leadId)`
6. Show a **loading skeleton** while fetching data from Supabase
7. Show **empty state** message when a column has no cards ("Sem leads nesta etapa")
8. Each column is **independently scrollable** when cards overflow vertically

---

## Supabase Integration

```js
// Fetch all leads
const { data } = await supabase
  .from('cobranca')
  .select('*')
  .order('created_at', { ascending: false })

// Update pipeline stage on drag-and-drop
await supabase
  .from('cobranca')
  .update({ pipeline_stage: newStage })
  .eq('id', leadId)

// Insert new lead
await supabase
  .from('cobranca')
  .insert({ nome, telefone, cpf, email, plano, valor, pipeline_stage: 'Novo Lead' })

// Delete lead
await supabase
  .from('cobranca')
  .delete()
  .eq('id', leadId)
```

> Leads with `pipeline_stage` as null or empty should default to the "Novo Lead" column.

---

## Design Reference

```
| Novo Lead (+)     | Em Contato (+)    | Proposta Enviada (+) | ... |
|-------------------|-------------------|----------------------|-----|
| [Lead Card]       | [Lead Card]       | [Lead Card]          |     |
| [Lead Card]       |                   |                      |     |
```

- Dark theme consistent with the existing CRM
- Columns have a subtle rounded container with a header
- Cards have rounded corners and clear visual hierarchy
- Stage badge in column header (colored pill with count)

---

## Responsiveness — MANDATORY

> All UI changes in this project must be fully responsive.

- **Desktop (≥1024px):** All columns displayed side by side with horizontal scroll if needed
- **Tablet (768px–1023px):** Show 2–3 columns, horizontal scroll for remaining columns
- **Mobile (<768px):** Show 1 column at a time with tab navigation between stages; cards stack vertically and are full width
- Use Tailwind CSS responsive prefixes (`sm:`, `md:`, `lg:`) throughout
- Touch-friendly drag and drop on mobile
- Modals must be full-screen on mobile

---

## Stack

- React with hooks (useState, useEffect, useCallback)
- Tailwind CSS (dark theme, consistent with existing CRM)
- @dnd-kit/core + @dnd-kit/sortable for drag and drop
- Supabase JS client v2 (`import { supabase } from '@/lib/supabase'`)

Return only the complete component code, ready to use.
