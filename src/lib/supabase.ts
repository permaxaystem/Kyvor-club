import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { env, isSupabaseConfigured } from './env'

/**
 * Cliente Supabase do navegador (chave anon + RLS).
 * Tipos de domínio em `src/types/domain.ts` (mantidos alinhados às migrations).
 * Fica `null` enquanto as credenciais não forem configuradas no .env.local,
 * para o app abrir e mostrar o aviso de configuração em vez de quebrar.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(env.VITE_SUPABASE_URL!, env.VITE_SUPABASE_ANON_KEY!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error('Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env.local.')
  }
  return supabase
}
