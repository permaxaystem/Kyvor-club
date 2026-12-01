import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { WorkoutLogRow, WorkoutPlanRow } from '@/types/domain'
import { addDays, dayOfWeek, todayISO } from '@/utils/dates'

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ profile: { id: 'u1', fullName: 'Ana', role: 'member', onboardingCompleted: true, subscriptionStatus: 'active' } }) }))

const today = todayISO()
const plan: WorkoutPlanRow = {
  id: 'w1', user_id: 'u1', status: 'active', name: 'ABC Hipertrofia', goal: 'hypertrophy', days_per_week: 1, created_at: '',
  cardio: { sessions_per_week: 2, minutes: 25, intensity: 'leve', modality: 'Caminhada', notes: '' }, progression_notes: 'Dupla progressão.',
  workout_sessions: [
    {
      id: 's1', plan_id: 'w1', day_of_week: dayOfWeek(today), name: 'Treino A', focus: 'Peito e tríceps', sort_order: 0,
      workout_exercises: [
        {
          id: 'we1', session_id: 's1', exercise_id: 'e1', sets: 2, reps: '8-12', rest_s: 90, notes: null, sort_order: 0,
          exercises: { id: 'e1', name: 'Supino reto', muscle_group: 'chest', secondary_muscles: [], equipment: [], locations: ['gym'], difficulty: 'beginner', description: null, instructions: 'Desça a barra até o peito.', video_id: 'v1', is_active: true,
            exercise_videos: { id: 'v1', title: 'Supino reto', storage_path: 'chest/supino.mp4', category: 'chest', equipment: [], description: null, instructions: null, difficulty: 'beginner', duration_s: 30, sort_order: 0, is_active: true } },
        },
      ],
    },
  ],
}
const prev: WorkoutLogRow[] = [1, 2].map((n) => ({ id: `l${n}`, user_id: 'u1', workout_exercise_id: 'we1', exercise_id: 'e1', performed_on: addDays(today, -3), set_number: n, reps: 12, load_kg: 40, rpe: 8, completed: true, notes: null, created_at: '' }))

const svc = {
  listWorkoutPlans: vi.fn(async () => [plan]),
  getWorkoutPlan: vi.fn(async () => plan),
  listWorkoutLogs: vi.fn(async () => prev),
  generateWorkoutPlan: vi.fn(async () => ({ plan_id: 'w1', sessions: 1 })),
  activateWorkoutPlan: vi.fn(async () => ({ plan_id: 'w1' })),
  logExerciseSets: vi.fn(async () => {}),
  substituteExercise: vi.fn(async () => ({ exercise_id: 'e2', name: 'Supino com halteres' })),
  listExercisesByIds: vi.fn(async () => [{ id: 'e1', name: 'Supino reto', muscle_group: 'chest' }]),
  getVideoUrl: vi.fn(async () => 'https://example.supabase.co/storage/v1/object/sign/x'),
}
vi.mock('@/services/workouts', () => svc)

const { ToastProvider } = await import('@/contexts/ToastContext')
const { default: WorkoutsPage } = await import('@/pages/workouts/WorkoutsPage')
const { default: WorkoutHistoryPage } = await import('@/pages/workouts/WorkoutHistoryPage')
const renderPage = (el: React.ReactNode) => render(<ToastProvider><MemoryRouter>{el}</MemoryRouter></ToastProvider>)

beforeEach(() => vi.clearAllMocks())

describe('treinos', () => {
  it('mostra o treino do dia com sugestão de progressão e registra séries', async () => {
    renderPage(<WorkoutsPage />)
    expect(await screen.findByText('Supino reto')).toBeInTheDocument()
    // Completou 12 reps (topo da faixa) com RPE 8 → sugerir aumento
    expect(screen.getByText(/Aumente 1 kg/)).toBeInTheDocument()
    expect(screen.getByLabelText('Carga série 1')).toHaveValue('41')
    await userEvent.type(screen.getByLabelText('Repetições série 1'), '10')
    await userEvent.click(screen.getByRole('button', { name: 'Marcar série 1 como feita' }))
    await userEvent.click(screen.getByRole('button', { name: 'Salvar séries' }))
    await waitFor(() =>
      expect(svc.logExerciseSets).toHaveBeenCalledWith('u1', { workoutExerciseId: 'we1', exerciseId: 'e1', date: today, sets: [{ set_number: 1, reps: 10, load_kg: 41, rpe: null, completed: true }] }),
    )
  })

  it('abre o vídeo com URL assinada e permite substituir', async () => {
    renderPage(<WorkoutsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Ver vídeo' }))
    await waitFor(() => expect(svc.getVideoUrl).toHaveBeenCalledWith('chest/supino.mp4'))
    await userEvent.click(screen.getByRole('button', { name: 'Substituir' }))
    await waitFor(() => expect(svc.substituteExercise).toHaveBeenCalledWith('we1'))
  })

  it('sem ficha, oferece gerar', async () => {
    svc.listWorkoutPlans.mockResolvedValueOnce([])
    renderPage(<WorkoutsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Gerar minha ficha' }))
    await waitFor(() => expect(svc.generateWorkoutPlan).toHaveBeenCalled())
  })

  it('histórico mostra estatísticas e sessões', async () => {
    renderPage(<WorkoutHistoryPage />)
    expect(await screen.findByText('Treinos registrados')).toBeInTheDocument()
    expect(screen.getByText(/12 × 40 kg \(RPE 8\)/)).toBeInTheDocument()
  })
})

describe('vídeo demonstrativo gerado por IA', () => {
  it('mostra o aviso "Gerado por IA" só quando o vídeo é de IA', async () => {
    const { VideoModal } = await import('@/components/workouts/VideoModal')
    const base = { id: 'v1', title: 'Agachamento', storage_path: 'ai/legs/x.mp4', category: 'legs' as const, equipment: [], description: null, instructions: null, difficulty: 'beginner' as const, duration_s: 8, sort_order: 0, is_active: true }
    const { rerender } = render(<VideoModal video={{ ...base, ai_generated: true, ai_model: 'google/veo-3.1-lite-generate-001' }} onClose={() => {}} />)
    expect(await screen.findByText('Gerado por IA')).toBeInTheDocument()
    rerender(<VideoModal video={{ ...base, id: 'v2', storage_path: 'legs/y.mp4', ai_generated: false }} onClose={() => {}} />)
    await waitFor(() => expect(screen.queryByText('Gerado por IA')).not.toBeInTheDocument())
  })
})
