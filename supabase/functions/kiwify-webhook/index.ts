/**
 * Edge Function: kiwify-webhook
 *  1. valida a assinatura (?signature= HMAC-SHA1 do corpo bruto com KIWIFY_WEBHOOK_TOKEN);
 *  2. registra o evento em webhook_events com chave única (idempotência);
 *  3. para liberar ou estornar acesso, reconsulta a venda DIRETAMENTE na API da Kiwify
 *     (o corpo do webhook só diz o que aconteceu; o status vem do provedor);
 *  4. aplica as mesmas regras puras de cobrança do Mercado Pago (engine/billing.ts).
 * Vínculo com a conta: rastreio `sck` (id da assinatura pendente, enviado no link do checkout),
 * depois o id da assinatura na Kiwify e, por último, o e-mail do comprador.
 * Responde 200 para eventos processados/ignorados e 5xx em falha (a Kiwify reenvia).
 */
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createHandler } from '../_shared/handler.ts'
import { HttpError, ok } from '../_shared/http.ts'
import { adminClient } from '../_shared/supabase.ts'
import { requireSecret } from '../_shared/env.ts'
import { log } from '../_shared/logger.ts'
import { verifyKiwifySignature } from '../_shared/kiwify-signature.ts'
import { getKiwifySale, type KiwifySale } from '../_shared/kiwify.ts'
import { paymentTransition, preapprovalTransition, type PayStatus, type SubState } from '../_shared/engine/billing.ts'
import { kiwifyAction, kiwifyEventKey, kiwifyPaymentId, parseKiwifyDate, paymentStatusFor, saleConfirms, type KiwifyAction } from '../_shared/engine/kiwify.ts'

const Payload = z.object({
  webhook_event_type: z.string().max(60),
  order_id: z.string().max(100).nullish(),
  order_status: z.string().max(40).nullish(),
  subscription_id: z.string().max(100).nullish(),
  approved_date: z.string().max(40).nullish(),
  payment_method: z.string().max(40).nullish(),
  Subscription: z.object({ id: z.string().max(100).nullish() }).loose().nullish(),
  Customer: z.object({ email: z.string().max(320).nullish() }).loose().nullish(),
  TrackingParameters: z.object({ sck: z.string().max(200).nullish() }).loose().nullish(),
}).loose()
type Payload = z.infer<typeof Payload>

type Sub = SubState & { id: string; user_id: string; plan_id: string; coupon_id: string | null; provider: string; provider_subscription_id: string | null; price_cents: number }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function subById(admin: SupabaseClient, id: string): Promise<Sub | null> {
  const { data } = await admin.from('subscriptions').select('*').eq('id', id).eq('provider', 'kiwify').maybeSingle()
  return data as Sub | null
}

async function subByProviderId(admin: SupabaseClient, kiwifySubId: string): Promise<Sub | null> {
  const { data } = await admin.from('subscriptions').select('*').eq('provider', 'kiwify').eq('provider_subscription_id', kiwifySubId).maybeSingle()
  return data as Sub | null
}

/** Última assinatura pendente na Kiwify do usuário com este e-mail (compra sem rastreio). */
async function pendingSubByEmail(admin: SupabaseClient, email: string): Promise<Sub | null> {
  const { data: uid } = await admin.rpc('user_id_by_email', { p_email: email })
  if (!uid) return null
  const { data } = await admin.from('subscriptions').select('*').eq('user_id', uid as string).eq('provider', 'kiwify').eq('status', 'pending').order('created_at', { ascending: false }).limit(1)
  return ((data ?? []) as Sub[])[0] ?? null
}

