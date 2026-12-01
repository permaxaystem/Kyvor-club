import { requireSupabase } from '@/lib/supabase'

export type EdgeFunctionName =
  | 'claude-assistant'
  | 'generate-meal-plan'
  | 'generate-workout'
  | 'analyze-progress'
  | 'estimate-food'
  | 'manage-subscription'
  | 'send-notification'
  | 'manage-account'
  | 'admin-invite-user'

export class EdgeFunctionError extends Error {
  readonly status: number
  readonly code: string
  constructor(message: string, status: number, code: string) {
    super(message)
    this.name = 'EdgeFunctionError'
    this.status = status
    this.code = code
  }
}

/**
 * Chama uma Edge Function autenticada com o JWT do usuário.
 * Toda chamada à Claude API e ao Mercado Pago passa por aqui; nenhum segredo vai ao navegador.
 */
export async function invokeEdgeFunction<TResponse, TBody extends object = object>(
  name: EdgeFunctionName,
  body: TBody,
): Promise<TResponse> {
  const { data, error } = await requireSupabase().functions.invoke<{ ok: boolean; data?: TResponse; error?: { code: string; message: string } }>(name, { body })
  if (error) {
    const ctx = (error as { context?: Response }).context
    const status = ctx?.status ?? 500
    let payload: { error?: { code?: string; message?: string } } | null = null
    try {
      if (ctx && typeof ctx.json === 'function') payload = await ctx.clone().json()
    } catch {
      payload = null
    }
    throw new EdgeFunctionError(
      payload?.error?.message ?? 'Não foi possível concluir a operação. Tente novamente.',
      status,
      payload?.error?.code ?? 'invoke_failed',
    )
  }
  if (!data?.ok || data.data === undefined) {
    throw new EdgeFunctionError(data?.error?.message ?? 'Resposta inválida do servidor.', 400, data?.error?.code ?? 'invalid_response')
  }
  return data.data
}
