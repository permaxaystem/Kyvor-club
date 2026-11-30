/**
 * Edge Function: payment-webhook (Mercado Pago)
 *  1. valida a assinatura x-signature (HMAC-SHA256 + anti-replay de 10 min);
 *  2. registra o evento em webhook_events com chave única (idempotência);
 *  3. consulta o recurso DIRETAMENTE na API do Mercado Pago (o corpo da notificação não é confiável);
 *  4. atualiza pagamentos e assinatura com regras puras e idempotentes (engine/billing.ts).
 * Responde 200 para eventos processados/ignorados e 5xx em falha (o Mercado Pago reenvia).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { createHandler } from '../_shared/handler.ts'
import { HttpError, ok } from '../_shared/http.ts'
import { adminClient } from '../_shared/supabase.ts'
import { requireSecret } from '../_shared/env.ts'
import { log } from '../_shared/logger.ts'
import { verifyMercadoPagoSignature } from '../_shared/mp-signature.ts'
import { getAuthorizedPayment, getPayment, getPreapproval } from '../_shared/mercadopago.ts'
import { paymentTransition, preapprovalTransition, toPaymentStatus, type SubState } from '../_shared/engine/billing.ts'

type Sub = SubState & { id: string; user_id: string; plan_id: string; coupon_id: string | null; provider_subscription_id: string | null }

async function subByProviderId(admin: SupabaseClient, preapprovalId: string): Promise<Sub | null> {
  const { data } = await admin.from('subscriptions').select('*').eq('provider_subscription_id', preapprovalId).maybeSingle()
  return data as Sub | null
}

async function planOf(admin: SupabaseClient, planId: string) {
  const { data } = await admin.from('subscription_plans').select('interval, trial_days, grace_days').eq('id', planId).single()
  return data as { interval: 'monthly' | 'yearly'; trial_days: number; grace_days: number }
}

async function audit(admin: SupabaseClient, sub: Sub, action: string, details: Record<string, unknown>) {
  await admin.from('audit_logs').insert({ actor_id: null, action, entity: 'subscriptions', entity_id: sub.id, metadata: { user_id: sub.user_id, ...details } })
}

/** Registra/atualiza o pagamento e aplica a transição da assinatura. */
async function applyPayment(
  admin: SupabaseClient,
  sub: Sub,
  p: { id: string; status: string; status_detail?: string; amount: number; currency: string; method?: string; paidAt?: string | null },
) {
  const status = toPaymentStatus(p.status)
  if (!status) return 'ignored'
  const { data: existing } = await admin.from('payments').select('status').eq('provider_payment_id', p.id).maybeSingle()
  const prev = (existing as { status: string } | null)?.status
  const firstApproval = (status === 'approved' || status === 'authorized') && prev !== 'approved' && prev !== 'authorized'

  const { error } = await admin.from('payments').upsert(
    {
      provider_payment_id: p.id,
      user_id: sub.user_id,
      subscription_id: sub.id,
      status,
      status_detail: p.status_detail ?? null,
      amount_cents: Math.round(p.amount * 100),
      currency: p.currency,
      method: p.method ?? null,
      paid_at: p.paidAt ?? null,
    },
    { onConflict: 'provider_payment_id' },
  )
  if (error) throw error
  if (prev === status) return 'processed' // nada mudou

  const plan = await planOf(admin, sub.plan_id)
  const patch = paymentTransition(sub, status, { interval: plan.interval, graceDays: plan.grace_days, paidAt: p.paidAt ? new Date(p.paidAt) : new Date(), now: new Date(), firstApproval })
  if (patch) {
    const { error: uErr } = await admin.from('subscriptions').update(patch).eq('id', sub.id)
    if (uErr) throw uErr
    await audit(admin, sub, `subscription.payment_${status}`, { payment_id: p.id, new_status: patch.status ?? sub.status })
  }
  // Cupom: resgata no primeiro pagamento aprovado da assinatura.
  if (firstApproval && sub.coupon_id) {
    const { count } = await admin.from('payments').select('id', { count: 'exact', head: true }).eq('subscription_id', sub.id).in('status', ['approved', 'authorized'])
    if ((count ?? 0) === 1) await admin.rpc('redeem_coupon', { cid: sub.coupon_id })
  }
  return 'processed'
}

async function handlePreapproval(admin: SupabaseClient, id: string) {
  const pre = await getPreapproval(id)
  const sub = (await subByProviderId(admin, pre.id)) ?? (pre.external_reference ? ((await admin.from('subscriptions').select('*').eq('id', pre.external_reference).maybeSingle()).data as Sub | null) : null)
  if (!sub) return 'ignored'
  const plan = await planOf(admin, sub.plan_id)
  const patch = preapprovalTransition(sub, pre.status, { trialDays: plan.trial_days, now: new Date() })
  if (patch) {
    await admin.from('subscriptions').update({ ...patch, provider_subscription_id: pre.id }).eq('id', sub.id)
    await audit(admin, sub, `subscription.preapproval_${pre.status}`, {})
  }
  return 'processed'
}