async function resolveSub(admin: SupabaseClient, p: Payload, sale: KiwifySale | null, action: KiwifyAction): Promise<Sub | null> {
  const kiwifySubId = p.subscription_id ?? p.Subscription?.id ?? null
  if (kiwifySubId) {
    const s = await subByProviderId(admin, kiwifySubId)
    if (s) return s
  }
  const sck = sale?.tracking?.sck ?? p.TrackingParameters?.sck ?? null
  if (sck && UUID.test(sck)) {
    const s = await subById(admin, sck)
    if (s) return s
  }
  if (p.order_id) {
    const { data } = await admin.from('payments').select('subscription_id').eq('provider_payment_id', kiwifyPaymentId(p.order_id)).maybeSingle()
    const sid = (data as { subscription_id: string | null } | null)?.subscription_id
    if (sid) {
      const s = await subById(admin, sid)
      if (s) return s
    }
  }
  // E-mail só vincula compra APROVADA e confirmada na API (nunca cancela/atrasa por e-mail).
  if (action !== 'approve') return null
  const email = sale?.customer?.email ?? p.Customer?.email ?? null
  return email ? pendingSubByEmail(admin, email) : null
}

async function planOf(admin: SupabaseClient, planId: string) {
  const { data } = await admin.from('subscription_plans').select('interval, grace_days').eq('id', planId).single()
  return data as { interval: 'monthly' | 'yearly'; grace_days: number }
}

async function audit(admin: SupabaseClient, sub: Sub, action: string, details: Record<string, unknown>) {
  await admin.from('audit_logs').insert({ actor_id: null, action, entity: 'subscriptions', entity_id: sub.id, metadata: { user_id: sub.user_id, provider: 'kiwify', ...details } })
}

/** Registra/atualiza o pagamento e aplica a transição da assinatura (idempotente). */
async function applyPayment(admin: SupabaseClient, sub: Sub, orderId: string, status: PayStatus, extra: { method?: string | null; paidAt?: Date | null }) {
  const paymentId = kiwifyPaymentId(orderId)
  const { data: existing } = await admin.from('payments').select('status').eq('provider_payment_id', paymentId).maybeSingle()
  const prev = (existing as { status: string } | null)?.status
  const firstApproval = status === 'approved' && prev !== 'approved' && prev !== 'authorized'

  const { error } = await admin.from('payments').upsert(
    {
      provider: 'kiwify',
      provider_payment_id: paymentId,
      user_id: sub.user_id,
      subscription_id: sub.id,
      status,
      amount_cents: sub.price_cents,
      currency: 'BRL',
      method: extra.method ?? null,
      paid_at: status === 'approved' ? (extra.paidAt ?? new Date()).toISOString() : null,
    },
    { onConflict: 'provider_payment_id' },
  )
  if (error) throw error
  if (prev === status) return 'processed'

  const plan = await planOf(admin, sub.plan_id)
  const now = new Date()
  const patch = paymentTransition(sub, status, { interval: plan.interval, graceDays: plan.grace_days, paidAt: extra.paidAt ?? now, now, firstApproval })
  if (patch) {
    const { error: uErr } = await admin.from('subscriptions').update(patch).eq('id', sub.id)
    if (uErr) throw uErr
    await audit(admin, sub, `subscription.payment_${status}`, { payment_id: paymentId, new_status: patch.status ?? sub.status })
  }
  return 'processed'
}

