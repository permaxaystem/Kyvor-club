import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { dayOfWeek, todayISO } from '@/utils/dates'

const today = todayISO()
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ profile: { id: 'u1', fullName: 'Ana Souza', role: 'member', onboardingCompleted: true, subscriptionStatus: 'active' } }) }))
vi.mock('@/services/dashboard', () => ({
  getDashboardHealth: async () => ({ current_weight_kg: 82, target_weight_kg: 75, primary_goal: 'fat_loss', requires_professional_review: true, review_reasons: ['Hipertensão informada.'] }),
  getMealTimes: async () => ({ dinner: '23:59' }),
}))
vi.mock('@/services/nutrition', () => ({
  getCurrentTargets: async () => ({ target_kcal: 1900, protein_g: 150, carbs_g: 190, fat_g: 57, warnings: [] }),
  listFoodLogs: async () => [],
  getActivePlan: async () => ({ id: 'p', meals: [{ id: 'm', day_of_week: dayOfWeek(today), meal_type: 'dinner', name: 'Peixe com legumes', kcal: 520, protein_g: 40, carbs_g: 30, fat_g: 18, meal_items: [] }] }),
}))
vi.mock('@/services/workouts', () => ({ getActiveWorkoutPlan: async () => ({ workout_sessions: [{ id: 's', day_of_week: dayOfWeek(today), name: 'Treino A', focus: 'Pernas' }] }) }))
vi.mock('@/services/hydration', () => ({ getHydrationSettings: async () => ({ daily_goal_ml: 2500 }), listHydrationLogs: async () => [{ amount_ml: 500 }], addWater: vi.fn() }))
vi.mock('@/services/routine', () => ({ listTasks: async () => [{ id: 't', title: 'Treinar' }], listTaskLogs: async () => [], setTaskDone: vi.fn(), autoCompleteSystemTask: vi.fn() }))
vi.mock('@/services/evolution', () => ({ listBodyMetrics: async () => [] }))
vi.mock('@/components/dashboard/MaterialsCard', () => ({ MaterialsCard: () => null }))
vi.mock('@/services/notifications', () => ({ listNotifications: async () => [{ id: 'n', title: 'Hora de beber água', body: 'Registre um copo', url: '/hydration', read_at: null }], markNotificationRead: vi.fn() }))

const { ToastProvider } = await import('@/contexts/ToastContext')
const { default: DashboardPage } = await import('@/pages/dashboard/DashboardPage')

describe('dashboard', () => {
  it('reúne objetivo, peso, metas, próxima refeição, treino, água, checklist e lembretes', async () => {
    render(<ToastProvider><MemoryRouter><DashboardPage /></MemoryRouter></ToastProvider>)
    expect(await screen.findByRole('heading', { level: 1, name: 'Início' })).toBeInTheDocument()
    expect(screen.getByText(/, Ana$/)).toBeInTheDocument()
    expect(screen.getByText('Perda de gordura corporal')).toBeInTheDocument()
    expect(screen.getByText('82 kg')).toBeInTheDocument()
    expect(screen.getByText('faltam 7 kg')).toBeInTheDocument()
    expect(screen.getByText(/Jantar: Peixe com legumes/)).toBeInTheDocument()
    expect(screen.getByText('Treino A')).toBeInTheDocument()
    expect(screen.getByText('Hora de beber água')).toBeInTheDocument()
    expect(screen.getByText('Recomendamos acompanhamento profissional')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Treinar' })).toBeInTheDocument()
  })
})
