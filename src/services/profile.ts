import { supabase } from '@/lib/supabase'
import type { SessionProfile } from '@/types'

/**
 * Carrega o perfil mínimo para decisões de rota.
 * Lê a view `v_session_profile` (RLS: só o próprio perfil).
 * Em caso de erro retorna null e os guards aplicam o padrão seguro (negar).
 *
 * IMPORTANTE: o `role` aqui serve só para a UI. A autorização real é feita no
 * backend (RLS + função is_admin() + checagem nas Edge Functions).
 */
/** Evita tela de carregamento infinita se a rede travar. */
const PROFILE_TIMEOUT_MS = 8000

export async function fetchSessionProfile(userId: string): Promise<SessionProfile | null> {
  if (!supabase) return null
  try {
    const { data, error } = await supabase
      .from('v_session_profile')
      .select('id, full_name, role, status, onboarding_completed, subscription_status')
      .eq('id', userId)
      .abortSignal(AbortSignal.timeout(PROFILE_TIMEOUT_MS))
      .maybeSingle()
    if (error || !data) return null
    return {
      id: String(data.id),
      fullName: (data.full_name as string | null) ?? null,
      role: data.role === 'admin' ? 'admin' : 'member',
      blocked: data.status === 'blocked',
      onboardingCompleted: Boolean(data.onboarding_completed),
      subscriptionStatus: (data.subscription_status as SessionProfile['subscriptionStatus']) ?? null,
    }
  } catch {
    return null
  }
}
