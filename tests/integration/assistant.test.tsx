import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { AiMessageRow } from '@/types/domain'

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ profile: { id: 'u1', fullName: 'Ana', role: 'member', onboardingCompleted: true, subscriptionStatus: 'active' } }) }))

const reply: AiMessageRow = {
  id: 'a1', conversation_id: 'c1', role: 'assistant', content: 'Sugiro trocar o almoço por uma opção rápida.', created_at: '',
  proposed_action: { type: 'swap_meal', summary: 'Trocar o almoço de hoje', payload: { meal_id: 'm1' } }, action_status: 'pending',
}
const svc = {
  MAX_MESSAGE_LENGTH: 2000,
  listConversations: vi.fn(async () => []),
  listMessages: vi.fn(async () => []),
  deleteConversation: vi.fn(async () => {}),
  sendMessage: vi.fn(async () => ({ conversation_id: 'c1', message: reply })),
  applyProposedAction: vi.fn(async () => ({ applied: 'swap_meal' })),
  dismissProposedAction: vi.fn(async () => ({ dismissed: true })),
  analyzeMealPhoto: vi.fn(),
  analyzeProgress: vi.fn(),
}
vi.mock('@/services/assistant', () => svc)

const { ToastProvider } = await import('@/contexts/ToastContext')
const { default: AssistantPage } = await import('@/pages/assistant/AssistantPage')
const { PhotoEstimate } = await import('@/components/nutrition/PhotoEstimate')

beforeEach(() => vi.clearAllMocks())

describe('assistente', () => {
  it('envia mensagem, mostra a proposta e só aplica após confirmação', async () => {
    render(<ToastProvider><MemoryRouter><AssistantPage /></MemoryRouter></ToastProvider>)
    await userEvent.type(await screen.findByLabelText('Mensagem'), 'Troque meu almoço')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(await screen.findByText('Trocar o almoço de hoje')).toBeInTheDocument()
    expect(svc.sendMessage).toHaveBeenCalledWith('Troque meu almoço', undefined)
    expect(svc.applyProposedAction).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }))
    await waitFor(() => expect(svc.applyProposedAction).toHaveBeenCalledWith('a1'))
    expect(await screen.findByText('Aplicada')).toBeInTheDocument()
  })

  it('limita o tamanho da mensagem', async () => {
    render(<ToastProvider><MemoryRouter><AssistantPage /></MemoryRouter></ToastProvider>)
    expect(await screen.findByLabelText('Mensagem')).toHaveAttribute('maxLength', '2000')
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })
})

describe('foto da refeição', () => {
  it('exige revisão: usuário ajusta porção e confirma; itens com restrição vêm desmarcados', async () => {
    svc.analyzeMealPhoto.mockResolvedValueOnce({
      notes: '',
      disclaimer: 'Estimativa por imagem',
      items: [
        { name: 'Arroz', estimated_grams: 150, confidence: 'media', selected_food_id: 'f1', restriction_warning: null, candidates: [{ id: 'f1', name: 'Arroz, tipo 1, cozido', kcal: 128, protein_g: 2.5, carbs_g: 28.1, fat_g: 0.2, grams_per_unit: null, household_measure: null }] },
        { name: 'Queijo', estimated_grams: 30, confidence: 'baixa', selected_food_id: 'f2', restriction_warning: 'Pode conter restrição', candidates: [{ id: 'f2', name: 'Queijo minas', kcal: 264, protein_g: 17, carbs_g: 3, fat_g: 20, grams_per_unit: null, household_measure: null }] },
      ],
    })
    const onConfirm = vi.fn(async () => {})
    render(<ToastProvider><PhotoEstimate userId="u1" onConfirm={onConfirm} /></ToastProvider>)
    const file = new File(['x'], 'prato.jpg', { type: 'image/jpeg' })
    await userEvent.upload(screen.getByLabelText('Foto da refeição'), file)
    expect(await screen.findByText('Pode conter restrição')).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText('Gramas de Arroz'))
    await userEvent.type(screen.getByLabelText('Gramas de Arroz'), '200')
    await userEvent.click(screen.getByRole('button', { name: /Confirmar \(256 kcal\)/ }))
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith([expect.objectContaining({ grams: 200, food: expect.objectContaining({ id: 'f1' }) })]))
  })
})
