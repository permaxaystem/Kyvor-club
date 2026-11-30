import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'

const signInWithPassword = vi.fn(async () => ({ error: new Error('Invalid login credentials') }))
const signUp = vi.fn(async () => ({ data: { session: null, user: { id: 'u' } }, error: null }))
const resetPasswordForEmail = vi.fn(async () => ({ error: null }))

vi.mock('@/lib/env', () => ({ env: {}, isSupabaseConfigured: true, parseEnv: () => ({}) }))
vi.mock('@/lib/supabase', () => {
  const client = {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signInWithPassword,
      signUp,
      resetPasswordForEmail,
    },
  }
  return { supabase: client, requireSupabase: () => client }
})

const { routes } = await import('@/routes/router')
const { AuthProvider } = await import('@/contexts/AuthContext')
const { ToastProvider } = await import('@/contexts/ToastContext')

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<ToastProvider><AuthProvider><RouterProvider router={router} /></AuthProvider></ToastProvider>)
  return router
}

describe('telas de autenticação', () => {
  it('login mostra erros de validação sem chamar o backend', async () => {
    renderAt('/login')
    await userEvent.click(await screen.findByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('Informe um e-mail válido')).toBeInTheDocument()
    expect(signInWithPassword).not.toHaveBeenCalled()
  })

  it('login com credenciais erradas mostra mensagem neutra', async () => {
    renderAt('/login')
    await userEvent.type(await screen.findByLabelText('E-mail'), 'ana@teste.com')
    await userEvent.type(screen.getByLabelText('Senha'), 'qualquer1')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('E-mail ou senha incorretos.')).toBeInTheDocument()
  })

  it('cadastro exige aceite dos termos e pede confirmação de e-mail', async () => {
    renderAt('/register')
    await userEvent.type(await screen.findByLabelText('Nome'), 'Ana Souza')
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@teste.com')
    await userEvent.type(screen.getByLabelText('Senha'), 'senhaForte1')
    await userEvent.type(screen.getByLabelText('Confirmar senha'), 'senhaForte1')
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(await screen.findByText(/aceitar os termos/)).toBeInTheDocument()
    expect(signUp).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(await screen.findByText('Confirme seu e-mail')).toBeInTheDocument()
    expect(signUp).toHaveBeenCalledOnce()
  })

  it('recuperação de senha não revela se o e-mail existe', async () => {
    renderAt('/forgot-password')
    await userEvent.type(await screen.findByLabelText('E-mail'), 'x@teste.com')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar link' }))
    expect(await screen.findByText(/Se houver uma conta/)).toBeInTheDocument()
  })
})
