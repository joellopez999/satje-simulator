import { createClient, SupabaseClient } from '@supabase/supabase-js'

// Configuración dinámica para desarrollo y producción.
// - Navegador: habla con el propio satje (/rest/v1), que exige sesión y filtra tablas
//   (app/rest/v1/[...path]/route.ts). Así la API de Supabase no queda expuesta a internet.
//   Si NEXT_PUBLIC_SUPABASE_DIRECT=1, usa NEXT_PUBLIC_SUPABASE_URL directo (comportamiento antiguo).
// - Servidor (rutas de API): usa SUPABASE_INTERNAL_URL, o NEXT_PUBLIC_SUPABASE_URL si no está.
const isBrowser = typeof window !== 'undefined'
const supabaseUrl = isBrowser
  ? (process.env.NEXT_PUBLIC_SUPABASE_DIRECT === '1'
      ? (process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost:8000')
      : window.location.origin)
  : (process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost:8000')
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'

// Singleton pattern for Supabase clients to avoid multiple instances in dev
const globalForSupabase = global as unknown as {
  supabase: SupabaseClient
  supabaseAdmin: SupabaseClient
}

// Cliente de Supabase para operaciones del cliente
export const supabase = globalForSupabase.supabase || createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true
  }
})

// Cliente con service role para operaciones administrativas
export const supabaseAdmin = globalForSupabase.supabaseAdmin || createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

if (process.env.NODE_ENV !== 'production') {
  globalForSupabase.supabase = supabase
  globalForSupabase.supabaseAdmin = supabaseAdmin
}

