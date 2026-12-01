/**
 * Validação da assinatura dos webhooks da Kiwify.
 * A Kiwify acrescenta `?signature=<hex>` à URL do webhook: HMAC-SHA1 do corpo BRUTO da requisição,
 * em hexadecimal minúsculo, com o token definido no cadastro do webhook (o token nunca trafega).
 * Sem dependências: roda no Deno (Edge Functions) e no Node (testes).
 */
export async function hmacSha1Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

export async function verifyKiwifySignature(input: { token: string; rawBody: string; signature: string | null }): Promise<boolean> {
  const sig = input.signature?.trim().toLowerCase() ?? ''
  if (!/^[0-9a-f]{40}$/.test(sig) || !input.token) return false
  return timingSafeEqual(await hmacSha1Hex(input.token, input.rawBody), sig)
}
