import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { todayISO } from '@/utils/dates'

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ profile: { id: 'u1', fullName: 'Ana Souza', role: 'member', onboardingCompleted: true, subscriptionStatus: 'active' } }) }))
vi.mock('recharts', async (orig) => {
  const mod = await orig<typeof import('recharts')>()
  return { ...mod, ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div style={{ width: 400, height: 200 }}>{children}</div> }
})

const today = todayISO()
const hydrationSvc = {
  QUICK_AMOUNTS: [200, 300, 500, 750],
  getHydrationSettings: vi.fn(async () => ({ user_id: 'u1', daily_goal_ml: 2000, goal_source: 'calculated', reminders_enabled: false, reminder_interval_min: 90, reminder_start: '08:00:00', reminder_end: '21:00:00' })),
  listHydrationLogs: vi.fn(async () => [{ id: 'h1', user_id: 'u1', log_date: today, logged_at: new Date().toISOString(), amount_ml: 1800 }]),
  addWater: vi.fn(async () => {}),
  deleteHydrationLog: vi.fn(async () => {}),
  saveHydrationSettings: vi.fn(async () => {}),
  totalByDay: (logs: { log_date: string; amount_ml: number }[]) => {
    const m = new Map<string, number>()
    for (const l of logs) m.set(l.log_date, (m.get(l.log_date) ?? 0) + l.amount_ml)
    return m
  },
}
vi.mock('@/services/hydration', () => hydrationSvc)

const tasks = [
  { id: 't1', user_id: 'u1', title: 'Beber água', system_key: 'water', icon: null, is_active: true, sort_order: 1 },
  { id: 't2', user_id: 'u1', title: 'Alongar', system_key: null, icon: null, is_active: true, sort_order: 100 },
]
const routineSvc = {
  listTasks: vi.fn(async () => tasks),
  listTaskLogs: vi.fn(async () => [{ id: 'l1', user_id: 'u1', task_id: 't1', log_date: today, completed_at: '' }]),
  addTask: vi.fn(async () => {}),
  removeTask: vi.fn(async () => {}),
  setTaskActive: vi.fn(async () => {}),
  setTaskDone: vi.fn(async () => {}),
  autoCompleteSystemTask: vi.fn(async () => {}),
  dailyRatios: (logs: { log_date: string }[], n: number) => {
    const m = new Map<string, number>()
    for (const l of logs) m.set(l.log_date, (m.get(l.log_date) ?? 0) + 1)
    return [...m.entries()].map(([date, c]) => ({ date, ratio: c / n }))
  },
}
vi.mock('@/services/routine', () => routineSvc)
vi.mock('@/lib/supabase', () => {
  const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: { hydration_restriction: false }, error: null }) }
  return { supabase: null, requireSupabase: () => ({ from: () => chain }) }
})

const { ToastProvider } = await import('@/contexts/ToastContext')
const { default: HydrationPage } = await import('@/pages/hydration/HydrationPage')
const { default: RoutinePage } = await import('@/pages/routine/RoutinePage')
const renderPage = (el: React.ReactNode) => render(<ToastProvider><MemoryRouter>{el}</MemoryRouter></ToastProvider>)

beforeEach(() => vi.clearAllMocks())

describe('hidratação', () => {
  it('mostra o copo com o progresso e marca a tarefa ao atingir a meta', async () => {
    renderPage(<HydrationPage />)
    expect(await screen.findByRole('img', { name: /90% da meta/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /300 ml/ }))
    await waitFor(() => expect(hydrationSvc.addWater).toHaveBeenCalledWith('u1', 300, today))
    expect(routineSvc.autoCompleteSystemTask).toHaveBeenCalledWith('u1', 'water', today)
  })

  it('quantidade personalizada valida o intervalo', async () => {
    renderPage(<HydrationPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Outra quantidade' }))
    const input = screen.getByLabelText('Quantidade (ml)')
    await userEvent.type(input, '5000')
    expect(screen.getByRole('button', { name: 'Registrar' })).toBeDisabled()
    await userEvent.clear(input)
    await userEvent.type(input, '350')
    await userEvent.click(screen.getByRole('button', { name: 'Registrar' }))
    await waitFor(() => expect(hydrationSvc.addWater).toHaveBeenCalledWith('u1', 350, today))
  })
})

describe('rotina', () => {
  it('mostra progresso, alterna tarefa e cria tarefa personalizada', async () => {
    renderPage(<RoutinePage />)
    expect(await screen.findByText('1 de 2 concluídas')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Alongar' }))
    await waitFor(() => expect(routineSvc.setTaskDone).toHaveBeenCalledWith('u1', 't2', today, true))
    await userEvent.type(screen.getByLabelText('Nova tarefa'), 'Ler 10 páginas')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    await waitFor(() => expect(routineSvc.addTask).toHaveBeenCalledWith('u1', 'Ler 10 páginas'))
  })
  it('tarefas do sistema são ocultadas, não excluídas', async () => {
    renderPage(<RoutinePage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Ocultar Beber água' }))
    await waitFor(() => expect(routineSvc.removeTask).toHaveBeenCalledWith(tasks[0]))
  })
})
