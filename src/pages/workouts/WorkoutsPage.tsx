import { useMemo, useState } from 'react'
import { Activity, AlertTriangle, CheckCircle2, Dumbbell, History, Sparkles } from 'lucide-react'
import { Badge, Button, ButtonLink, Card, CardHeader, EmptyState, ErrorState, PageHeader, SectionSpinner } from '@/components/ui'
import { ExerciseLogger } from '@/components/workouts/ExerciseLogger'
import { VideoModal } from '@/components/workouts/VideoModal'
import { errorMessage } from '@/components/nutrition/totals'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { weekdayShort } from '@/lib/labels'
import { activateWorkoutPlan, generateWorkoutPlan, getWorkoutPlan, listWorkoutLogs, listWorkoutPlans, logExerciseSets, substituteExercise } from '@/services/workouts'
import type { ExerciseVideoRow, WorkoutLogRow } from '@/types/domain'
import { addDays, dayOfWeek, todayISO } from '@/utils/dates'
import { isLowerBody, overtrainingSignals, suggestProgression, type SetLog } from '@engine/training.ts'

const toSetLog = (l: WorkoutLogRow): SetLog & { exerciseId: string } => ({
  performedOn: l.performed_on,
  setNumber: l.set_number,
  reps: l.reps,
  loadKg: l.load_kg != null ? Number(l.load_kg) : null,
  rpe: l.rpe,
  completed: l.completed,
  exerciseId: l.exercise_id,
})

/** Última sessão (antes de hoje) registrada para o exercício. */
function lastSession(logs: WorkoutLogRow[], exerciseId: string, today: string): SetLog[] {
  const prev = logs.filter((l) => l.exercise_id === exerciseId && l.performed_on < today)
  const lastDate = prev.at(-1)?.performed_on
  return lastDate ? prev.filter((l) => l.performed_on === lastDate).map(toSetLog) : []
}

