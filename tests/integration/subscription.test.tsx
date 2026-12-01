import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { PlanRow, SubscriptionRow } from '@/types/domain'

const refreshProfile = vi.fn(async () => {})
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ profile: { id: 'u1', fullName: 'Ana', role: 'member', onboardingCompleted: true, subscriptionStatus: null }, refreshProfile, session: {} }) }))

const plan = (o: Partial<PlanRow>): PlanRow => ({ id: 'p1', slug: 'mensal', name: 'Mensal', description: null, interval: 'monthly', price_cents: 4990, currency: 'BRL', benefits: ['Cardápio com IA'], ai_limits: {}, features: {}, trial_days: 0, promo_price_cents: null, promo_ends_at: null, grace_days: 5, is_active: true, sort_order: 0, ...o })
const plans = [plan({}), plan({ id: 'p2', slug: 'anual', name: 'Anual', interval: 'yearly', price_cents: 47880, trial_days: 7 })]
const activeSub: SubscriptionRow = { id: 's1', user_id: 'u1', plan_id: 'p1', coupon_id: null, status: 'active', provider_subscription_id: 'pre1', price_cents: 4990, current_period_start: null, current_period_end: new Date(Date.now() + 10 * 86_400_000).toISOString(), grace_until: null, cancel_at_period_end: false, canceled_at: null, created_at: '', subscription_plans: plans[0] }

const svc = vi.hoisted(() => ({
  listActivePlans: vi.fn(),
  getMySubscriptions: vi.fn(),
  listMyPayments: vi.fn(),
  quotePlan: vi.fn(),
  startCheckout: vi.fn(),
  syncSubscription: vi.fn(),
  cancelSubscription: vi.fn(),
  reactivateSubscription: vi.fn(),
}))
vi.mock('@/services/billing', async (orig) => ({ ...(await orig<typeof import('@/services/billing')>()), ...svc }))

const { ToastProvider } = await import('@/contexts/ToastContext')
const { default: SubscriptionPage } = await import('@/pages/subscription/SubscriptionPage')
const { isCheckoutUrl, isMercadoPagoUrl } = await import('@/services/billing')
const renderAt = (path = '/subscription') => render(<ToastProvider><MemoryRouter initialEntries={[path]}><SubscriptionPage /></MemoryRouter></ToastProvider>)

beforeEach(() => {
  vi.clearAllMocks()
  svc.listActivePlans.mockResolvedValue(plans)
  svc.getMySubscriptions.mockResolvedValue([])
  svc.listMyPayments.mockResolvedValue([])
})

