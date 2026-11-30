import { cn } from '@/lib/cn'
import { percent } from '@/utils/format'

interface ProgressBarProps {
  value: number
  max: number
  label?: string
  tone?: 'lime' | 'info' | 'warning' | 'danger'
  className?: string
}

const barTones = { lime: 'bg-lime', info: 'bg-info', warning: 'bg-warning', danger: 'bg-danger' }

export function ProgressBar({ value, max, label, tone = 'lime', className }: ProgressBarProps) {
  const pct = percent(value, max)
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-label={label}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-surface-2', className)}
    >
      <div className={cn('h-full rounded-full transition-[width] duration-500 ease-out', barTones[tone])} style={{ width: `${pct}%` }} />
    </div>
  )
}

interface ProgressRingProps {
  value: number
  max: number
  size?: number
  stroke?: number
  label?: string
  children?: React.ReactNode
  className?: string
}

/** Indicador circular (anel) usado para calorias, hidratação e metas diárias. */
export function ProgressRing({ value, max, size = 120, stroke = 10, label, children, className }: ProgressRingProps) {
  const pct = percent(value, max)
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div
      className={cn('relative inline-grid place-items-center', className)}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-label={label}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-surface-2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--color-lime)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (pct / 100) * c}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  )
}