async function handleAuthorizedPayment(admin: SupabaseClient, id: string) {
  const ap = await getAuthorizedPayment(id)
  const sub = await subByProviderId(admin, ap.preapproval_id)
  if (!sub) return 'ignored'
  if (!ap.payment?.id) return 'ignored' // cobrança agendada, ainda sem pagamento
  // Confirma o pagamento na API de pagamentos (fonte da verdade do status).
  const pay = await getPayment(String(ap.payment.id))
  return applyPayment(admin, sub, { id: String(pay.id), status: pay.status, status_detail: pay.status_detail, amount: pay.transaction_amount, currency: pay.currency_id, method: pay.payment_method_id, paidAt: pay.date_approved })
}

async function handlePayment(admin: SupabaseClient, id: string) {
  const pay = await getPayment(id)
  const ref = pay.external_reference
  const preId = (pay.metadata?.preapproval_id as string | undefined) ?? null
  let sub: Sub | null = null
  if (ref) sub = (await admin.from('subscriptions').select('*').eq('id', ref).maybeSingle()).data as Sub | null
  if (!sub && preId) sub = await subByProviderId(admin, preId)
  if (!sub) return 'ignored'
  return applyPayment(admin, sub, { id: String(pay.id), status: pay.status, status_detail: pay.status_detail, amount: pay.transaction_amount, currency: pay.currency_id, method: pay.payment_method_id, paidAt: pay.date_approved })
}

Deno.serve(
  createHandler('payment-webhook', async (req) => {
    const url = new URL(req.url)
    const raw = await req.text()
    if (raw.length > 20_000) throw new HttpError(413, 'payload_too_large', 'Payload muito grande.')
    let body: { id?: string | number; type?: string; topic?: string; action?: string; data?: { id?: string | number } } = {}
    try {
      body = raw ? JSON.parse(raw) : {}
    } catch {
      throw new HttpError(400, 'invalid_json', 'JSON inválido.')
    }
    const topic = url.searchParams.get('type') ?? url.searchParams.get('topic') ?? body.type ?? body.topic ?? ''
    const dataId = url.searchParams.get('data.id') ?? (body.data?.id != null ? String(body.data.id) : null) ?? url.searchParams.get('id')
    const requestId = req.headers.get('x-request-id')

    const valid = await verifyMercadoPagoSignature({ secret: requireSecret('MERCADO_PAGO_WEBHOOK_SECRET'), signatureHeader: req.headers.get('x-signature'), requestId, dataId })
    if (!valid) {
      log('warn', 'payment-webhook', 'invalid_signature', { topic })
      throw new HttpError(401, 'invalid_signature', 'Assinatura inválida.')
    }
    if (!dataId) return ok(req, { status: 'ignored' })

    const admin = adminClient()
    const eventKey = body.id != null ? `notification:${body.id}` : `${topic}:${dataId}:${body.action ?? ''}:${requestId ?? ''}`
    const { data: inserted } = await admin
      .from('webhook_events')
      .upsert({ provider: 'mercado_pago', event_key: eventKey, topic, resource_id: dataId }, { onConflict: 'provider,event_key', ignoreDuplicates: true })
      .select('id')
    let eventId = (inserted as { id: string }[] | null)?.[0]?.id
    if (!eventId) {
      const { data: prev } = await admin.from('webhook_events').select('id, status').eq('provider', 'mercado_pago').eq('event_key', eventKey).single()
      const p = prev as { id: string; status: string }
      if (p.status === 'processed' || p.status === 'ignored') return ok(req, { status: 'duplicate' })
      eventId = p.id // falhou antes: reprocessa
    }

    try {
      let result: string
      if (topic === 'subscription_preapproval' || topic === 'preapproval') result = await handlePreapproval(admin, dataId)
      else if (topic === 'subscription_authorized_payment' || topic === 'authorized_payment') result = await handleAuthorizedPayment(admin, dataId)
      else if (topic === 'payment') result = await handlePayment(admin, dataId)
      else result = 'ignored'
      await admin.from('webhook_events').update({ status: result, processed_at: new Date().toISOString(), error: null }).eq('id', eventId)
      return ok(req, { status: result })
    } catch (err) {
      await admin.from('webhook_events').update({ status: 'failed', error: err instanceof Error ? err.message.slice(0, 300) : 'erro' }).eq('id', eventId)
      throw err
    }
  }),
)
