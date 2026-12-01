import { requireSupabase } from '@/lib/supabase'
import { invokeEdgeFunction } from '@/services/edgeFunctions'
import type { PaymentRow, PlanRow, SubscriptionRow } from '@/types/domain'

/** Planos ativos (leitura pública permitida pela RLS). */
export async function listActivePlans(): Promise<PlanRow[]> {
  const { data, error } = await requireSupabase().from('subscription_plans').select('*').eq('is_active', true).order('sort_order').order('price_cents')
  if (error) throw error
  return (data ?? []) as PlanRow[]
}

export async function getMySubscriptions(userId: string): Promise<SubscriptionRow[]> {
  const { data, error } = await requireSupabase().from('subscriptions').select('*, subscription_plans(*)').eq('user_id', userId).order('created_at', { ascending: false }).limit(10)
  if (error) throw error
  return (data ?? []) as SubscriptionRow[]
}

export async function listMyPayments(userId: string): Promise<PaymentRow[]> {
  const { data, error } = await requireSupabase().from('payments').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(50)
  if (error) throw error
  return (data ?? []) as PaymentRow[]
}

export interface Quote {
  price: { listCents: number; baseCents: number; discountCents: number; finalCents: number; promoApplied: boolean }
  trial_days: number
}

export const quotePlan = (planId: string, couponCode?: string) => invokeEdgeFunction<Quote>('manage-subscription', { action: 'quote', plan_id: planId, ...(couponCode ? { coupon_code: couponCode } : {}) })
export const startCheckout = (planId: string, couponCode?: string) =>
  invokeEdgeFunction<{ init_point: string; subscription_id: string }>('manage-subscription', { action: 'checkout', plan_id: planId, ...(couponCode ? { coupon_code: couponCode } : {}) })
export const syncSubscription = () => invokeEdgeFunction<{ status: SubscriptionRow['status'] | null; provider_status?: string }>('manage-subscription', { action: 'sync' })
export const cancelSubscription = () => invokeEdgeFunction<{ access_until: string | null }>('manage-subscription', { action: 'cancel' })
export const reactivateSubscription = () => invokeEdgeFunction<{ init_point: string }>('manage-subscription', { action: 'reactivate' })

/** Somente URLs do Mercado Pago são aceitas como destino do checkout. */
export function isMercadoPagoUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && /(^|\.)mercadopago\.com(\.br)?$/.test(u.hostname)
  } catch {
    return false
  }
}

/** Checkout da Kiwify: somente https://pay.kiwify.com.br/<código>. */
export function isKiwifyUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && u.hostname === 'pay.kiwify.com.br' && !u.port && !u.username && !u.password
  } catch {
    return false
  }
}

/** Destinos de checkout aceitos (anti open redirect): Mercado Pago ou Kiwify. */
export const isCheckoutUrl = (url: string) => isMercadoPagoUrl(url) || isKiwifyUrl(url)

export const providerName = (p: { provider?: string | null } | null | undefined) => (p?.provider === 'kiwify' ? 'Kiwify' : 'Mercado Pago')
export const planProviderName = (p: { kiwify_checkout_url?: string | null } | null | undefined) => (p?.kiwify_checkout_url ? 'Kiwify' : 'Mercado Pago')

/** Acesso liberado pelo administrador, sem cobrança. */
export const isCourtesy = (s: { provider?: string | null } | null | undefined) => s?.provider === 'courtesy'

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionRow['status'], string> = {
  pending: 'Aguardando pagamento',
  trialing: 'Período de teste',
  active: 'Ativa',
  past_due: 'Pagamento pendente',
  grace_period: 'Em carência',
  canceled: 'Cancelada',
  expired: 'Expirada',
}

export const PAYMENT_STATUS_LABEL: Record<PaymentRow['status'], string> = {
  pending: 'Pendente',
  approved: 'Aprovado',
  authorized: 'Autorizado',
  in_process: 'Em análise',
  rejected: 'Recusado',
  refunded: 'Estornado',
  cancelled: 'Cancelado',
  charged_back: 'Contestado',
}
