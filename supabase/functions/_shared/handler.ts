import { handlePreflight } from './cors.ts'
import { fail, HttpError } from './http.ts'
import { log } from './logger.ts'

/** Envelope comum: preflight CORS, apenas POST, tratamento de erros e log de latência. */
export function createHandler(name: string, handler: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    const preflight = handlePreflight(req)
    if (preflight) return preflight
    const started = performance.now()
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed', 'Método não permitido.')
      const res = await handler(req)
      log('info', name, 'request_completed', { status: res.status, ms: Math.round(performance.now() - started) })
      return res
    } catch (err) {
      const status = err instanceof HttpError ? err.status : (err as { name?: string } | null)?.name === 'ZodError' ? 400 : 500
      log(status >= 500 ? 'error' : 'warn', name, 'request_failed', {
        status,
        code: err instanceof HttpError ? err.code : 'internal_error',
        ms: Math.round(performance.now() - started),
      })
      return fail(req, err)
    }
  }
}

/** Resposta padrão de módulos ainda não implementados (sem simular resultados). */
export function notImplemented(phase: number): never {
  throw new HttpError(501, 'not_implemented', `Funcionalidade prevista para a Fase ${phase}.`)
}
