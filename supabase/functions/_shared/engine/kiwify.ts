/**
 * Regras puras da integração Kiwify (testáveis no Node).
 * O acesso continua nascendo de dados confirmados no provedor: o webhook (assinado) diz o que
 * aconteceu e, para liberar acesso, a venda é reconsultada na API pública da Kiwify.
 */
import type { PayStatus } from './billing.ts'

/** Somente links de checkout da Kiwify (https://pay.kiwify.com.br/<código>). */
export function isKiwifyCheckoutUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && u.hostname === 'pay.kiwify.com.br' && /^\/[A-Za-z0-9_-]{3,64}\/?$/.test(u.pathname) && !u.username && !u.password && !u.port
  } catch {
    return false
  }
}

/**
 * Monta o link do checkout com o rastreio `sck` = id da assinatura pendente no KYVOR.
 * A Kiwify devolve o `sck` na venda (tracking.sck), o que vincula o pagamento à conta certa
 * mesmo que o comprador use outro e-mail no checkout.
 */
export function buildKiwifyCheckoutUrl(base: string, subscriptionId: string): string {
  if (!isKiwifyCheckoutUrl(base)) throw new Error('invalid_kiwify_checkout_url')
  const u = new URL(base)
  u.search = ''
  u.hash = ''
  u.searchParams.set('sck', subscriptionId)
  return u.toString()
}

export type KiwifyAction = 'approve' | 'refund' | 'chargeback' | 'reject' | 'late' | 'cancel' | 'ignore'

/** Mapeia `webhook_event_type` para a ação no KYVOR. */
export function kiwifyAction(eventType: string): KiwifyAction {
  switch (eventType) {
    case 'order_approved':
    case 'subscription_renewed':
      return 'approve'
    case 'order_refunded':
      return 'refund'
    case 'chargeback':
      return 'chargeback'
    case 'order_rejected':
      return 'reject'
    case 'subscription_late':
      return 'late'
    case 'subscription_canceled':
      return 'cancel'
    default:
      // boleto/pix gerado, carrinho abandonado, teste grátis etc.: não mudam o acesso.
      return 'ignore'
  }
}

/** Status da venda na API que confirma cada ação (as que liberam ou estornam exigem confirmação). */
export function saleConfirms(action: KiwifyAction, saleStatus: string | null | undefined): boolean {
  const s = (saleStatus ?? '').toLowerCase()
  if (action === 'approve') return s === 'paid' || s === 'approved'
  if (action === 'refund') return s === 'refunded'
  if (action === 'chargeback') return s === 'chargedback' || s === 'charged_back'
  return false
}

export function paymentStatusFor(action: KiwifyAction): PayStatus | null {
  if (action === 'approve') return 'approved'
  if (action === 'refund') return 'refunded'
  if (action === 'chargeback') return 'charged_back'
  if (action === 'reject') return 'rejected'
  return null
}

/** Chave de idempotência: o mesmo evento da mesma venda/assinatura é processado uma única vez. */
export function kiwifyEventKey(e: { webhook_event_type: string; order_id?: string | null; subscription_id?: string | null }): string {
  return `${e.webhook_event_type}:${e.order_id ?? ''}:${e.subscription_id ?? ''}`
}

/** Datas do webhook vêm como "YYYY-MM-DD HH:mm" (horário de Brasília); as da API, em ISO-8601. */
export function parseKiwifyDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim())
  const d = m ? new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? '00'}-03:00`) : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

export const KIWIFY_PAYMENT_PREFIX = 'kiwify:'
export const kiwifyPaymentId = (orderId: string) => `${KIWIFY_PAYMENT_PREFIX}${orderId}`