export default function WorkoutsPage() {
  const { profile } = useAuth()
  const toast = useToast()
  const userId = profile?.id ?? ''
  const today = todayISO()
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null)
  const [selectedSession, setSelectedSession] = useState<string | null>(null)
  const [video, setVideo] = useState<ExerciseVideoRow | null>(null)
  const [generating, setGenerating] = useState(false)
  const [activating, setActivating] = useState(false)

  const plans = useAsync(() => listWorkoutPlans(userId), [userId])
  const planId = selectedPlan ?? plans.data?.find((p) => p.status === 'active')?.id ?? plans.data?.[0]?.id ?? null
  const plan = useAsync(() => (planId ? getWorkoutPlan(planId) : Promise.resolve(null)), [planId])
  const logs = useAsync(() => listWorkoutLogs(userId, addDays(today, -60)), [userId, today])

  const sessions = useMemo(() => plan.data?.workout_sessions ?? [], [plan.data])
  const dow = dayOfWeek(today)
  const session = sessions.find((s) => s.id === selectedSession) ?? sessions.find((s) => s.day_of_week === dow) ?? sessions[0]
  const signals = useMemo(() => overtrainingSignals((logs.data ?? []).map(toSetLog), today), [logs.data, today])

  const refreshAll = async () => {
    await Promise.all([plans.reload(), plan.reload()])
  }

  const onGenerate = async () => {
    setGenerating(true)
    try {
      const res = await generateWorkoutPlan()
      toast.success('Ficha gerada', `${res.sessions} treinos na semana. Revise e ative.`)
      setSelectedPlan(res.plan_id)
      setSelectedSession(null)
      await refreshAll()
    } catch (err) {
      toast.error('Não foi possível gerar a ficha', errorMessage(err))
    } finally {
      setGenerating(false)
    }
  }

  if (plans.loading && !plans.data) return <SectionSpinner />
  if (plans.error) return <ErrorState onRetry={plans.reload} />

  const header = (
    <PageHeader
      title="Treinos"
      description="Ficha individualizada com exercícios da biblioteca KYVOR, de acordo com seu local, equipamentos e experiência."
      actions={
        <div className="flex gap-2">
          <ButtonLink to="/workouts/history" variant="outline" size="sm">
            <History size={16} /> Histórico
          </ButtonLink>
          <Button size="sm" onClick={onGenerate} loading={generating} leftIcon={<Sparkles size={16} />}>
            {generating ? 'Gerando…' : 'Nova ficha'}
          </Button>
        </div>
      }
    />
  )

  if (!plans.data?.length) {
    return (
      <div className="space-y-6">
        {header}
        <EmptyState icon={<Dumbbell />} title="Você ainda não tem uma ficha de treino" description="Geramos a divisão semanal, séries, repetições, descanso e cardio com base na sua anamnese." action={<Button onClick={onGenerate} loading={generating}>Gerar minha ficha</Button>} />
      </div>
    )
  }

  const p = plan.data
  const todaysLogs = (logs.data ?? []).filter((l) => l.performed_on === today)

  return (
    <div className="space-y-6">
      {header}

      {signals.length > 0 && (
        <Card className="border-warning/40 p-4">
          <p className="mb-1 flex items-center gap-2 text-sm font-semibold text-warning">
            <AlertTriangle size={16} /> Sinais de excesso de treinamento
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-ash">
            {signals.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </Card>
      )}

      {plans.data.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="wplan" className="text-sm text-ash">
            Ficha:
          </label>
          <select id="wplan" value={planId ?? ''} onChange={(e) => (setSelectedPlan(e.target.value), setSelectedSession(null))} className="h-10 rounded-xl border border-line bg-surface px-3 text-sm text-white">
            {plans.data.map((pl) => (
              <option key={pl.id} value={pl.id}>
                {pl.name} · {pl.status === 'active' ? 'Ativa' : pl.status === 'draft' ? 'Rascunho' : 'Arquivada'}
              </option>
            ))}
          </select>
        </div>
      )}

      {plan.loading && !p ? (
        <SectionSpinner />
      ) : plan.error || !p ? (
        <ErrorState onRetry={plan.reload} />
      ) : (
        <>
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">{p.name}</p>
              <p className="text-xs text-ash">{p.days_per_week} treinos por semana</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={p.status === 'active' ? 'lime' : p.status === 'draft' ? 'warning' : 'neutral'}>{p.status === 'active' ? 'Ativa' : p.status === 'draft' ? 'Rascunho' : 'Arquivada'}</Badge>
              {p.status !== 'active' && (
                <Button
                  size="sm"
                  loading={activating}
                  leftIcon={<CheckCircle2 size={16} />}
                  onClick={async () => {
                    setActivating(true)
                    try {
                      await activateWorkoutPlan(p.id)
                      toast.success('Ficha ativada')
                      await refreshAll()
                    } catch (err) {
                      toast.error('Não foi possível ativar', errorMessage(err))
                    } finally {
                      setActivating(false)
                    }
                  }}
                >
                  Ativar ficha
                </Button>
              )}
            </div>
          </Card>

          <div role="tablist" aria-label="Treinos da semana" className="flex gap-2 overflow-x-auto pb-1">
            {sessions.map((s) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={session?.id === s.id}
                onClick={() => setSelectedSession(s.id)}
                className={cn('shrink-0 rounded-xl px-3 py-2 text-left text-sm', session?.id === s.id ? 'bg-lime text-graphite' : 'bg-surface text-ash hover:text-white')}
              >
                <span className="block text-[11px] uppercase tracking-wider opacity-80">{s.day_of_week ? weekdayShort[s.day_of_week] : '—'}{s.day_of_week === dow ? ' · hoje' : ''}</span>
                <span className="font-medium">{s.name}</span>
              </button>
            ))}
          </div>

          {session ? (
            <section className="space-y-3">
              {session.focus && <p className="text-sm text-ash">{session.focus}</p>}
              <div className="grid gap-3 lg:grid-cols-2">
                {(session.workout_exercises ?? []).map((we) => (
                  <ExerciseLogger
                    key={`${we.id}-${we.exercise_id}`}
                    item={we}
                    done={todaysLogs.some((l) => l.workout_exercise_id === we.id && l.exercise_id === we.exercise_id)}
                    suggestion={suggestProgression(lastSession(logs.data ?? [], we.exercise_id, today), we.reps, isLowerBody(we.exercises?.muscle_group ?? ''))}
                    onVideo={setVideo}
                    onSave={async (sets) => {
                      try {
                        await logExerciseSets(userId, { workoutExerciseId: we.id, exerciseId: we.exercise_id, date: today, sets })
                        toast.success('Séries registradas')
                        await logs.reload()
                      } catch (err) {
                        toast.error('Não foi possível registrar', errorMessage(err))
                      }
                    }}
                    onSubstitute={async () => {
                      try {
                        const r = await substituteExercise(we.id)
                        toast.success('Exercício substituído', r.name)
                        await plan.reload()
                      } catch (err) {
                        toast.error('Não foi possível substituir', errorMessage(err))
                      }
                    }}
                  />
                ))}
              </div>
            </section>
          ) : (
            <EmptyState title="Ficha sem treinos" />
          )}

          {p.cardio?.sessions_per_week ? (
            <Card className="p-4">
              <CardHeader icon={<Activity size={18} />} title="Cardio" subtitle={`${p.cardio.sessions_per_week}× por semana · ${p.cardio.minutes ?? 0} min · intensidade ${p.cardio.intensity ?? '—'}`} />
              <p className="mt-2 text-sm text-ash">
                {p.cardio.modality}
                {p.cardio.notes ? ` — ${p.cardio.notes}` : ''}
              </p>
            </Card>
          ) : null}

          {p.progression_notes && (
            <Card className="p-4">
              <CardHeader title="Progressão" />
              <p className="mt-2 whitespace-pre-line text-sm text-ash">{p.progression_notes}</p>
            </Card>
          )}
          <p className="text-xs text-ash">Em caso de dor, tontura ou mal-estar, interrompa o treino e procure um profissional. A ficha não substitui a avaliação de um profissional de educação física.</p>
        </>
      )}

      <VideoModal video={video} onClose={() => setVideo(null)} />
    </div>
  )
}
