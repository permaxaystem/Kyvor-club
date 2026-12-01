/**
 * Edge Function: manage-subscription
 * Ações (usuário autenticado):
 *  - quote:      calcula o preço final (promoção + cupom) validado no servidor.
 *  - checkout:   cria a assinatura recorrente (preapproval) no Mercado Pago e retorna o link de pagamento.
 *                Planos com `kiwify_checkout_url` são vendidos pela Kiwify: cria a assinatura pendente e
 *                devolve o link do checkout com `sck` = id dela (o webhook kiwify-webhook libera o acesso).
 *  - sync:       consulta o Mercado Pago e atualiza o status local (retorno do checkout).
 *  - cancel:     cancela a recorrência no Mercado Pago; o acesso segue até o fim do período pago.
 *                Na Kiwify o cancelamento é feito pelo assinante na própria Kiwify (a API pública não cancela).
 *  - reactivate: cria nova recorrência começando no fim do período atual (sem cobrança em dobro).
 * O acesso nunca é liberado por informação do navegador: somente pelo status confirmado no provedor.
 * Nenhum dado de cartão passa pelo KYVOR: o pagamento acontece no ambiente do Mercado Pago.
 */
import { z } from 'zod'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { createHandler } from '../_shared/handler.ts'
import { HttpError, ok, readJson } from '../_shared/http.ts'
import { adminClient, requireUser } from '../_shared/supabase.ts'
import { requireSecret } from '../_shared/env.ts'
import { createPreapproval, getPreapproval, updatePreapprovalStatus } from '../_shared/mercadopago.ts'
import { buildKiwifyCheckoutUrl, isKiwifyCheckoutUrl } from '../_shared/engine/kiwify.ts'
import { checkoutPrice, couponError, preapprovalTransition, type CouponRule, type PlanPricing, type SubState } from '../_shared/engine/billing.ts'

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('quote'), plan_id: z.uuid(), coupon_code: z.string().trim().max(30).optional() }),
  z.object({ action: z.literal('checkout'), plan_id: z.uuid(), coupon_code: z.string().trim().max(30).optional() }),
  z.object({ action: z.literal('sync') }),
  z.object({ action: z.literal('cancel') }),
  z.object({ action: z.literal('reactivate') }),
])

type Plan = PlanPricing & { name: string; is_active: boolean; kiwify_checkout_url: string | null }
type Sub = SubState & { id: string; plan_id: string; provider: string; provider_subscription_id: string | null; coupon_id: string | null; created_at: string }

async function loadPlan(admin: SupabaseClient, planId: string): Promise<Plan> {
  const { data } = await admin.from('subscription_plans').select('*').eq('id', planId).maybeSingle()
  const plan = data as Plan | null
  if (!plan || !plan.is_active) throw new HttpError(404, 'plan_not_found', 'Plano indisponível.')
  return plan
}

async function resolveCoupon(admin: SupabaseClient, code: string | undefined, planId: string): Promise<CouponRule | null> {
  if (!code) return null
  const { data } = await admin.from('coupons').select('*').eq('code', code).maybeSingle()
  const err = couponError(data as CouponRule | null, planId)
  if (err) throw new HttpError(422, 'invalid_coupon', err)
  return data as CouponRule
}

async function currentSub(admin: SupabaseClient, userId: string): Promise<Sub | null> {
  const { data } = await admin
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(5)
  const subs = (data ?? []) as Sub[]
  return subs.find((s) => ['active', 'trialing', 'past_due', 'grace_period'].includes(s.status)) ?? subs[0] ?? null
}

const hasAccess = (s: Sub | null) =>
  !!s && (['active', 'trialing'].includes(s.status) || (['past_due', 'grace_period'].includes(s.status) && !!s.grace_until && new Date(s.grace_until) > new Date()))

const isKiwifyPlan = (plan: Plan) => !!plan.kiwify_checkout_url && isKiwifyCheckoutUrl(plan.kiwify_checkout_url)

/**
 * Checkout pela Kiwify: o preço e os cupons são os do produto na Kiwify. A assinatura fica pendente
 * até o webhook confirmar a venda na API da Kiwify. `keepPeriodEnd` preserva o período já pago (reativação).
 */
