import { HttpError } from './http.ts'
import { requireSecret } from './env.ts'
import { log } from './logger.ts'

const API = 'https://api.mercadopago.com'

async function mp<T>(path: string, init: RequestInit & { idempotencyKey?: string } = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${requireSecret('MERCADO_PAGO_ACCESS_TOKEN')}`,
      'Content-Type': 'application/json',
      ...(init.idempotencyKey ? { 'X-Idempotency-Key': init.idempotencyKey } : {}),
      ...(init.headers ?? {}),
    },
  })
  if (!res.ok) {
    log('error', 'mercadopago', 'api_error', { path: path.split('?')[0] ?? path, status: res.status })
    throw new HttpError(502, 'payment_provider_error', 'Não foi possível comunicar com o Mercado Pago. Tente novamente.')
  }
  return (await res.json()) as T
}

export interface Preapproval {
  id: string
  status: 'pending' | 'authorized' | 'paused' | 'cancelled'
  init_point?: string
  external_reference?: string
  payer_email?: string
  next_payment_date?: string
  date_created?: string
  auto_recurring?: { frequency: number; frequency_type: string; transaction_amount: number; currency_id: string; start_date?: string; end_date?: string }
}

/** Cria assinatura (preapproval) pendente; o usuário autoriza o pagamento no init_point do Mercado Pago. */
export function createPreapproval(p: {
  reason: string
  payerEmail: string
  amount: number
  months: 1 | 12
  backUrl: string
  externalReference: string
  freeTrialDays?: number
  /** Início da cobrança (ex.: reativação ao fim do período já pago). */
  startDate?: string
  idempotencyKey: string
}) {
  return mp<Preapproval>('/preapproval', {
    method: 'POST',
    idempotencyKey: p.idempotencyKey,
    body: JSON.stringify({
      reason: p.reason.slice(0, 120),
      payer_email: p.payerEmail,
      external_reference: p.externalReference,
      back_url: p.backUrl,
      status: 'pending',
      auto_recurring: {
        frequency: p.months,
        frequency_type: 'months',
        transaction_amount: Math.round(p.amount * 100) / 100,
        currency_id: 'BRL',
        ...(p.startDate ? { start_date: p.startDate } : {}),
        ...(p.freeTrialDays ? { free_trial: { frequency: p.freeTrialDays, frequency_type: 'days' } } : {}),
      },
    }),
  })
}

export const getPreapproval = (id: string) => mp<Preapproval>(`/preapproval/${encodeURIComponent(id)}`)

export const updatePreapprovalStatus = (id: string, status: 'cancelled' | 'paused' | 'authorized') =>
  mp<Preapproval>(`/preapproval/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ status }) })

export interface MpPayment {
  id: number | string
  status: 'pending' | 'approved' | 'authorized' | 'in_process' | 'in_mediation' | 'rejected' | 'cancelled' | 'refunded' | 'charged_back'
  status_detail?: string
  transaction_amount: number
  currency_id: string
  payment_method_id?: string
  date_approved?: string | null
  external_reference?: string | null
  metadata?: Record<string, unknown>
}

export const getPayment = (id: string) => mp<MpPayment>(`/v1/payments/${encodeURIComponent(id)}`)

export interface AuthorizedPayment {
  id: number | string
  preapproval_id: string
  status: string
  transaction_amount: number
  currency_id: string
  date_created?: string
  payment?: { id: number | string; status: string; status_detail?: string }
}

export const getAuthorizedPayment = (id: string) => mp<AuthorizedPayment>(`/authorized_payments/${encodeURIComponent(id)}`)
