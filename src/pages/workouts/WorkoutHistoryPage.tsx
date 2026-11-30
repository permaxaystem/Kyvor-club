import { useMemo, useState } from 'react'
import { AlertTriangle, Dumbbell } from 'lucide-react'
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, SectionSpinner, StatCard } from '@/components/ui'
import { TrendChart } from '@/components/charts/TrendChart'
import { useAuth } from '@/contexts/AuthContext'
import { useAsync } from '@/hooks/useAsync'
import { muscleLabels } from '@/lib/labels'
import { listExercisesByIds, listWorkoutLogs } from '@/services/workouts'
import type { MuscleGroup } from '@/types/domain'
import { addDays, shortDate, todayISO } from '@/utils/dates'
import { formatNumber } from '@/utils/format'
import { overtrainingSignals } from '@engine/training.ts'

export default function WorkoutHistoryPage() {
  const { profile } = useAuth()
  const userId = profile?.id ?? ''
  const today = todayISO()
  const [exerciseId, setExerciseId] = useState<string | null>(null)

  const data = useAsync(async () => {
    const logs = await listWorkoutLogs(userId, addDays(today, -120))
    const exercises = await listExercisesByIds([...new Set(logs.map((l) => l.exercise_id))])
    return { logs, exercises }
  }, [userId, today])

  const stats = useMemo(() => {
    const logs = data.data?.logs ?? []
    const days = new Set(logs.map((l) => l.performed_on))
    const last28 = new Set(logs.filter((l) => l.performed_on >= addDays(today, -27)).map((l) => l.performed_on))
    const volume = logs.filter((l) => l.performed_on >= addDays(today, -6)).reduce((a, l) => a + Number(l.load_kg ?? 0) * Number(l.reps ?? 0), 0)
    return { sessions: days.size, last28: last28.size, volume }
  }, [data.data, today])

  if (data.loading && !data.data) return <SectionSpinner />
  if (data.error || !data.data) return <ErrorState onRetry={data.reload} />
  const { logs, exercises } = data.data
  const current = exerciseId ?? exercises[0]?.id ?? null
  const exLogs = logs.filter((l) => l.exercise_id === current)
  const byDate = [...new Set(exLogs.map((l) => l.performed_on))].map((d) => {
    const sets = exLogs.filter((l) => l.performed_on === d)
    return { date: d, sets, maxLoad: Math.max(0, ...sets.map((s) => Number(s.load_kg ?? 0))), volume: sets.reduce((a, s) => a + Number(s.load_kg ?? 0) * Number(s.reps ?? 0), 0) }
  })
  const signals = overtrainingSignals(
    logs.map((l) => ({ performedOn: l.performed_on, setNumber: l.set_number, reps: l.reps, loadKg: l.load_kg != null ? Number(l.load_kg) : null, rpe: l.rpe, completed: l.completed, exerciseId: l.exercise_id })),
    today,
  )

  return (
    <div className="space-y-6">
      <PageHeader title="Histórico de treinos" description="Evolução de cargas e volume por exercício nos últimos 4 meses." />
      {logs.length === 0 ? (
        <EmptyState icon={<Dumbbell />} title="Nenhum treino registrado ainda" description="Registre séries, repetições e cargas na tela de treinos para acompanhar sua evolução." />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatCard label="Treinos registrados" value={formatNumber(stats.sessions)} hint="últimos 120 dias" />
            <StatCard label="Treinos em 4 semanas" value={formatNumber(stats.last28)} hint={`${formatNumber(stats.last28 / 4, 1)} por semana`} />
            <StatCard label="Volume em 7 dias" value={`${formatNumber(stats.volume)} kg`} hint="carga × repetições" />
          </div>

          {signals.length > 0 && (
            <Card className="border-warning/40 p-4">
              <p className="mb-1 flex items-center gap-2 text-sm font-semibold text-warning">
                <AlertTriangle size={16} /> Atenção à recuperação
              </p>
              <ul className="list-disc space-y-1 pl-5 text-sm text-ash">
                {signals.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </Card>
          )}

          <Card className="p-4">
            <CardHeader
              title="Carga máxima por sessão"
              action={
                <select aria-label="Exercício" value={current ?? ''} onChange={(e) => setExerciseId(e.target.value)} className="h-9 max-w-[14rem] rounded-xl border border-line bg-surface-2 px-2 text-sm text-white">
                  {exercises.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              }
            />
            {byDate.length > 1 ? <TrendChart data={byDate.map((d) => ({ label: shortDate(d.date), value: d.maxLoad }))} unit="kg" /> : <p className="mt-3 text-sm text-ash">Registre ao menos duas sessões deste exercício para ver o gráfico.</p>}
          </Card>

          <Card className="p-4">
            <CardHeader title="Sessões" subtitle={exercises.find((e) => e.id === current) ? muscleLabels[exercises.find((e) => e.id === current)!.muscle_group as MuscleGroup] : undefined} />
            <ul className="mt-2 divide-y divide-line">
              {byDate
                .slice()
                .reverse()
                .map((d) => (
                  <li key={d.date} className="py-2 text-sm">
                    <div className="flex justify-between">
                      <span className="font-medium">{shortDate(d.date)}</span>
                      <span className="text-ash">volume {formatNumber(d.volume)} kg</span>
                    </div>
                    <p className="text-xs text-ash">
                      {d.sets.map((s) => `${s.reps ?? '–'} × ${s.load_kg != null ? formatNumber(Number(s.load_kg), 1) : '–'} kg${s.rpe ? ` (RPE ${s.rpe})` : ''}`).join(' · ')}
                    </p>
                  </li>
                ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  )
}
