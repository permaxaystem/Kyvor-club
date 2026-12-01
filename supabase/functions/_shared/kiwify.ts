/**
 * Cliente mínimo da API pública da Kiwify (https://public-api.kiwify.com/v1).
 * Autenticação OAuth (client credentials) + header x-kiwify-account-id.
 * Credenciais SOMENTE em `supabase secrets`: KIWIFY_CLIENT_ID, KIWIFY_CLIENT_SECRET, KIWIFY_ACCOUNT_ID.
 */
import { HttpError } from './http.ts'
import { requireSecret } from './env.ts'
import { log } from './logger.ts'

const API = 'https://public-api.kiwify.com/v1'
let cached: { token: string; expiresAt: number } | null = null

async function accessToken(): Promise<string> {
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token
  const res = await fetch(`${API}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: requireSecret('KIWIFY_CLIENT_ID'), client_secret: requireSecret('KIWIFY_CLIENT_SECRET') }),
  })
  if (!res.ok) {
    log('error', 'kiwify', 'oauth_error', { status: res.status })
    throw new HttpError(502, 'payment_provider_error', 'Não foi possível autenticar na Kiwify.')
  }
  const data = (await res.json()) as { access_token?: string; expires_in?: string | number }
  if (!data.access_token) throw new HttpError(502, 'payment_provider_error', 'A Kiwify não retornou o token de acesso.')
  const ttl = Number(data.expires_in) > 0 ? Number(data.expires_in) : 3600
  cached = { token: data.access_token, expiresAt: Date.now() + ttl * 1000 }
  return cached.token
}

export interface KiwifySale {
  id: string
  status: string
  product?: { id?: string; name?: string }
  customer?: { email?: string }
  approved_date?: string | null
  payment_method?: string | null
  tracking?: { sck?: string | null; src?: string | null } | null
}

/** Consulta a venda (order_id) direto na Kiwify: fonte da verdade do status. `null` = venda inexistente. */
export async function getKiwifySale(orderId: string): Promise<KiwifySale | null> {
  const res = await fetch(`${API}/sales/${encodeURIComponent(orderId)}`, {
    headers: { Authorization: `Bearer ${await accessToken()}`, 'x-kiwify-account-id': requireSecret('KIWIFY_ACCOUNT_ID') },
  })
  if (res.status === 401 || res.status === 403) cached = null
  if (res.status === 404) return null
  if (!res.ok) {
    log('error', 'kiwify', 'api_error', { path: '/sales/:id', status: res.status })
    throw new HttpError(502, 'payment_provider_error', 'Não foi possível consultar a venda na Kiwify.')
  }
  return (await res.json()) as KiwifySale
}