async function handle(admin: SupabaseClient, p: Payload, action: KiwifyAction): Promise<{ result: string; reason?: string }> {
  // Ações que liberam ou estornam acesso: confirma a venda na API da Kiwify.
  let sale: KiwifySale | null = null
  if (action === 'approve' || action === 'refund' || action === 'chargeback') {
    if (!p.order_id) return { result: 'ignored', reason: 'missing_order_id' }
    sale = await getKiwifySale(p.order_id)
    // Venda inexistente (ex.: evento de teste do painel): nada é liberado.
    if (!sale) return { result: 'ignored', reason: 'sale_not_found' }
    if (!saleConfirms(action, sale.status)) return { result: 'ignored', reason: `sale_status_${String(sale.status).slice(0, 20)}` }
  }

  const sub = await resolveSub(admin, p, sale, action)
  if (!sub) return { result: 'ignored', reason: 'unmatched' }

  // Guarda o id da assinatura na Kiwify para renovações e cancelamentos futuros.
  const kiwifySubId = p.subscription_id ?? p.Subscription?.id ?? null
  if (kiwifySubId && !sub.provider_subscription_id) {
    const { error } = await admin.from('subscriptions').update({ provider_subscription_id: kiwifySubId }).eq('id', sub.id)
    if (error) throw error
    sub.provider_subscription_id = kiwifySubId
  }

  const payStatus = paymentStatusFor(action)
  if (payStatus && p.order_id) {
    const paidAt = parseKiwifyDate(sale?.approved_date ?? p.approved_date ?? null)
    return { result: await applyPayment(admin, sub, p.order_id, payStatus, { method: sale?.payment_method ?? p.payment_method ?? null, paidAt }) }
  }

  const now = new Date()
  if (action === 'late') {
    const plan = await planOf(admin, sub.plan_id)
    const patch = paymentTransition(sub, 'rejected', { interval: plan.interval, graceDays: plan.grace_days, paidAt: now, now, firstApproval: false })
    if (patch) {
      await admin.from('subscriptions').update(patch).eq('id', sub.id)
      await audit(admin, sub, 'subscription.late', { new_status: patch.status ?? sub.status })
    }
    return { result: 'processed' }
  }
  if (action === 'cancel') {
    // Mantém o acesso até o fim do período já pago (estorno/chargeback cancelam na hora em outro evento).
    const patch = preapprovalTransition(sub, 'cancelled', { trialDays: 0, now })
    if (patch) {
      await admin.from('subscriptions').update(patch).eq('id', sub.id)
      await audit(admin, sub, 'subscription.canceled', {})
    }
    return { result: 'processed' }
  }
  return { result: 'ignored' }
}

Deno.serve(
  createHandler('kiwify-webhook', async (req) => {
    if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed', 'Método não permitido.')
    const url = new URL(req.url)
    const raw = await req.text()
    if (raw.length > 50_000) throw new HttpError(413, 'payload_too_large', 'Payload muito grande.')

    const valid = await verifyKiwifySignature({ token: requireSecret('KIWIFY_WEBHOOK_TOKEN'), rawBody: raw, signature: url.searchParams.get('signature') })
    if (!valid) {
      log('warn', 'kiwify-webhook', 'invalid_signature', {})
      throw new HttpError(401, 'invalid_signature', 'Assinatura inválida.')
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw new HttpError(400, 'invalid_json', 'JSON inválido.')
    }
    const p = Payload.parse(parsed)
    const action = kiwifyAction(p.webhook_event_type)
    const admin = adminClient()
    const eventKey = kiwifyEventKey({ webhook_event_type: p.webhook_event_type, order_id: p.order_id, subscription_id: p.subscription_id ?? p.Subscription?.id })

    const { data: inserted } = await admin
      .from('webhook_events')
      .upsert({ provider: 'kiwify', event_key: eventKey, topic: p.webhook_event_type, resource_id: p.order_id ?? p.subscription_id ?? null }, { onConflict: 'provider,event_key', ignoreDuplicates: true })
      .select('id')
    let eventId = (inserted as { id: string }[] | null)?.[0]?.id
    if (!eventId) {
      const { data: prev } = await admin.from('webhook_events').select('id, status').eq('provider', 'kiwify').eq('event_key', eventKey).single()
      const pr = prev as { id: string; status: string }
      if (pr.status === 'processed' || pr.status === 'ignored') return ok(req, { status: 'duplicate' })
      eventId = pr.id // falhou antes: reprocessa
    }

    try {
      const { result, reason } = action === 'ignore' ? { result: 'ignored', reason: undefined } : await handle(admin, p, action)
      await admin.from('webhook_events').update({ status: result, processed_at: new Date().toISOString(), error: reason ?? null }).eq('id', eventId)
      log('info', 'kiwify-webhook', 'event', { type: p.webhook_event_type, result, reason: reason ?? null })
      return ok(req, { status: result })
    } catch (err) {
      await admin.from('webhook_events').update({ status: 'failed', error: err instanceof Error ? err.message.slice(0, 300) : 'erro' }).eq('id', eventId)
      throw err
    }
  }),
)
