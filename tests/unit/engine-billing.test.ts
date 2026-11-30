import { describe, expect, it } from 'vitest'
import { checkoutPrice, couponError, MIN_CHARGE_CENTS, paymentTransition, preapprovalTransition, toPaymentStatus, type CouponRule, type PlanPricing, type SubState } from '@engine/billing.ts'

const now = new Date('2026-11-30T12:00:00Z')
const plan: PlanPricing = { id: 'p1', interval: 'monthly', price_cents: 4990, promo_price_cents: 3990, promo_ends_at: '2026-12-31T00:00:00Z', trial_days: 0, grace_days: 5 }
const coupon: CouponRule = { id: 'c', is_active: true, valid_from: '2026-11-01T00:00:00Z', valid_until: null, max_redemptions: 10, redemptions: 0, plan_ids: [], discount_percent: 10, discount_cents: null }
const sub = (o: Partial<SubState> = {}): SubState => ({ status: 'active', current_period_start: null, current_period_end: '2026-12-10T00:00:00Z', grace_until: null, cancel_at_period_end: false, ...o })

describe('preço e cupom', () => {
  it('aplica promoção vigente e cupom percentual', () => {
    expect(checkoutPrice(plan, coupon, now)).toMatchObject({ baseCents: 3990, discountCents: 399, finalCents: 3591, promoApplied: true })
  })
  it('promoção expirada usa preço cheio; desconto fixo nunca zera o valor', () => {
    const p = checkoutPrice({ ...plan, promo_ends_at: '2026-11-01T00:00:00Z' }, { ...coupon, discount_percent: null, discount_cents: 999999 }, now)
    expect(p.baseCents).toBe(4990)
    expect(p.finalCents).toBe(MIN_CHARGE_CENTS)
  })
  it('valida cupom', () => {
    expect(couponError(coupon, 'p1', now)).toBeNull()
    expect(couponError({ ...coupon, valid_until: '2026-11-29T00:00:00Z' }, 'p1', now)).toMatch(/expirou/)
    expect(couponError({ ...coupon, redemptions: 10 }, 'p1', now)).toMatch(/limite/)
    expect(couponError({ ...coupon, plan_ids: ['outro'] }, 'p1', now)).toMatch(/não vale/)
    expect(couponError({ ...coupon, is_active: false }, 'p1', now)).toMatch(/inválido/)
    expect(couponError(null, 'p1', now)).toMatch(/inválido/)
  })
})

describe('transições por pagamento', () => {
  const opts = { interval: 'monthly' as const, graceDays: 5, paidAt: now, now, firstApproval: true }
  it('pagamento aprovado ativa e estende a partir do fim do período vigente', () => {
    const p = paymentTransition(sub(), 'approved', opts)!
    expect(p.status).toBe('active')
    expect(p.current_period_start).toBe('2026-12-10T00:00:00.000Z')
    expect(p.current_period_end).toBe('2027-01-10T00:00:00.000Z')
  })
  it('primeiro pagamento parte da data do pagamento', () => {
    const p = paymentTransition(sub({ status: 'pending', current_period_end: null }), 'approved', opts)!
    expect(p.current_period_end).toBe('2026-12-30T12:00:00.000Z')
  })
  it('é idempotente: reprocessar o mesmo pagamento não estende de novo', () => {
    expect(paymentTransition(sub(), 'approved', { ...opts, firstApproval: false })).toBeNull()
  })
  it('falha de cobrança abre carência a partir do fim do período', () => {
    const p = paymentTransition(sub(), 'rejected', opts)!
    expect(p).toEqual({ status: 'past_due', grace_until: '2026-12-15T00:00:00.000Z' })
    expect(paymentTransition(sub({ status: 'past_due', grace_until: '2026-12-15T00:00:00Z' }), 'rejected', opts)).toEqual({ status: 'past_due' })
  })
  it('falha em assinatura pendente não muda nada; estorno encerra', () => {
    expect(paymentTransition(sub({ status: 'pending' }), 'rejected', opts)).toBeNull()
    expect(paymentTransition(sub(), 'charged_back', opts)!.status).toBe('canceled')
    expect(paymentTransition(sub(), 'in_process', opts)).toBeNull()
  })
})

describe('transições da assinatura (preapproval)', () => {
  it('autorizada com teste grátis libera trial; sem teste aguarda pagamento', () => {
    expect(preapprovalTransition(sub({ status: 'pending' }), 'authorized', { trialDays: 7, now })!.status).toBe('trialing')
    expect(preapprovalTransition(sub({ status: 'pending' }), 'authorized', { trialDays: 0, now })).toBeNull()
  })
  it('cancelamento mantém acesso até o fim do período pago', () => {
    expect(preapprovalTransition(sub(), 'cancelled', { trialDays: 0, now })).toMatchObject({ cancel_at_period_end: true })
    expect(preapprovalTransition(sub({ status: 'pending' }), 'cancelled', { trialDays: 0, now })!.status).toBe('canceled')
  })
  it('mapeia status do provedor', () => {
    expect(toPaymentStatus('in_mediation')).toBe('in_process')
    expect(toPaymentStatus('approved')).toBe('approved')
    expect(toPaymentStatus('weird')).toBeNull()
  })
})