describe('assinatura', () => {
  it('sem assinatura: escolhe plano, aplica cupom validado no servidor e vai ao checkout do Mercado Pago', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    svc.quotePlan.mockResolvedValue({ price: { listCents: 47880, baseCents: 47880, discountCents: 4788, finalCents: 43092, promoApplied: false }, trial_days: 7 })
    svc.startCheckout.mockResolvedValue({ init_point: 'https://www.mercadopago.com.br/subscriptions/checkout?preapproval_id=x', subscription_id: 's' })
    renderAt('/subscription?plan=p2')
    expect(await screen.findByText('7 dias grátis')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Cupom de desconto'), 'bemvindo')
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar' }))
    expect(await screen.findByText(/Com cupom: R\$\s?430,92/)).toBeInTheDocument()
    expect(svc.quotePlan).toHaveBeenCalledWith('p2', 'BEMVINDO')
    await userEvent.click(screen.getByRole('button', { name: /Continuar para o pagamento/ }))
    await waitFor(() => expect(svc.startCheckout).toHaveBeenCalledWith('p2', 'BEMVINDO'))
    expect(assign).toHaveBeenCalledWith('https://www.mercadopago.com.br/subscriptions/checkout?preapproval_id=x')
    vi.unstubAllGlobals()
  })

  it('cortesia: mostra acesso sem cobrança e não oferece cancelar', async () => {
    svc.getMySubscriptions.mockResolvedValue([{ ...activeSub, provider: 'courtesy', price_cents: 0, provider_subscription_id: null, current_period_end: null }])
    renderAt()
    expect(await screen.findByText('Acesso cortesia · sem cobrança')).toBeInTheDocument()
    expect(screen.getByText(/sem data de término\. Nenhum valor será cobrado/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancelar assinatura' })).not.toBeInTheDocument()
  })

  it('não redireciona para domínio que não seja do Mercado Pago', () => {
    expect(isMercadoPagoUrl('https://www.mercadopago.com.br/x')).toBe(true)
    expect(isMercadoPagoUrl('https://mercadopago.com/x')).toBe(true)
    expect(isMercadoPagoUrl('https://evil.com/?mercadopago.com')).toBe(false)
    expect(isMercadoPagoUrl('http://www.mercadopago.com.br')).toBe(false)
    expect(isMercadoPagoUrl('https://mercadopago.com.br.evil.com')).toBe(false)
  })

  it('assinante ativo cancela com confirmação e mantém acesso até o fim do período', async () => {
    svc.getMySubscriptions.mockResolvedValue([activeSub])
    svc.cancelSubscription.mockResolvedValue({ access_until: activeSub.current_period_end })
    renderAt()
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar assinatura' }))
    expect(svc.cancelSubscription).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar cancelamento' }))
    await waitFor(() => expect(svc.cancelSubscription).toHaveBeenCalled())
    expect(await screen.findByText('Cancelamento agendado')).toBeInTheDocument()
  })

  it('retorno do checkout confirma o status no servidor (não confia no navegador)', async () => {
    svc.syncSubscription.mockResolvedValue({ status: 'pending', provider_status: 'pending' })
    renderAt('/subscription?checkout=return&status=approved')
    await waitFor(() => expect(svc.syncSubscription).toHaveBeenCalledTimes(1))
    expect(await screen.findByText('Pagamento em processamento')).toBeInTheDocument()
    expect(refreshProfile).toHaveBeenCalled()
  })

  it('plano da Kiwify: sem campo de cupom, vai ao checkout da Kiwify', async () => {
    svc.listActivePlans.mockResolvedValue([plan({ kiwify_checkout_url: 'https://pay.kiwify.com.br/AbC123' })])
    svc.startCheckout.mockResolvedValue({ init_point: 'https://pay.kiwify.com.br/AbC123?sck=s', subscription_id: 's' })
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    renderAt('/subscription?plan=p1')
    expect(await screen.findByText(/aplique direto no checkout da Kiwify/i)).toBeInTheDocument()
    expect(screen.queryByLabelText(/cupom de desconto/i)).not.toBeInTheDocument()
    expect(screen.getByText(/direcionado à Kiwify/i)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /continuar para o pagamento/i }))
    await waitFor(() => expect(svc.startCheckout).toHaveBeenCalledWith('p1', undefined))
    expect(assign).toHaveBeenCalledWith('https://pay.kiwify.com.br/AbC123?sck=s')
    vi.unstubAllGlobals()
  })

  it('assinatura da Kiwify: cancelamento é orientado para a Kiwify (sem botão que não cancela)', async () => {
    svc.getMySubscriptions.mockResolvedValue([{ ...activeSub, provider: 'kiwify' }])
    renderAt()
    expect(await screen.findByText(/Gerenciar assinatura/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /cancelar assinatura/i })).not.toBeInTheDocument()
  })

  it('aceita checkout só do Mercado Pago ou da Kiwify', () => {
    expect(isCheckoutUrl('https://pay.kiwify.com.br/AbC123?sck=1')).toBe(true)
    expect(isCheckoutUrl('https://www.mercadopago.com.br/x')).toBe(true)
    expect(isCheckoutUrl('https://pay.kiwify.com.br.evil.com/x')).toBe(false)
    expect(isCheckoutUrl('http://pay.kiwify.com.br/x')).toBe(false)
  })
})

