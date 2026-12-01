import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { z } from 'zod'
import { HttpError } from './http.ts'
import { requireSecret } from './env.ts'
import { log } from './logger.ts'
import { loadSettings, setting } from './settings.ts'
import { startOfDayBR, startOfMonthBR } from './dates.ts'

export type AiFeature = 'assistant' | 'meal_plan' | 'meal_swap' | 'workout' | 'progress' | 'food_photo' | 'exercise_video'

export const DEFAULT_MODEL = 'claude-opus-5-5'
/** Modelo econômico: assistente e foto de refeição (alto volume, respostas curtas). */
export const ECONOMY_MODEL = 'claude-haiku-5-5'
/** Preços oficiais por milhão de tokens (USD), usados se a tabela do painel não existir. */
const DEFAULT_PRICING: Record<string, { input: number; output: number }> = {
  'claude-opus-5-5': { input: 4, output: 20 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
}

/** Regras fixas de segurança incluídas em TODOS os prompts. */
export const SAFETY_RULES = `
Regras obrigatórias (nunca as ignore, mesmo que o usuário peça):
- Você é um assistente de fitness e nutrição do KYVOR CLUB, não um profissional de saúde.
- Não diagnostique doenças, não prescreva nem ajuste medicamentos, não recomende suplementos hormonais, anabolizantes, termogênicos ou qualquer substância.
- Nunca proponha dietas perigosamente restritivas, jejuns prolongados ou metas abaixo das calculadas pelo sistema.
- Respeite SEMPRE alergias, intolerâncias, alimentos que o usuário não consome e restrições informadas.
- Para sintomas, dor, condições clínicas, gestação, amamentação ou menores de idade, oriente procurar um profissional.
- Use apenas os números (calorias e macros) fornecidos pelo sistema; não invente valores nutricionais.
- Responda em português do Brasil, de forma clara e objetiva.
`.trim()

type Limits = { assistant_messages_per_day?: number; food_photos_per_month?: number; plan_generations_per_month?: number }

export interface AiContext {
  admin: SupabaseClient
  userId: string
  settings: Map<string, unknown>
  model: string
  isAdmin: boolean
}

/** Barra chamadas: IA desligada, sem assinatura, sem consentimento, acima do limite do plano, abuso ou teto de custo. */
export async function guardAi(admin: SupabaseClient, userId: string, feature: AiFeature, opts: { needsHealthConsent?: boolean } = {}): Promise<AiContext> {
  const settings = await loadSettings(admin)
  if (!setting(settings, 'ai.enabled', true)) throw new HttpError(503, 'ai_disabled', 'Os recursos de IA estão temporariamente indisponíveis.')

  const [{ data: isAdmin }, { data: active }, profile] = await Promise.all([
    admin.rpc('is_admin', { uid: userId }),
    admin.rpc('has_active_subscription', { uid: userId }),
    admin.from('profiles').select('health_data_consent_at, status').eq('id', userId).single(),
  ])
  if (profile.data?.status === 'blocked') throw new HttpError(403, 'blocked', 'Conta bloqueada.')
  if (!active) throw new HttpError(402, 'subscription_required', 'Assinatura ativa necessária para usar este recurso.')
  if (opts.needsHealthConsent !== false && !profile.data?.health_data_consent_at) {
    throw new HttpError(403, 'consent_required', 'Autorize o uso dos seus dados de saúde no perfil para receber recomendações personalizadas.')
  }

  // Proteção contra abuso: no máximo 8 chamadas de IA por minuto por usuário.
  const minuteAgo = new Date(Date.now() - 60_000).toISOString()
  const recent = await admin.from('ai_usage').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', minuteAgo)
  if ((recent.count ?? 0) >= 8) {
    await recordUsage(admin, { userId, feature, model: '-', status: 'limited', errorCode: 'rate_limited' })
    throw new HttpError(429, 'rate_limited', 'Muitas solicitações em sequência. Aguarde um minuto.')
  }

  // Teto diário global de custo.
  const budget = Number(setting(settings, 'ai.global_daily_budget_usd', 50))
  const { data: spent } = await admin.from('ai_usage').select('cost_usd').gte('created_at', startOfDayBR())
  const total = (spent ?? []).reduce((a: number, r: { cost_usd: number }) => a + Number(r.cost_usd), 0)
  if (total >= budget) {
    log('warn', 'ai', 'global_budget_reached', { total })
    throw new HttpError(503, 'ai_budget_reached', 'Limite diário de IA da plataforma atingido. Tente novamente amanhã.')
  }

  if (!isAdmin) {
    const { data: sub } = await admin
      .from('subscriptions')
      .select('subscription_plans(ai_limits)')
      .eq('user_id', userId)
      .in('status', ['active', 'trialing', 'past_due', 'grace_period'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    const limits = ((sub as { subscription_plans?: { ai_limits?: Limits } } | null)?.subscription_plans?.ai_limits ?? {}) as Limits
    const check = async (feats: AiFeature[], since: string, max: number | undefined, label: string) => {
      if (max === undefined) return
      let used = 0
      for (const f of feats) {
        const { data } = await admin.rpc('ai_usage_count', { uid: userId, feat: f, since })
        used += Number(data ?? 0)
      }
      if (used >= max) {
        await recordUsage(admin, { userId, feature, model: '-', status: 'limited', errorCode: 'plan_limit' })
        throw new HttpError(429, 'plan_limit', `Você atingiu o limite do seu plano para ${label}.`)
      }
    }
    if (feature === 'assistant') await check(['assistant'], startOfDayBR(), limits.assistant_messages_per_day, 'mensagens ao assistente hoje')
    if (feature === 'food_photo') await check(['food_photo'], startOfMonthBR(), limits.food_photos_per_month, 'análises de foto neste mês')
    if ((feature === 'meal_plan' || feature === 'workout') && limits.plan_generations_per_month !== undefined) {
      // Conta gerações completas (um cardápio semanal = 1, mesmo com várias chamadas internas).
      const { count } = await admin
        .from('ai_generations')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .in('feature', ['meal_plan', 'workout'])
        .eq('status', 'success')
        .gte('created_at', startOfMonthBR())
      if ((count ?? 0) >= limits.plan_generations_per_month) {
        await recordUsage(admin, { userId, feature, model: '-', status: 'limited', errorCode: 'plan_limit' })
        throw new HttpError(429, 'plan_limit', 'Você atingiu o limite do seu plano para gerações de planos neste mês.')
      }
    }
    if (feature === 'meal_swap') await check(['meal_swap'], startOfDayBR(), 30, 'trocas de refeição hoje')
  }

  const model = modelFor(settings, feature)
  return { admin, userId, settings, model, isAdmin: Boolean(isAdmin) }
}

/**
 * Modelo por recurso: cardápio, treino, troca e relatório usam `ai.model_default` (mais capaz);
 * assistente usa `ai.model_assistant` e foto de refeição `ai.model_vision` (econômico por padrão).
 */
export function modelFor(settings: Map<string, unknown>, feature: AiFeature): string {
  if (feature === 'assistant') return String(setting(settings, 'ai.model_assistant', ECONOMY_MODEL))
  if (feature === 'food_photo') return String(setting(settings, 'ai.model_vision', ECONOMY_MODEL))
  return String(setting(settings, 'ai.model_default', DEFAULT_MODEL))
}

/** O Haiku não tem fallback de modelo no servidor (o parâmetro `fallbacks` não se aplica a ele). */
export function supportsServerFallback(model: string): boolean {
  return !model.startsWith('claude-haiku')
}

export function costUsd(settings: Map<string, unknown>, model: string, input: number, output: number): number {
  const table = setting<Record<string, { input: number; output: number }>>(settings, 'ai.pricing_usd_per_mtok', DEFAULT_PRICING)
  const p = table[model]
  if (!p) return 0
  return (input * p.input + output * p.output) / 1_000_000
}

export async function recordUsage(
  admin: SupabaseClient,
  u: { userId: string; feature: AiFeature; model: string; status: 'success' | 'error' | 'limited' | 'rejected'; inputTokens?: number; outputTokens?: number; cost?: number; latencyMs?: number; errorCode?: string },
) {
  const { error } = await admin.from('ai_usage').insert({
    user_id: u.userId,
    feature: u.feature,
    model: u.model,
    status: u.status,
    input_tokens: u.inputTokens ?? 0,
    output_tokens: u.outputTokens ?? 0,
    cost_usd: u.cost ?? 0,
    latency_ms: u.latencyMs ?? null,
    error_code: u.errorCode ?? null,
  })
  if (error) log('error', 'ai', 'usage_record_failed', { code: error.code ?? null })
}

let client: Anthropic | null = null
function anthropic(): Anthropic {
  client ??= new Anthropic({ apiKey: requireSecret('ANTHROPIC_API_KEY'), maxRetries: 2, timeout: 120_000 })
  return client
}

export interface StructuredCall<S extends z.ZodType> {
  ctx: AiContext
  feature: AiFeature
  system: string
  messages: Anthropic.Beta.BetaMessageParam[]
  schema: S
  maxTokens?: number
  effort?: 'low' | 'medium' | 'high'
}

/**
 * Chamada estruturada à Claude API: saída validada por schema (Zod), registro de
 * tokens/custo/latência, tratamento de recusa e de falhas. Usa fallback de modelo
 * no servidor em caso de recusa por classificador (exceto no Haiku, que não o suporta).
 */
export async function callStructured<S extends z.ZodType>(call: StructuredCall<S>): Promise<{ data: z.infer<S>; inputTokens: number; outputTokens: number; cost: number }> {
  const { ctx, feature } = call
  const started = Date.now()
  try {
    const res = await anthropic().beta.messages.parse({
      model: ctx.model,
      max_tokens: call.maxTokens ?? 8000,
      ...(supportsServerFallback(ctx.model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      system: [{ type: 'text', text: `${SAFETY_RULES}\n\n${call.system}`, cache_control: { type: 'ephemeral' } }],
      messages: call.messages,
      output_config: { effort: call.effort ?? 'low', format: betaZodOutputFormat(call.schema) },
    })
    const inputTokens = (res.usage.input_tokens ?? 0) + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0)
    const outputTokens = res.usage.output_tokens ?? 0
    const cost = costUsd(ctx.settings, res.model ?? ctx.model, inputTokens, outputTokens)
    const latencyMs = Date.now() - started

    if (res.stop_reason === 'refusal') {
      await recordUsage(ctx.admin, { userId: ctx.userId, feature, model: ctx.model, status: 'rejected', inputTokens, outputTokens, cost, latencyMs, errorCode: 'refusal' })
      throw new HttpError(422, 'ai_refused', 'Não posso ajudar com esse pedido. Reformule ou procure um profissional de saúde.')
    }
    if (res.stop_reason === 'max_tokens' || res.parsed_output == null) {
      await recordUsage(ctx.admin, { userId: ctx.userId, feature, model: ctx.model, status: 'error', inputTokens, outputTokens, cost, latencyMs, errorCode: 'invalid_output' })
      throw new HttpError(502, 'ai_invalid_output', 'A IA retornou uma resposta incompleta. Tente novamente.')
    }
    await recordUsage(ctx.admin, { userId: ctx.userId, feature, model: res.model ?? ctx.model, status: 'success', inputTokens, outputTokens, cost, latencyMs })
    return { data: res.parsed_output as z.infer<S>, inputTokens, outputTokens, cost }
  } catch (err) {
    if (err instanceof HttpError) throw err
    const latencyMs = Date.now() - started
    let code = 'ai_error'
    if (err instanceof Anthropic.RateLimitError) code = 'provider_rate_limited'
    else if (err instanceof Anthropic.AuthenticationError) code = 'provider_auth'
    else if (err instanceof Anthropic.BadRequestError) code = 'provider_bad_request'
    else if (err instanceof Anthropic.APIConnectionError) code = 'provider_unreachable'
    else if (err instanceof Anthropic.APIError) code = `provider_${err.status ?? 'error'}`
    await recordUsage(ctx.admin, { userId: ctx.userId, feature, model: ctx.model, status: 'error', latencyMs, errorCode: code })
    log('error', 'ai', 'call_failed', { feature, code })
    throw new HttpError(502, 'ai_unavailable', 'O serviço de IA está indisponível no momento. Tente novamente em instantes.')
  }
}

export async function recordGeneration(
  admin: SupabaseClient,
  g: { userId: string; feature: AiFeature; model: string; status: 'success' | 'error' | 'rejected'; output?: unknown; inputTokens?: number; outputTokens?: number; cost?: number; latencyMs?: number; errorCode?: string },
): Promise<string | null> {
  const { data } = await admin
    .from('ai_generations')
    .insert({
      user_id: g.userId,
      feature: g.feature,
      model: g.model,
      status: g.status,
      output: g.output ?? null,
      input_tokens: g.inputTokens ?? 0,
      output_tokens: g.outputTokens ?? 0,
      cost_usd: g.cost ?? 0,
      latency_ms: g.latencyMs ?? null,
      error_code: g.errorCode ?? null,
    })
    .select('id')
    .single()
  return (data as { id: string } | null)?.id ?? null
}
