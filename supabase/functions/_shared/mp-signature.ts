/**
 * Validação da assinatura dos webhooks do Mercado Pago (header x-signature).
 * Manifesto oficial: `id:{data.id};request-id:{x-request-id};ts:{ts};`
 * HMAC-SHA256 em hex com a "assinatura secreta" configurada no painel.
 * Sem dependências: roda no Deno (Edge Functions) e no Node (testes).
 */
export function parseSignatureHeader(header: string | null): { ts: string; v1: string } | null {
  if (!header) return null
  const parts = Object.fromEntries(
    header.split(',').map((p) => {
      const [k, ...v] = p.trim().split('=')
      return [k?.trim() ?? '', v.join('=').trim()]
    }),
  )
  return parts.ts && parts.v1 ? { ts: parts.ts, v1: parts.v1 } : null
}

export function buildManifest(dataId: string | null, requestId: string | null, ts: string): string {
  let m = ''
  // IDs alfanuméricos devem ir em minúsculas, conforme documentação.
  if (dataId) m += `id:${/^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId};`
  if (requestId) m += `request-id:${requestId};`
  m += `ts:${ts};`
  return m
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

export interface VerifyInput {
  secret: string
  signatureHeader: string | null
  requestId: string | null
  dataId: string | null
  /** Tolerância de relógio (anti-replay). Padrão: 10 minutos. */
  maxAgeSeconds?: number
  now?: number
}

export async function verifyMercadoPagoSignature(input: VerifyInput): Promise<boolean> {
  const parsed = parseSignatureHeader(input.signatureHeader)
  if (!parsed) return false
  const tsNum = Number(parsed.ts)
  if (!Number.isFinite(tsNum)) return false
  const tsMs = tsNum > 1e12 ? tsNum : tsNum * 1000
  const now = input.now ?? Date.now()
  if (Math.abs(now - tsMs) > (input.maxAgeSeconds ?? 600) * 1000) return false
  const expected = await hmacHex(input.secret, buildManifest(input.dataId, input.requestId, parsed.ts))
  return timingSafeEqual(expected, parsed.v1.toLowerCase())
}

export { hmacHex as _hmacHexForTests }