async function kiwifyCheckout(admin: SupabaseClient, user: User, plan: Plan, keepPeriodEnd?: string | null) {
  const price = checkoutPrice(plan, null)
  const { data: sub, error } = await admin
    .from('subscriptions')
    .insert({ user_id: user.id, plan_id: plan.id, provider: 'kiwify', status: 'pending', price_cents: price.finalCents, current_period_end: keepPeriodEnd ?? null })
    .select('id')
    .single()
  if (error) throw error
  const subId = (sub as { id: string }).id
  return { init_point: buildKiwifyCheckoutUrl(plan.kiwify_checkout_url!, subId), subscription_id: subId, price }
}

async function discardPendings(admin: SupabaseClient, userId: string) {
  // Descarta tentativas pendentes anteriores (o usuário pode trocar de plano antes de pagar).
  const { data: pendings } = await admin.from('subscriptions').select('id, provider, provider_subscription_id').eq('user_id', userId).eq('status', 'pending')
  for (const p of (pendings ?? []) as { id: string; provider: string; provider_subscription_id: string | null }[]) {
    if (p.provider === 'mercado_pago' && p.provider_subscription_id) await updatePreapprovalStatus(p.provider_subscription_id, 'cancelled').catch(() => undefined)
    await admin.from('subscriptions').update({ status: 'canceled', canceled_at: new Date().toISOString() }).eq('id', p.id)
  }
}

async function checkout(admin: SupabaseClient, user: User, planId: string, code?: string, startDate?: string) {
  if (!user.email) throw new HttpError(422, 'email_required', 'Sua conta precisa de um e-mail confirmado para assinar.')
  const plan = await loadPlan(admin, planId)
  if (isKiwifyPlan(plan)) {
    if (code) throw new HttpError(422, 'coupon_on_provider', 'Neste plano, o cupom é aplicado direto no checkout da Kiwify.')
    await discardPendings(admin, user.id)
    return kiwifyCheckout(admin, user, plan)
  }
  const coupon = await resolveCoupon(admin, code, planId)
  const price = checkoutPrice(plan, coupon)

  await discardPendings(admin, user.id)

  const { data: sub, error } = await admin
    .from('subscriptions')
    .insert({ user_id: user.id, plan_id: plan.id, coupon_id: coupon?.id ?? null, status: 'pending', price_cents: price.finalCents })
    .select('id')
    .single()
  if (error) throw error
  const subId = (sub as { id: string }).id

  const pre = await createPreapproval({
    reason: `KYVOR CLUB · ${plan.name}`,
    payerEmail: user.email,
    amount: price.finalCents / 100,
    months: plan.interval === 'yearly' ? 12 : 1,
    backUrl: `${requireSecret('APP_URL').replace(/\/$/, '')}/subscription?checkout=return`,
    externalReference: subId,
    freeTrialDays: startDate ? undefined : plan.trial_days || undefined,
    startDate,
    idempotencyKey: subId,
  })
  if (!pre.init_point) throw new HttpError(502, 'payment_provider_error', 'O Mercado Pago não retornou o link de pagamento.')
  await admin.from('subscriptions').update({ provider_subscription_id: pre.id }).eq('id', subId)
  return { init_point: pre.init_point, subscription_id: subId, price }
}

async function sync(admin: SupabaseClient, userId: string) {
  const sub = await currentSub(admin, userId)
  // Kiwify: o status só muda pelo webhook (com a venda confirmada na API); aqui apenas lê o local.
  if (sub?.provider === 'kiwify') return { status: sub.status, provider: 'kiwify' }
  if (!sub?.provider_subscription_id) return { status: sub?.status ?? null }
  const pre = await getPreapproval(sub.provider_subscription_id)
  if (pre.external_reference && pre.external_reference !== sub.id) throw new HttpError(409, 'mismatch', 'Assinatura não confere com o provedor.')
  const { data: plan } = await admin.from('subscription_plans').select('trial_days').eq('id', sub.plan_id).single()
  const patch = preapprovalTransition(sub, pre.status, { trialDays: (plan as { trial_days: number }).trial_days, now: new Date() })
  if (patch) await admin.from('subscriptions').update(patch).eq('id', sub.id)
  return { status: patch?.status ?? sub.status, provider_status: pre.status }
}

const COURTESY_ERROR = () => new HttpError(409, 'courtesy_access', 'Seu acesso é cortesia e não tem cobrança. Fale com o suporte para alterá-lo.')

