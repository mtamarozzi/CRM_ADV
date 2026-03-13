import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

console.log("🔍 Diagnóstico Supabase:", { 
    urlFound: !!supabaseUrl, 
    keyFound: !!supabaseAnonKey,
    urlPrefix: supabaseUrl ? supabaseUrl.slice(0, 10) + "..." : "vazio"
})

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
