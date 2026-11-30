/**
 * MODO DEMONSTRAÇÃO — só existe no build de `vite.demo.config.ts`.
 * Substitui o `fetch` do navegador para responder às chamadas do Supabase
 * com dados de exemplo em memória (os mesmos dos testes E2E). Nada sai do
 * navegador e nada é salvo: recarregar a página volta ao estado inicial.
 */
import { rpcs, tables, UID } from '../tests/e2e/support/fixtures.ts'

export const DEMO_URL = 'https://kyvor-demo.supabase.co'
export const DEMO_STORAGE_KEY = 'sb-kyvor-demo-auth-token'

const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
export const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'ana@example.com', app_metadata: { provider: 'email' }, user_metadata: { full_name: 'Ana Souza' }, created_at: new Date().toISOString() }
export function demoSession() {
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600
  const access_token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, role: 'authenticated', exp, aud: 'authenticated' })}.demo`
  return { access_token, refresh_token: 'demo-refresh', token_type: 'bearer', expires_in: 86400, expires_at: exp, user }
}

const db = tables('admin')
const rpc = rpcs()

const res = (status: number, body?: unknown, headers: Record<string, string> = {}) =>
  new Response(body === undefined || status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })

/** Filtros simples do PostgREST (eq/neq/gte/lte/is/in) sobre colunas existentes. */
function applyFilters(rows: Record<string, unknown>[], params: URLSearchParams) {
  let out = rows
  for (const [col, raw] of params) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(col) || col.includes('.')) continue
    const dot = raw.indexOf('.')
    const op = raw.slice(0, dot), val = raw.slice(dot + 1)
    out = out.filter((r) => {
      if (!(col in r)) return true
      const v = r[col]
      const s = v == null ? 'null' : String(v)
      switch (op) {
        case 'eq': return s === val
        case 'neq': return s !== val
        case 'gte': return s >= val
        case 'lte': return s <= val
        case 'gt': return s > val
        case 'lt': return s < val
        case 'is': return val === 'null' ? v == null : String(v) === val
        case 'in': return val.replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, '')).includes(s)
        default: return true
      }
    })
  }
  const limit = Number(params.get('limit'))
  return limit > 0 ? out.slice(0, limit) : out
}

const DEMO_NOTICE = 'Na demonstração esta ação usa a IA e o backend reais, que ainda não estão configurados.'

function edgeFunction(name: string, body: Record<string, unknown>): Response {
  if (name === 'claude-assistant' && body.action === 'send') {
    const conversation_id = (body.conversation_id as string) ?? '00000000-0000-4000-8000-00000000de30'
    const now = new Date().toISOString()
    db.ai_messages.push({ id: crypto.randomUUID(), conversation_id, role: 'user', content: body.message, proposed_action: null, action_status: null, created_at: now })
    const message = { id: crypto.randomUUID(), conversation_id, role: 'assistant', content: 'Esta é uma demonstração sem a Claude API conectada, então esta resposta é fixa. Com a ANTHROPIC_API_KEY configurada, o assistente responde com base nas suas refeições, treino, hidratação e restrições de hoje.', proposed_action: null, action_status: null, created_at: now }
    db.ai_messages.push(message)
    if (!db.ai_conversations.some((c) => (c as { id: string }).id === conversation_id)) db.ai_conversations.unshift({ id: conversation_id, user_id: UID, title: String(body.message).slice(0, 40), archived: false, created_at: now, updated_at: now })
    return res(200, { ok: true, data: { conversation_id, message } })
  }
  return res(503, { ok: false, error: { code: 'demo_mode', message: DEMO_NOTICE } })
}

async function handle(url: URL, init: RequestInit, headers: Headers): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase()
  const path = url.pathname
  const bodyText = typeof init.body === 'string' ? init.body : null
  const body = bodyText ? JSON.parse(bodyText) : null

  if (path.startsWith('/auth/v1/')) {
    if (path.endsWith('/user')) return res(200, user)
    if (path.endsWith('/logout')) return res(204)
    if (path.endsWith('/recover') || path.endsWith('/signup')) return res(200, {})
    return res(200, demoSession())
  }
  if (path.startsWith('/rest/v1/rpc/')) {
    const name = path.split('/').pop()!
    return res(200, name in rpc ? rpc[name] : null)
  }
  if (path.startsWith('/rest/v1/')) {
    const table = path.slice('/rest/v1/'.length)
    db[table] ??= []
    const rows = db[table] as Record<string, unknown>[]
    const wantsObject = (headers.get('accept') ?? '').includes('vnd.pgrst.object')
    const representation = (headers.get('prefer') ?? '').includes('return=representation')
    let result: Record<string, unknown>[] = []
    if (method === 'GET' || method === 'HEAD') {
      result = applyFilters(rows, url.searchParams)
      const range = { 'content-range': result.length ? `0-${result.length - 1}/${result.length}` : '*/0' }
      if (method === 'HEAD') return res(200, undefined, range)
      if (wantsObject) return result.length ? res(200, result[0]) : res(406, { code: 'PGRST116', message: 'Nenhuma linha', details: null, hint: null })
      return res(200, result, range)
    }
    if (method === 'POST') {
      const list = (Array.isArray(body) ? body : [body]) as Record<string, unknown>[]
      const upsert = (headers.get('prefer') ?? '').includes('resolution=merge-duplicates')
      for (const item of list) {
        const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...item }
        const key = upsert ? (url.searchParams.get('on_conflict') ?? 'user_id') : null
        const existing = key ? rows.find((r) => r[key] === row[key]) : undefined
        if (existing) Object.assign(existing, item)
        result.push(existing ?? row)
        if (!existing) rows.push(row)
      }
    } else if (method === 'PATCH') {
      result = applyFilters(rows, url.searchParams)
      result.forEach((r) => Object.assign(r, body))
    } else if (method === 'DELETE') {
      result = applyFilters(rows, url.searchParams)
      db[table] = rows.filter((r) => !result.includes(r))
    }
    if (!representation) return res(method === 'POST' ? 201 : 204)
    return res(method === 'POST' ? 201 : 200, wantsObject ? (result[0] ?? null) : result)
  }
  if (path.startsWith('/functions/v1/')) return edgeFunction(path.split('/').pop()!, (body ?? {}) as Record<string, unknown>)
  if (path.startsWith('/storage/v1/')) {
    if (path.includes('/object/sign/')) {
      if (body?.paths) return res(200, (body.paths as string[]).map((p) => ({ path: p, signedURL: null, error: 'Indisponível na demonstração' })))
      return res(400, { error: 'Indisponível na demonstração', message: 'Arquivos privados não estão disponíveis na demonstração.' })
    }
    return res(400, { error: 'demo', message: 'Envio de arquivos indisponível na demonstração.' })
  }
  return res(404, { message: 'rota não disponível na demonstração' })
}

export function installMockFetch() {
  const real = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const req = input instanceof Request ? input : null
    const url = new URL(req ? req.url : String(input))
    if (url.origin !== DEMO_URL) return real(input, init)
    const headers = new Headers(init.headers ?? req?.headers)
    const merged: RequestInit = { method: init.method ?? req?.method, body: init.body ?? (req ? await req.text() : undefined) }
    await new Promise((r) => setTimeout(r, 120)) // latência de rede simulada
    return handle(url, merged, headers)
  }
}