async function cancel(admin: SupabaseClient, userId: string) {
  const sub = await currentSub(admin, userId)
  if (sub?.provider === 'courtesy') throw COURTESY_ERROR()
  if (!sub || !hasAccess(sub) || sub.cancel_at_period_end) throw new HttpError(409, 'nothing_to_cancel', 'Não há assinatura ativa para cancelar.')
  if (sub.provider === 'kiwify') {
    // Cancelar só no banco não interromperia as cobranças: o assinante cancela na Kiwify e o webhook atualiza aqui.
    throw new HttpError(409, 'cancel_on_provider', 'Esta assinatura foi feita pela Kiwify. Cancele pelo link "Gerenciar assinatura" no e-mail da compra ou na sua área de cliente Kiwify.')
  }
  if (sub.provider_subscription_id) await updatePreapprovalStatus(sub.provider_subscription_id, 'cancelled')
  const { error } = await admin.from('subscriptions').update({ cancel_at_period_end: true, canceled_at: new Date().toISOString() }).eq('id', sub.id)
  if (error) throw error
  return { access_until: sub.current_period_end }
}

async function reactivate(admin: SupabaseClient, user: User) {
  const sub = await currentSub(admin, user.id)
  if (sub?.provider === 'courtesy') throw COURTESY_ERROR()
  if (!sub || !sub.cancel_at_period_end || !hasAccess(sub)) throw new HttpError(409, 'cannot_reactivate', 'Escolha um plano para assinar novamente.')
  // Nova recorrência começando quando o período atual termina: sem cobrança duplicada.
  const start = sub.current_period_end && new Date(sub.current_period_end) > new Date() ? sub.current_period_end : undefined
  const res = await checkoutKeepingCurrent(admin, user, sub, start)
  return res
}

/** Reativação: cria a nova recorrência sem descartar a assinatura vigente. */
async function checkoutKeepingCurrent(admin: SupabaseClient, user: User, current: Sub, startDate?: string) {
  if (!user.email) throw new HttpError(422, 'email_required', 'Sua conta precisa de um e-mail confirmado para assinar.')
  const plan = await loadPlan(admin, current.plan_id)
  if (isKiwifyPlan(plan)) return kiwifyCheckout(admin, user, plan, current.current_period_end)
  const price = checkoutPrice(plan, null)
  const { data: sub, error } = await admin
    .from('subscriptions')
    .insert({ user_id: user.id, plan_id: plan.id, status: 'pending', price_cents: price.finalCents, current_period_end: current.current_period_end })
    .select('id')
    .single()
  if (error) throw error
  const subId = (sub as { id: string }).id
  const pre = await createPreapproval({
    reason: `KYVOR CLUB · ${plan.name}`,
    payerEmail: user.email,
    amount: price.finalCents / 100,
    months: plan.interval === 'yearly' ? 12 : 1,
    backUrl: `${requireSecret('APP_URL').replace(/\/$/, '')}/subscription?checkout=return`,
    externalReference: subId,
    startDate,
    idempotencyKey: subId,
  })
  if (!pre.init_point) throw new HttpError(502, 'payment_provider_error', 'O Mercado Pago não retornou o link de pagamento.')
  await admin.from('subscriptions').update({ provider_subscription_id: pre.id }).eq('id', subId)
  return { init_point: pre.init_point, subscription_id: subId, price }
}

Deno.serve(
  createHandler('manage-subscription', async (req) => {
    const user = await requireUser(req)
    const body = Body.parse(await readJson(req))
    const admin = adminClient()
    switch (body.action) {
      case 'quote': {
        const plan = await loadPlan(admin, body.plan_id)
        const coupon = await resolveCoupon(admin, body.coupon_code, plan.id)
        return ok(req, { price: checkoutPrice(plan, coupon), trial_days: plan.trial_days })
      }
      case 'checkout': {
        if (hasAccess(await currentSub(admin, user.id))) throw new HttpError(409, 'already_subscribed', 'Você já tem uma assinatura ativa.')
        return ok(req, await checkout(admin, user, body.plan_id, body.coupon_code))
      }
      case 'sync':
        return ok(req, await sync(admin, user.id))
      case 'cancel':
        return ok(req, await cancel(admin, user.id))
      case 'reactivate':
        return ok(req, await reactivate(admin, user))
    }
  }),
)
