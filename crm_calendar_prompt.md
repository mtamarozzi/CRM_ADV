# CRM Calendar Component — Antigravity Prompt

Build a React CRM Calendar component fully integrated with Supabase as the database.

## Context

This calendar is part of a CRM system. The main use case is: a lead contacts the salesperson and asks to be reminded on a specific date to learn about the services offered. The salesperson clicks the desired date, registers the lead's name and a note, and the system displays the reminder on the correct day.

## Supabase Table

Table name: `crm_reminders`

| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| lead_name | text | not null |
| event_type | text | 'lead_followup', 'meeting', 'task', 'other' |
| reminder_date | date | format YYYY-MM-DD |
| reminder_time | time | nullable |
| note | text | nullable |
| is_done | boolean | default false |
| created_at | timestamptz | |
| user_id | uuid | nullable |

## Features

1. Monthly calendar view with previous/next month navigation
2. On clicking any day, open a modal to add a new reminder
3. Modal fields: lead name, event type (dropdown), time (optional), note (textarea)
4. Reminders are fetched from Supabase and displayed inside the correct day cell
5. Color coding: lead_followup = blue, meeting = green, task = amber, other = gray
6. Clicking an existing reminder opens an edit/delete modal
7. Mark reminder as done (strike-through or check icon)
8. Highlight today's date visually
9. Show a loading state while fetching from Supabase
10. Handle and display errors from Supabase gracefully

## Supabase Integration

- Use the existing Supabase client from the project: `import { supabase } from '@/lib/supabase'`
- Fetch all reminders for the current month on load and when the month changes
- Insert new reminders with `supabase.from('crm_reminders').insert()`
- Update with `.update()`, delete with `.delete()`
- Filter by `reminder_date` between first and last day of the displayed month

## Design

- Clean and professional, consistent with a CRM dashboard
- Use Tailwind CSS for styling
- Modal with dark overlay background
- Responsive layout
- Semantic colors per event type

## Stack

- React with hooks (useState, useEffect)
- Tailwind CSS
- Supabase JS client v2

Return only the complete component code, ready to use.
