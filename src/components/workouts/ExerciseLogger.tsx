import { useState } from 'react'
import { Check, PlayCircle, Replace, TrendingDown, TrendingUp, Minus } from 'lucide-react'
import { Badge, Button, Card } from '@/components/ui'
import { cn } from '@/lib/cn'
import { muscleLabels } from '@/lib/labels'
import type { SetInput } from '@/services/workouts'
import type { ExerciseVideoRow, WorkoutExerciseRow } from '@/types/domain'
import type { ProgressionSuggestion } from '@engine/training.ts'
import { formatNumber } from '@/utils/format'

interface Props {
  item: WorkoutExerciseRow
  suggestion: ProgressionSuggestion
  done: boolean
  onSave: (sets: SetInput[]) => Promise<void>
  onSubstitute: () => Promise<void>
  onVideo: (video: ExerciseVideoRow) => void
}

type Row = { reps: string; load: string; rpe: string; completed: boolean }

const parse = (v: string, max: number) => {
  if (v.trim() === '') return null
  const n = Number(v.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null
}

/** Card de execução: séries com repetições, carga e esforço percebido (RPE). */
export function ExerciseLogger({ item, suggestion, done, onSave, onSubstitute, onVideo }: Props) {
  const ex = item.exercises
  const defaultLoad = suggestion.nextLoadKg != null ? String(suggestion.nextLoadKg) : ''
  const [rows, setRows] = useState<Row[]>(() => Array.from({ length: item.sets }, () => ({ reps: '', load: defaultLoad, rpe: '', completed: false })))
  const [busy, setBusy] = useState<'save' | 'swap' | null>(null)
  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)))
  const anyFilled = rows.some((r) => r.completed || r.reps !== '')

  const save = async () => {
    setBusy('save')
    try {
      await onSave(
        rows
          .map((r, i) => ({ set_number: i + 1, reps: parse(r.reps, 200), load_kg: parse(r.load, 1000), rpe: parse(r.rpe, 10), completed: r.completed }))
          .filter((s) => s.completed || s.reps != null),
      )
    } finally {
      setBusy(null)
    }
  }

  const TrendIcon = suggestion.action === 'increase' ? TrendingUp : suggestion.action === 'reduce' ? TrendingDown : Minus

  return (
    <Card className={cn('p-4', done && 'border-lime/40')}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{ex?.name ?? 'Exercício'}</p>
          <p className="text-xs text-ash">
            {ex ? muscleLabels[ex.muscle_group] : ''} · {item.sets} × {item.reps} · descanso {item.rest_s}s
          </p>
        </div>
        {done && (
          <Badge tone="lime">
            <Check size={12} /> Registrado
          </Badge>
        )}
      </div>
      {item.notes && <p className="mt-2 text-xs text-ash">{item.notes}</p>}
      {suggestion.action !== 'no_data' && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-lime">
          <TrendIcon size={14} /> {suggestion.nextLoadKg != null && `${formatNumber(suggestion.nextLoadKg, 1)} kg · `}
          {suggestion.reason}
        </p>
      )}

      {!done && (
        <div className="mt-3 space-y-2">
          <div className="grid grid-cols-[2rem_repeat(3,minmax(0,1fr))_2.5rem] gap-2 text-[11px] uppercase tracking-wider text-ash">
            <span>Série</span>
            <span>Reps</span>
            <span>Carga (kg)</span>
            <span>RPE</span>
            <span className="sr-only">Feita</span>
          </div>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-[2rem_repeat(3,minmax(0,1fr))_2.5rem] items-center gap-2">
              <span className="text-sm text-ash">{i + 1}</span>
              <input aria-label={`Repetições série ${i + 1}`} inputMode="numeric" value={r.reps} onChange={(e) => update(i, { reps: e.target.value })} className="h-9 w-full min-w-0 rounded-lg border border-line bg-surface-2 px-2 text-sm" />
              <input aria-label={`Carga série ${i + 1}`} inputMode="decimal" value={r.load} onChange={(e) => update(i, { load: e.target.value })} className="h-9 w-full min-w-0 rounded-lg border border-line bg-surface-2 px-2 text-sm" />
              <input aria-label={`RPE série ${i + 1}`} inputMode="numeric" placeholder="1–10" value={r.rpe} onChange={(e) => update(i, { rpe: e.target.value })} className="h-9 w-full min-w-0 rounded-lg border border-line bg-surface-2 px-2 text-sm" />
              <button
                type="button"
                aria-label={`Marcar série ${i + 1} como feita`}
                aria-pressed={r.completed}
                onClick={() => update(i, { completed: !r.completed })}
                className={cn('flex h-9 w-9 items-center justify-center rounded-lg border', r.completed ? 'border-lime bg-lime text-graphite' : 'border-line text-ash')}
              >
                <Check size={16} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {!done && (
          <Button size="sm" onClick={save} loading={busy === 'save'} disabled={!anyFilled}>
            Salvar séries
          </Button>
        )}
        {ex?.exercise_videos && (
          <Button size="sm" variant="outline" leftIcon={<PlayCircle size={16} />} onClick={() => onVideo(ex.exercise_videos!)}>
            Ver vídeo
          </Button>
        )}
        {!done && (
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<Replace size={16} />}
            loading={busy === 'swap'}
            onClick={async () => {
              setBusy('swap')
              try {
                await onSubstitute()
              } finally {
                setBusy(null)
              }
            }}
          >
            Substituir
          </Button>
        )}
      </div>
      {ex?.instructions && (
        <details className="mt-2 text-xs text-ash">
          <summary className="cursor-pointer text-white/80">Como executar</summary>
          <p className="mt-1 whitespace-pre-line">{ex.instructions}</p>
        </details>
      )}
    </Card>
  )
}
