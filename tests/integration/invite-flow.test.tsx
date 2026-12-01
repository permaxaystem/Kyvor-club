import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const verifyOtp = vi.fn(async () => ({ error: null as Error | null }))
const updateUser = vi.fn(async () => ({ error: null }))
const signOut = vi.fn(async () => ({ error: null }))
const eq = vi.fn(async () => ({ error: null }))
const update = vi.fn(() => ({ eq }))

vi.mock('@/lib/env', () => ({ env: {}, isSupabaseConfigured: true, parseEnv: () => ({}) }))
vi.mock('@/lib/supabase', () => {
  const client = { auth: { verifyOtp, updateUser, signOut }, from: () => ({ update }) }
  return { supabase: client, requireSupabase: () => client }
})
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ loading: false, session: { user: { id: 'u1' } } }) }))

const { ToastProvider } = await import('@/contexts/ToastContext')
const { default: ConfirmEmailLinkPage } = await import('@/pages/auth/ConfirmEmailLinkPage')
const { default: ResetPasswordPage } = await import('@/pages/auth/ResetPasswordPage')

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}
const renderAt = (path: string) =>
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/auth/confirm" element={<ConfirmEmailLinkPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  )

beforeEach(() => vi.clearAllMocks())

describe('convite por e-mail', () => {
  it('link de convite valida o token_hash e leva a criar a senha', async () => {
    renderAt('/auth/confirm?token_hash=abc123&type=invite')
    expect(await screen.findByRole('heading', { name: 'Crie sua senha' })).toBeInTheDocument()
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: 'abc123', type: 'invite' })
  })

  it('link inválido não chama o backend; token recusado mostra erro', async () => {
    renderAt('/auth/confirm?token_hash=abc&type=signup')
    expect(await screen.findByText('Link inválido ou expirado')).toBeInTheDocument()
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('token expirado mostra erro', async () => {
    verifyOtp.mockResolvedValueOnce({ error: new Error('Token has expired') })
    renderAt('/auth/confirm?token_hash=old&type=invite')
    expect(await screen.findByText('Link inválido ou expirado')).toBeInTheDocument()
  })

  it('convidado cria a senha e aceita os termos', async () => {
    renderAt('/reset-password?welcome=1')
    await userEvent.type(screen.getByLabelText('Nova senha'), 'senha1234')
    await userEvent.type(screen.getByLabelText('Confirmar nova senha'), 'senha1234')
    await userEvent.click(screen.getByRole('button', { name: 'Criar senha e entrar' }))
    expect(await screen.findByText('Você precisa aceitar os termos e a política de privacidade')).toBeInTheDocument()
    expect(updateUser).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'Criar senha e entrar' }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/dashboard'))
    expect(updateUser).toHaveBeenCalledWith({ password: 'senha1234' })
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ terms_version: expect.any(String) }))
    expect(eq).toHaveBeenCalledWith('id', 'u1')
  })

  it('recuperação comum não pede aceite de termos', async () => {
    renderAt('/reset-password')
    expect(screen.getByRole('heading', { name: 'Nova senha' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})
