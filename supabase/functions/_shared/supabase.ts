import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import { HttpError } from './http.ts'
import { requireSecret } from './env.ts'

/** Cliente com privilégio de service role. Usar só após validar o usuário e NUNCA expor ao cliente. */
export function adminClient(): SupabaseClient {
  return createClient(requireSecret('SUPABASE_URL'), requireSecret('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/** Cliente que age COMO o usuário (respeita RLS). */
export function userClient(req: Request): SupabaseClient {
  return createClient(requireSecret('SUPABASE_URL'), requireSecret('SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/** Valida o JWT do chamador e retorna o usuário. */
export async function requireUser(req: Request): Promise<User> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) throw new HttpError(401, 'unauthenticated', 'Sessão inválida.')
  const { data, error } = await adminClient().auth.getUser(token)
  if (error || !data.user) throw new HttpError(401, 'unauthenticated', 'Sessão inválida.')
  return data.user
}

/**
 * Garante que o usuário é administrador consultando o banco (fonte da verdade).
 * A função public.is_admin(uuid) é criada na Fase 2.
 */
export async function requireAdmin(req: Request): Promise<User> {
  const user = await requireUser(req)
  const { data, error } = await adminClient().rpc('is_admin', { uid: user.id })
  if (error || data !== true) throw new HttpError(403, 'forbidden', 'Acesso negado.')
  return user
}
