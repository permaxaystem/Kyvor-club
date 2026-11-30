import type { Page, Route } from '@playwright/test'
import { rpcs, tables, UID } from './fixtures.ts'

/**
 * Backend simulado SOMENTE para testes E2E. Intercepta as chamadas do
 * supabase-js (REST, RPC, Edge Functions, Storage, Auth) para o projeto
 * fictício `kyvor-e2e`, que nunca existe fora do Playwright.
 */
export const E2E_SUPABASE_URL = 'https://kyvor-e2e.supabase.co'
const STORAGE_KEY = 'sb-kyvor-e2e-auth-token'

export interface MockOptions {
  role?: 'member' | 'admin'
  /** Respostas das Edge Functions por nome (recebem o corpo JSON enviado). */
  functions?: Record<string, (body: Record<string, unknown>) => unknown>
}

export interface MockBackend {
  /** Requisições de escrita recebidas (para asserções). */
  writes: { method: string; table: string; body: unknown }[]
  calls: { fn: string; body: Record<string, unknown> }[]
}

function fakeJwt(): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const exp = Math.floor(Date.now() / 1000) + 3600
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, role: 'authenticated', exp, aud: 'authenticated' })}.e2e-signature`
}

const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'ana@example.com', app_metadata: { provider: 'email' }, user_metadata: { full_name: 'Ana Souza' }, created_at: new Date().toISOString() }

export async function signIn(page: Page) {
  const token = fakeJwt()
  const session = { access_token: token, refresh_token: 'e2e-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
  await page.addInitScript(([key, value]) => {
    window.localStorage.setItem(key, value)
    // Não mostrar o convite de instalação nas capturas.
    window.localStorage.setItem('kyvor.install.dismissedAt', String(Date.now()))
  }, [STORAGE_KEY, JSON.stringify(session)] as const)
}

const json = (route: Route, status: number, body: unknown, headers: Record<string, string> = {}) =>
  route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', ...headers }, body: body === undefined ? '' : JSON.stringify(body) })

export async function mockBackend(page: Page, opts: MockOptions = {}): Promise<MockBackend> {
  const db = tables(opts.role ?? 'member')
  const rpc = rpcs()
  const state: MockBackend = { writes: [], calls: [] }

  await page.route(`${E2E_SUPABASE_URL}/**`, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const method = req.method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
    const path = url.pathname

    if (path.startsWith('/auth/v1/')) {
      if (path.endsWith('/user')) return json(route, 200, user)
      if (path.endsWith('/logout')) return json(route, 204, undefined)
      return json(route, 200, { access_token: fakeJwt(), refresh_token: 'e2e-refresh', token_type: 'bearer', expires_in: 3600, user })
    }

    if (path.startsWith('/rest/v1/rpc/')) {
      const name = path.split('/').pop()!
      return json(route, 200, name in rpc ? rpc[name] : null)
    }

    if (path.startsWith('/rest/v1/')) {
      const table = path.slice('/rest/v1/'.length)
      const rows = db[table] ?? []
      const wantsObject = (req.headers()['accept'] ?? '').includes('application/vnd.pgrst.object+json')
      if (method === 'GET' || method === 'HEAD') {
        const range = { 'content-range': rows.length ? `0-${rows.length - 1}/${rows.length}` : '*/0' }
        if (method === 'HEAD') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', ...range } })
        if (wantsObject) {
          if (!rows.length) return json(route, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: null, hint: null })
          return json(route, 200, rows[0])
        }
        return json(route, 200, rows, range)
      }
      const body = req.postDataJSON?.() ?? null
      state.writes.push({ method, table, body })
      const returned = Array.isArray(body) ? body : body ? [{ id: crypto.randomUUID(), ...body }] : []
      const representation = (req.headers()['prefer'] ?? '').includes('return=representation')
      if (!representation) return json(route, method === 'POST' ? 201 : 204, undefined)
      return json(route, method === 'POST' ? 201 : 200, wantsObject ? returned[0] ?? null : returned)
    }

    if (path.startsWith('/functions/v1/')) {
      const fn = path.split('/').pop()!
      const body = (req.postDataJSON?.() ?? {}) as Record<string, unknown>
      state.calls.push({ fn, body })
      const handler = opts.functions?.[fn]
      if (!handler) return json(route, 503, { ok: false, error: { code: 'not_mocked', message: 'Função não simulada neste teste' } })
      // Mesmo envelope das Edge Functions reais (_shared/http.ts).
      return json(route, 200, { ok: true, data: handler(body) })
    }

    if (path.startsWith('/storage/v1/')) {
      if (path.includes('/object/sign/')) {
        const body = req.postDataJSON?.() as { paths?: string[] } | null
        if (body?.paths) return json(route, 200, body.paths.map((p) => ({ path: p, signedURL: `/object/sign/${p}?token=e2e`, error: null })))
        return json(route, 200, { signedURL: `/object/sign/x?token=e2e` })
      }
      return json(route, 200, { Key: 'e2e', Id: 'e2e' })
    }

    return json(route, 404, { error: 'rota não simulada' })
  })

  return state
}
