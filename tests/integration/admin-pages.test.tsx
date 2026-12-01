import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ profile: { id: 'admin1', fullName: 'Admin', role: 'admin', onboardingCompleted: true, subscriptionStatus: null } }) }))

const svc = vi.hoisted(() => ({
  searchUsers: vi.fn(),
  setUserAccess: vi.fn(async () => {}),
  listAllPlans: vi.fn(async () => []),
  savePlan: vi.fn(async () => {}),
  listCoupons: vi.fn(async () => []),
  saveCoupon: vi.fn(async () => {}),
  listSubscriptions: vi.fn(async () => []),
  getAdminMetrics: vi.fn(),
  inviteCourtesyUser: vi.fn(async () => ({ user_id: 'u9', existing: false, invite_sent: true })),
  revokeCourtesy: vi.fn(async () => {}),
}))
vi.mock('@/services/admin', () => svc)

const { ToastProvider } = await import('@/contexts/ToastContext')
const { default: AdminUsersPage } = await import('@/pages/admin/AdminUsersPage')
const { default: AdminSubscriptionsPage } = await import('@/pages/admin/AdminSubscriptionsPage')
const { default: AdminDashboardPage } = await import('@/pages/admin/AdminDashboardPage')
const renderPage = (el: React.ReactNode) => render(<ToastProvider><MemoryRouter>{el}</MemoryRouter></ToastProvider>)

beforeEach(() => vi.clearAllMocks())

describe('painel administrativo', () => {
  it('usuários: busca e bloqueio com confirmação; o próprio admin não tem ações', async () => {
    svc.searchUsers.mockResolvedValue([
      { id: 'u1', full_name: 'Ana Lima', email: 'ana@x.com', role: 'member', status: 'active', onboarding_completed: true, created_at: '2026-11-01', subscription_status: 'active', plan_name: 'Mensal', ai_cost_30d_usd: 0.5, total: 2 },
      { id: 'admin1', full_name: 'Admin', email: 'admin@x.com', role: 'admin', status: 'active', onboarding_completed: true, created_at: '2026-10-01', subscription_status: null, plan_name: null, ai_cost_30d_usd: 0, total: 2 },
    ])
    renderPage(<AdminUsersPage />)
    expect(await screen.findByText('Ana Lima')).toBeInTheDocument()
    expect(screen.getByText('Você')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Bloquear' }))
    expect(svc.setUserAccess).not.toHaveBeenCalled()
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar' }))
    await waitFor(() => expect(svc.setUserAccess).toHaveBeenCalledWith('u1', 'member', 'blocked'))
    await userEvent.type(screen.getByLabelText('Buscar usuários'), 'ana')
    await waitFor(() => expect(svc.searchUsers).toHaveBeenLastCalledWith('ana', 25, 0))
  })

  it('usuários: convida com acesso cortesia (sem cobrança) e revoga', async () => {
    svc.searchUsers.mockResolvedValue([
      { id: 'u1', full_name: 'Ana Lima', email: 'ana@x.com', role: 'member', status: 'active', onboarding_completed: true, created_at: '2026-11-01', subscription_status: 'active', plan_name: 'Mensal', ai_cost_30d_usd: 0, total: 1, courtesy_active: true, courtesy_until: null },
    ])
    svc.listAllPlans.mockResolvedValue([{ id: 'p1', name: 'Mensal', is_active: true }, { id: 'p2', name: 'Anual', is_active: false }] as never)
    renderPage(<AdminUsersPage />)
    expect(await screen.findByText('Cortesia sem prazo')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Convidar usuário' }))
    let dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Liberar e enviar convite' }))
    expect(await within(dialog).findByText('Informe um e-mail válido')).toBeInTheDocument()
    expect(within(dialog).getAllByText('Escolha o plano')).toHaveLength(2) // opção vazia + erro
    expect(svc.inviteCourtesyUser).not.toHaveBeenCalled()

    await userEvent.type(within(dialog).getByLabelText('Nome'), 'Bruno')
    await userEvent.type(within(dialog).getByLabelText('E-mail *'), ' Bruno@X.com ')
    await within(dialog).findByRole('option', { name: 'Anual (inativo)' })
    await userEvent.selectOptions(within(dialog).getByLabelText('Plano liberado *'), 'p1')
    await userEvent.selectOptions(within(dialog).getByLabelText('Duração *'), '0')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Liberar e enviar convite' }))
    await waitFor(() => expect(svc.inviteCourtesyUser).toHaveBeenCalledWith({ email: 'bruno@x.com', fullName: 'Bruno', planId: 'p1', months: null }))
    expect(await screen.findByText('Acesso cortesia liberado')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Revogar cortesia' }))
    dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revogar' }))
    await waitFor(() => expect(svc.revokeCourtesy).toHaveBeenCalledWith('u1'))
  })

  it('planos: cria plano com preço em centavos e limites de IA', async () => {
    renderPage(<AdminSubscriptionsPage />)
    await userEvent.click(screen.getByRole('tab', { name: 'Planos' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Novo plano' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Nome *'), 'Mensal')
    await userEvent.type(within(dialog).getByLabelText(/Identificador/), 'mensal')
    await userEvent.type(within(dialog).getByLabelText('Preço (R$) *'), '49,90')
    await userEvent.clear(within(dialog).getByLabelText(/mensagens ao assistente/))
    await userEvent.type(within(dialog).getByLabelText(/mensagens ao assistente/), '50')
    await userEvent.click(within(dialog).getByLabelText(/Plano ativo/))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(svc.savePlan).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mensal', slug: 'mensal', price_cents: 4990, interval: 'monthly', is_active: true, ai_limits: { assistant_messages_per_day: 50, food_photos_per_month: 30, plan_generations_per_month: 8 } })),
    )
  })

  it('visão geral mostra MRR, assinantes e alerta de webhooks com falha', async () => {
    svc.getAdminMetrics.mockResolvedValue({
      users_total: 120, users_new_30d: 30, users_blocked: 1, subscribers_active: 40, subscribers_trialing: 5, subscribers_grace: 2, mrr_cents: 199600, cancellations_30d: 3, revenue_30d_cents: 210000,
      payments_failed_30d: 0, webhooks_failed: 2, ai_calls_30d: 900, ai_cost_30d_usd: 12.5, ai_cost_today_usd: 0.4, ai_errors_30d: 4, signups_by_day: [], revenue_by_day: [], ai_by_feature: [{ feature: 'assistant', calls: 800, cost_usd: 10, errors: 2 }],
    })
    renderPage(<AdminDashboardPage />)
    expect(await screen.findByText(/R\$\s?1\.996,00/)).toBeInTheDocument()
    expect(screen.getByText('2 webhook(s) com falha')).toBeInTheDocument()
    expect(screen.getByText('Assistente')).toBeInTheDocument()
  })
})
