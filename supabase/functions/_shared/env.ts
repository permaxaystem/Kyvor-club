import { HttpError } from './http.ts'

/**
 * Lê um segredo obrigatório. Se faltar, a função responde 503 com mensagem clara
 * em vez de falhar de forma silenciosa. Segredos são configurados com:
 *   supabase secrets set NOME=valor
 */
export function requireSecret(name: string): string {
  const value = Deno.env.get(name)
  if (!value) {
    console.error(JSON.stringify({ level: 'error', msg: 'missing_secret', name }))
    throw new HttpError(503, 'integration_not_configured', 'Integração ainda não configurada.')
  }
  return value
}
