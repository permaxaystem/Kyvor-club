import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'

// Supabase NÃO configurado nesta suíte: valida o comportamento seguro padrão.
vi.mock('@/lib/env', () => ({ env: {}, isSupabaseConfigured: false, parseEnv: () => ({}) }))

const { routes } = await import('@/routes/router')
const { AuthProvider } = await import('@/contexts/AuthContext')
const { ToastProvider } = await import('@/contexts/ToastContext')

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

describe('roteamento e proteção de rotas', () => {
  it('renderiza a landing page pública', async () => {
    renderAt('/')
    expect(await screen.findByRole('heading', { level: 1, name: /assistente pessoal/i })).toBeInTheDocument()
  })

  it.each(['/dashboard', '/nutrition', '/admin', '/admin/users', '/onboarding'])(
    'bloqueia %s quando o backend não está configurado',
    async (path) => {
      renderAt(path)
      expect(await screen.findByText('Configuração pendente')).toBeInTheDocument()
    },
  )

  it('mostra 404 para rota inexistente', async () => {
    renderAt('/rota-que-nao-existe')
    expect(await screen.findByText('Página não encontrada')).toBeInTheDocument()
  })
})
