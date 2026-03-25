# CRM Leads — Add PDF Export for Tarefas

## Context

This is a CRM system (CRM FVC) built with Antigravity + Claude + Supabase. The "Leads" screen already has a **CSV export button** for the `cobranca` table. The goal is to add a **PDF export button** alongside the existing CSV button, which exports all records from the `tarefas` table.

---

## Tarefas Table Structure

Table name: `tarefas`

| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| created_at | timestamptz | creation date |
| session_id | text | linked WhatsApp session / lead |
| descricao | text | task description |
| data_limite | date | deadline (format DD/MM/YYYY in the PDF) |
| status | text | task status (e.g. "pendente", "concluída") |

---

## What Needs to Be Added

### 1. PDF Export button

Add a button labeled **"Exportar PDF"** next to the existing "Exportar CSV" button. It must:
- Match the visual style of the existing CSV button (same size, same position row, different color — use a red or coral accent to differentiate from CSV)
- Show a loading state while fetching and generating the PDF
- Trigger the PDF generation and download automatically on click

### 2. PDF Generation (client-side, no backend required)

Use the **jsPDF** library with **jsPDF-AutoTable** plugin for generating the PDF entirely on the client side:

```js
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
```

Install if not present:
```bash
npm install jspdf jspdf-autotable
```

### 3. PDF Content and Layout

The generated PDF must contain:

**Header section:**
- Title: "Relatório de Tarefas — CRM FVC"
- Subtitle: "Gerado em: DD/MM/YYYY HH:mm" (current date and time)
- Total count: "Total de tarefas: N"

**Data table with columns:**
| # | Descrição | Session ID | Status | Data Limite | Criado em |
|---|---|---|---|---|---|

Table styling:
- Alternating row colors (light gray / white)
- Header row with dark background and white text
- Status column with color-coded text: "concluída" = green, "pendente" = amber, anything else = gray
- Dates formatted as DD/MM/YYYY
- Wrap long text in the "Descrição" column

**Footer:**
- Page number on each page: "Página X de Y"
- "CRM FVC — Exportado em DD/MM/YYYY" on the bottom left

**PDF settings:**
- Format: A4, landscape orientation (to fit all columns comfortably)
- Font: Helvetica
- File name: `tarefas_YYYY-MM-DD.pdf`

### 4. Data Fetching

Fetch all records from `tarefas` sorted by `data_limite` ascending (soonest deadline first):

```js
const { data, error } = await supabase
  .from('tarefas')
  .select('*')
  .order('data_limite', { ascending: true })
```

---

## Responsiveness — MANDATORY

> All UI changes in this project must be fully responsive.

- The export buttons row must wrap gracefully on smaller screens (use `flex-wrap`)
- On mobile, buttons should be full-width stacked vertically
- Use Tailwind CSS responsive prefixes (`sm:`, `md:`, `lg:`) throughout

---

## UX Details

- While generating, show a spinner inside the button and disable it to prevent double-clicks
- If the fetch returns 0 records, show a toast or alert: "Nenhuma tarefa encontrada para exportar."
- If there is a Supabase error, show: "Erro ao buscar tarefas. Tente novamente."
- The CSV export button must remain untouched and fully functional

---

## Stack

- React with hooks (useState)
- Tailwind CSS (dark theme, consistent with existing CRM)
- Supabase JS client v2 (`import { supabase } from '@/lib/supabase'`)
- jsPDF + jsPDF-AutoTable for PDF generation

Return only the updated component code for the "Leads" screen with the PDF export feature added, ready to use.
