/**
 * Regras de cobrança (puras e testáveis). O estado de acesso SEMPRE nasce de dados
 * confirmados no Mercado Pago (consulta direta à API), nunca do frontend.
 */
export type SubStatus = 'pending' | 'trialing' | 'active' | 'past_due' | 'grace_period' | 'canceled' | 'expired'
export type PayStatus = 'pending' | 'approved' | 'authorized' | 'in_process' | 'in_mediation' | 'rejected' | 'cancelled' | 'refunded' | 'charged_back'

export interface PlanPricing {
  id: string
  interval: 'monthly' | 'yearly'
  price_cents: number
  promo_price_cents: number | null
  promo_ends_at: string | null
  trial_days: number
  grace_days: number
}

export interface CouponRule {
  id: string
  is_active: boolean
  valid_from: string
  valid_until: string | null
  max_redemptions: number | null
  redemptions: number
  plan_ids: string[]
  discount_percent: number | null
  discount_cents: number | null
}

/** Valor mínimo cobrado (Mercado Pago não aceita assinaturas com valor irrisório). */
export const MIN_CHARGE_CENTS = 500

export function couponError(c: CouponRule | null, planId: string, now = new Date()): string | null {
  if (!c || !c.is_active) return 'Cupom inválido.'
  if (new Date(c.valid_from) > now) return 'Este cupom ainda não está válido.'
  if (c.valid_until && new Date(c.valid_until) < now) return 'Este cupom expirou.'
  if (c.max_redemptions != null && c.redemptions >= c.max_redemptions) return 'Este cupom atingiu o limite de usos.'
  if (c.plan_ids.length > 0 && !c.plan_ids.includes(planId)) return 'Este cupom não vale para o plano escolhido.'
  return null
}

export function checkoutPrice(plan: PlanPricing, coupon: CouponRule | null, now = new Date()) {
  const promoValid = plan.promo_price_cents != null && (!plan.promo_ends_at || new Date(plan.promo_ends_at) > now)
  const base = promoValid ? plan.promo_price_cents! : plan.price_cents
  let discount = 0
  if (coupon) discount = coupon.discount_percent != null ? Math.round((base * coupon.discount_percent) / 100) : Math.min(base, coupon.discount_cents ?? 0)
  const final = Math.max(MIN_CHARGE_CENTS, base - discount)
  return { listCents: plan.price_cents, baseCents: base, discountCents: base - final, finalCents: final, promoApplied: promoValid }
}

export function addInterval(date: Date, interval: 'monthly' | 'yearly'): Date {
  const d = new Date(date)
  if (interval === 'yearly') d.setUTCFullYear(d.getUTCFullYear() + 1)
  else d.setUTCMonth(d.getUTCMonth() + 1)
  return d
}

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000)

export interface SubState {
  status: SubStatus
  current_period_start: string | null
  current_period_end: string | null
  grace_until: string | null
  cancel_at_period_end: boolean
}

export type SubPatch = Partial<SubState> & { canceled_at?: string | null }

/**
 * Transição por pagamento confirmado no provedor.
 * `firstApproval` deve ser true apenas na primeira vez que ESTE pagamento é visto como aprovado
 * (garante idempotência: reprocessar o mesmo evento não estende o período duas vezes).
 */
export function paymentTransition(sub: SubState, status: PayStatus, opts: { interval: 'monthly' | 'yearly'; graceDays: number; paidAt: Date; now: Date; firstApproval: boolean }): SubPatch | null {
  if (status === 'approved' || status === 'authorized') {
    if (!opts.firstApproval) return null
    const currentEnd = sub.current_period_end ? new Date(sub.current_period_end) : null
    const start = currentEnd && currentEnd > opts.paidAt ? currentEnd : opts.paidAt
    return { status: 'active', current_period_start: start.toISOString(), current_period_end: addInterval(start, opts.interval).toISOString(), grace_until: null }
  }
  if (status === 'rejected' || status === 'cancelled') {
    // Falha de cobrança: carência a partir do fim do período (ou de agora), sem perder o acesso imediatamente.
    if (!['active', 'trialing', 'past_due', 'grace_period'].includes(sub.status)) return null
    if (sub.grace_until) return { status: 'past_due' }
    const from = sub.current_period_end && new Date(sub.current_period_end) > opts.now ? new Date(sub.current_period_end) : opts.now
    return { status: 'past_due', grace_until: addDays(from, opts.graceDays).toISOString() }
  }
  if (status === 'refunded' || status === 'charged_back') {
    return { status: 'canceled', current_period_end: opts.now.toISOString(), grace_until: null, canceled_at: opts.now.toISOString() }
  }
  return null // pending / in_process / in_mediation: aguarda
}

/** Transição pelo status da assinatura (preapproval) consultado no provedor. */
export function preapprovalTransition(sub: SubState, mpStatus: 'pending' | 'authorized' | 'paused' | 'cancelled', opts: { trialDays: number; now: Date }): SubPatch | null {
  if (mpStatus === 'authorized') {
    if (sub.status === 'pending' && opts.trialDays > 0) {
      return { status: 'trialing', current_period_start: opts.now.toISOString(), current_period_end: addDays(opts.now, opts.trialDays).toISOString() }
    }
    return null // sem teste grátis, o acesso só é liberado com o pagamento aprovado
  }
  if (mpStatus === 'cancelled') {
    if (sub.status === 'pending') return { status: 'canceled', canceled_at: opts.now.toISOString() }
    if (sub.status === 'canceled' || sub.status === 'expired') return null
    // Mantém o acesso até o fim do período já pago.
    return { cancel_at_period_end: true, canceled_at: opts.now.toISOString() }
  }
  if (mpStatus === 'paused') {
    if (sub.status === 'active' || sub.status === 'trialing') return { status: 'past_due', grace_until: sub.current_period_end ?? opts.now.toISOString() }
    return null
  }
  return null
}

/** Mapeia status do Mercado Pago para o enum do banco. */
export function toPaymentStatus(s: string): PayStatus | null {
  const ok: PayStatus[] = ['pending', 'approved', 'authorized', 'in_process', 'rejected', 'cancelled', 'refunded', 'charged_back']
  if (s === 'in_mediation') return 'in_process'
  return (ok as string[]).includes(s) ? (s as PayStatus) : null
}
