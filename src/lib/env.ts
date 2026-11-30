import { z } from 'zod'

/**
 * Variáveis PÚBLICAS do frontend (prefixo VITE_). Nunca coloque segredos aqui:
 * tudo com prefixo VITE_ é embutido no bundle e fica visível no navegador.
 * Segredos (Anthropic, Mercado Pago, service role) ficam só nas Edge Functions.
 */
const schema = z.object({
  VITE_SUPABASE_URL: z.url().optional(),
  VITE_SUPABASE_ANON_KEY: z.string().min(20).optional(),
  VITE_APP_URL: z.url().optional(),
  VITE_MERCADO_PAGO_PUBLIC_KEY: z.string().optional(),
  VITE_VAPID_PUBLIC_KEY: z.string().optional(),
})

export type PublicEnv = z.infer<typeof schema>

export function parseEnv(raw: Record<string, unknown>): PublicEnv {
  const cleaned = Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [k, typeof v === 'string' && v.trim() === '' ? undefined : v]),
  )
  const result = schema.safeParse(cleaned)
  if (!result.success) {
    console.warn('[env] Variáveis de ambiente inválidas:', z.treeifyError(result.error))
    return {}
  }
  return result.data
}

export const env = parseEnv(import.meta.env)

export const isSupabaseConfigured = Boolean(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY)
