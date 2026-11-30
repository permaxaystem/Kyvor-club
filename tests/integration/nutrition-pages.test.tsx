import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { FoodLogRow, MealPlanRow, MealRow, NutritionTargetsRow } from '@/types/domain'
import { dayOfWeek, todayISO } from '@/utils/dates'

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ profile: { id: 'u1', fullName: 'Ana', role: 'member', onboardingCompleted: true, subscriptionStatus: 'active' } }) }))

const targets: NutritionTargetsRow = {
  id: 't', user_id: 'u1', bmr_kcal: 1500, tdee_kcal: 2200, target_kcal: 1800, protein_g: 140, carbs_g: 180, fat_g: 55, water_ml: 2500,
  meal_distribution: [], method: 'mifflin', warnings: [], created_at: '',
}
const today = todayISO()
const meal: MealRow = {
  id: 'm1', meal_plan_id: 'p1', user_id: 'u1', day_of_week: dayOfWeek(today), meal_type: 'lunch', name: 'Frango com arroz', time_hint: null, instructions: 'Grelhar o frango.',
  kcal: 600, protein_g: 45, carbs_g: 60, fat_g: 15, is_favorite: false, disliked: false,
  meal_items: [{ id: 'i1', meal_id: 'm1', user_id: 'u1', food_id: 'f1', name: 'Peito de frango grelhado', quantity_g: 150, quantity_units: null, unit_label: null, kcal: 240, protein_g: 45, carbs_g: 0, fat_g: 5, sort_order: 0 }],
}
const plan: MealPlanRow = { id: 'p1', user_id: 'u1', status: 'draft', week_start: today, targets: { kcal: 1800, protein_g: 140, carbs_g: 180, fat_g: 55 }, professional_reviewer: null, professional_reviewed_at: null, notes: null, created_at: '', meals: [meal] }
const log: FoodLogRow = { id: 'l1', user_id: 'u1', log_date: today, logged_at: '', meal_type: 'breakfast', food_id: null, meal_id: null, name: 'Pão francês', quantity_g: 50, kcal: 150, protein_g: 4, carbs_g: 29, fat_g: 1.5, source: 'manual' }

const svc = {
  getCurrentTargets: vi.fn(async () => targets),
  listFoodLogs: vi.fn(async () => [log]),
  getActivePlan: vi.fn(async () => ({ ...plan, status: 'active' as const })),
  getPlan: vi.fn(async () => plan),
  listPlans: vi.fn(async () => [plan]),
  logPlannedMeal: vi.fn(async () => {}),
  swapMeal: vi.fn(async () => ({ meal_id: 'm1' })),
  swapItem: vi.fn(async () => ({ grams: 120 })),
  toggleFavoriteMeal: vi.fn(async () => {}),
  activatePlan: vi.fn(async () => ({ plan_id: 'p1' })),
  generateWeek: vi.fn(async () => ({ plan_id: 'p1', skipped_meals: 0 })),
  markPlanReviewed: vi.fn(async () => {}),
  addFoodLogs: vi.fn(async () => {}),
  deleteFoodLog: vi.fn(async () => {}),
  addCustomFood: vi.fn(),
  searchFoods: vi.fn(async () => []),
  logFromFood: vi.fn(),
}
vi.mock('@/services/nutrition', () => svc)

const { ToastProvider } = await import('@/contexts/ToastContext')
const { default: NutritionPage } = await import('@/pages/nutrition/NutritionPage')
const { default: WeeklyMenuPage } = await import('@/pages/nutrition/WeeklyMenuPage')
const { default: FoodLogPage } = await import('@/pages/nutrition/FoodLogPage')

const renderPage = (el: React.ReactNode) => render(<ToastProvider><MemoryRouter>{el}</MemoryRouter></ToastProvider>)

beforeEach(() => vi.clearAllMocks())

describe('nutrição', () => {
  it('mostra metas, consumido e registra refeição do cardápio', async () => {
    renderPage(<NutritionPage />)
    expect(await screen.findByText('Frango com arroz')).toBeInTheDocument()
    expect(screen.getAllByText(/1\.800/).length).toBeGreaterThan(0)
    await userEvent.click(screen.getByText('Frango com arroz'))
    await userEvent.click(screen.getByRole('button', { name: 'Comi esta refeição' }))
    await waitFor(() => expect(svc.logPlannedMeal).toHaveBeenCalledWith('u1', expect.objectContaining({ id: 'm1' }), today))
  })

  it('sem metas, orienta a completar a anamnese', async () => {
    svc.getCurrentTargets.mockResolvedValueOnce(null as never)
    svc.getActivePlan.mockResolvedValueOnce(null as never)
    renderPage(<NutritionPage />)
    expect(await screen.findByText('Metas ainda não calculadas')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Gerar cardápio' })).toHaveAttribute('href', '/nutrition/weekly')
  })

  it('cardápio semanal: ativa rascunho e abre a lista de compras', async () => {
    renderPage(<WeeklyMenuPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Ativar cardápio' }))
    await waitFor(() => expect(svc.activatePlan).toHaveBeenCalledWith('p1'))
    await userEvent.click(screen.getByRole('button', { name: 'Lista de compras' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Peito de frango grelhado')).toBeInTheDocument()
    expect(within(dialog).getByText('150 g')).toBeInTheDocument()
  })

  it('cardápio semanal mostra o erro real do servidor ao gerar', async () => {
    svc.generateWeek.mockRejectedValueOnce(new Error('A biblioteca de alimentos ainda não foi importada.'))
    renderPage(<WeeklyMenuPage />)
    await userEvent.click(await screen.findByRole('button', { name: /gerar nova semana/i }))
    expect(await screen.findByText('A biblioteca de alimentos ainda não foi importada.')).toBeInTheDocument()
  })

  it('registro alimentar: lista, remove e adiciona refeição fora do plano', async () => {
    renderPage(<FoodLogPage />)
    expect(await screen.findByText('Pão francês')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remover Pão francês' }))
    await waitFor(() => expect(svc.deleteFoodLog).toHaveBeenCalledWith('l1'))

    await userEvent.click(screen.getByRole('button', { name: 'Adicionar em Jantar' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('tab', { name: 'Fora do plano' }))
    const submit = within(dialog).getByRole('button', { name: 'Registrar refeição' })
    expect(submit).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText('Nome'), 'Pizza')
    await userEvent.clear(within(dialog).getByLabelText('Quantidade consumida (g)'))
    await userEvent.type(within(dialog).getByLabelText('Quantidade consumida (g)'), '200')
    await userEvent.type(within(dialog).getByLabelText('kcal'), '540')
    await userEvent.type(within(dialog).getByLabelText('Proteína (g)'), '22')
    await userEvent.type(within(dialog).getByLabelText('Carboidratos (g)'), '60')
    await userEvent.type(within(dialog).getByLabelText('Gorduras (g)'), '20,5')
    await userEvent.click(submit)
    await waitFor(() =>
      expect(svc.addFoodLogs).toHaveBeenCalledWith('u1', [expect.objectContaining({ name: 'Pizza', meal_type: 'dinner', quantity_g: 200, kcal: 540, fat_g: 20.5, source: 'manual' })]),
    )
  })
})
