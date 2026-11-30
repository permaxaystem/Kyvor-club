import { corsHeaders } from './cors.ts'

/** Formato padrão de resposta de todas as Edge Functions. */
export type ApiResponse<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } }

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

export function json<T>(req: Request, body: ApiResponse<T>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

export const ok = <T>(req: Request, data: T) => json(req, { ok: true, data })

export function fail(req: Request, err: unknown): Response {
  if (err instanceof HttpError) {
    return json(req, { ok: false, error: { code: err.code, message: err.message } }, err.status)
  }
  // Entrada inválida (Zod): 400 sem expor detalhes internos.
  if (err && typeof err === 'object' && (err as { name?: string }).name === 'ZodError') {
    return json(req, { ok: false, error: { code: 'invalid_request', message: 'Dados inválidos. Revise as informações enviadas.' } }, 400)
  }
  // Nunca devolve detalhes internos ao cliente.
  return json(req, { ok: false, error: { code: 'internal_error', message: 'Erro interno. Tente novamente.' } }, 500)
}

/** Lê o corpo JSON com limite de tamanho (proteção contra abuso). */
export async function readJson(req: Request, maxBytes = 32_000): Promise<unknown> {
  const text = await req.text()
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new HttpError(413, 'payload_too_large', 'Conteúdo excede o tamanho permitido.')
  }
  try {
    return text ? JSON.parse(text) : {}
  } catch {
    throw new HttpError(400, 'invalid_json', 'JSON inválido.')
  }
}
