import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { SessionProfile } from '@/types'

/**
 * Carrega o perfil mínimo para decisões de rota.
 * A tabela `profiles` e a view `v_session_profile` são criadas na Fase 2.
 * Até lá, a função retorna null e os guards aplicam o padrão seguro (negar).
 *
 * IMPORTANTE: o `role` aqui serve só para a UI. A autorização real é feita no
 * backend (RLS + função is_admin() + checagem nas Edge Functions).
 */
/** Evita tela de carregamento infinita se a rede travar. */
const PROFILE_TIMEOUT_MS = 8000

export async function fetchSessionProfile(userId: string): Promise<SessionProfile | null> {
  if (!supabase) return null
  try {
    // Cliente sem tipos até `src/types/database.ts` ser gerado na Fase 2.
    const db = supabase as unknown as SupabaseClient
    const { data, error } = await db
      .from('v_session_profile')
      .select('id, full_name, role, onboarding_completed, subscription_status')
      .eq('id', userId)
      .abortSignal(AbortSignal.timeout(PROFILE_TIMEOUT_MS))
      .maybeSingle()
    if (error || !data) return null
    return {
      id: String(data.id),
      fullName: (data.full_name as string | null) ?? null,
      role: data.role === 'admin' ? 'admin' : 'member',
      onboardingCompleted: Boolean(data.onboarding_completed),
      subscriptionStatus: (data.subscription_status as SessionProfile['subscriptionStatus']) ?? null,
    }
  } catch {
    return null
  }
}
