import { cn } from '@/lib/cn'

export function StepIndicator({ steps, current }: { steps: string[]; current: number }) {
  const pct = Math.round((current / (steps.length - 1)) * 100)
  return (
    <div className="mb-6">
      <div className="mb-2 flex items-center justify-between text-xs text-ash">
        <span>
          Etapa {Math.min(current + 1, steps.length)} de {steps.length} · <span className="text-white">{steps[current]}</span>
        </span>
        <span>{pct}%</span>
      </div>
      <div className="flex gap-1" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso da anamnese">
        {steps.map((s, i) => (
          <span key={s} className={cn('h-1.5 flex-1 rounded-full transition-colors', i <= current ? 'bg-lime' : 'bg-surface-2')} />
        ))}
      </div>
    </div>
  )
}
