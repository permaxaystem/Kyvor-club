import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import type { SessionProfile } from '@/types'

// Backend "configurado" com sessão simulada: testa os guards com o roteador real.
const state: { session: unknown; profile: SessionProfile | null } = { session: null, profile: null }

vi.mock('@/lib/env', () => ({ env: {}, isSupabaseConfigured: true, parseEnv: () => ({}) }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: state.session } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: async () => ({ error: null }),
    },
  },
  requireSupabase: () => {
    throw new Error('não usado')
  },
}))
vi.mock('@/services/profile', () => ({ fetchSessionProfile: async () => state.profile }))
// Os guards são o alvo deste teste; as páginas com dados têm testes próprios.
vi.mock('@/pages/dashboard/DashboardPage', () => ({ default: () => <h1>Início</h1> }))

const { routes } = await import('@/routes/router')
const { AuthProvider } = await import('@/contexts/AuthContext')
const { ToastProvider } = await import('@/contexts/ToastContext')

const session = { user: { id: 'u1' }, access_token: 't' }
const profile = (over: Partial<SessionProfile> = {}): SessionProfile => ({
  id: 'u1',
  fullName: 'Ana',
  role: 'member',
  onboardingCompleted: true,
  subscriptionStatus: 'active',
  ...over,
})

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <ToastProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ToastProvider>,
  )
  return router
}

beforeEach(() => {
  state.session = null
  state.profile = null
})

describe('guards com backend configurado', () => {
  it('visitante em /dashboard vai para /login com redirect', async () => {
    const router = renderAt('/dashboard')
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toBe('?redirect=%2Fdashboard')
  })

  it('assinante ativo acessa o dashboard com navegação', async () => {
    state.session = session
    state.profile = profile()
    renderAt('/dashboard')
    expect(await screen.findByRole('heading', { level: 1, name: 'Início' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Navegação inferior' })).toBeInTheDocument()
    expect(screen.queryByText('Painel administrativo')).not.toBeInTheDocument()
  })

  it('usuário sem anamnese é levado ao onboarding', async () => {
    state.session = session
    state.profile = profile({ onboardingCompleted: false })
    const router = renderAt('/nutrition')
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/onboarding'))
  })

  it('assinatura cancelada é levada para /subscription', async () => {
    state.session = session
    state.profile = profile({ subscriptionStatus: 'canceled' })
    const router = renderAt('/workouts')
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/subscription'))
  })

  it('membro comum não acessa /admin alterando a URL', async () => {
    state.session = session
    state.profile = profile()
    const router = renderAt('/admin/users')
    expect(await screen.findByRole('heading', { level: 1, name: 'Início' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/dashboard')
  })

  it('administrador acessa o painel', async () => {
    state.session = session
    state.profile = profile({ role: 'admin', subscriptionStatus: null })
    renderAt('/admin/users')
    expect(await screen.findByRole('heading', { level: 1, name: 'Usuários' })).toBeInTheDocument()
  })

  it('usuário logado em /login vai para o dashboard', async () => {
    state.session = session
    state.profile = profile()
    const router = renderAt('/login')
    expect(await screen.findByRole('heading', { level: 1, name: 'Início' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/dashboard')
  })
})
