import { Card, ProgressBar, ProgressRing } from '@/components/ui'
import { formatNumber } from '@/utils/format'

export interface MacroTotals { kcal: number; protein_g: number; carbs_g: number; fat_g: number }

function Row({ label, consumed, target, unit, tone }: { label: string; consumed: number; target: number; unit: string; tone?: 'lime' | 'info' | 'warning' }) {
  const remaining = Math.max(0, target - consumed)
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-xs">
        <span className="font-medium text-white">{label}</span>
        <span className="text-ash">
          <span className="text-white">{formatNumber(consumed)}</span> / {formatNumber(target)} {unit} · faltam {formatNumber(remaining)} {unit}
        </span>
      </div>
      <ProgressBar value={consumed} max={target} label={label} tone={consumed > target * 1.1 ? 'warning' : tone} />
    </div>
  )
}

/** Painel de calorias (anel) + macros (barras): meta, consumido e restante. */
export function MacroSummary({ consumed, target, title = 'Hoje' }: { consumed: MacroTotals; target: MacroTotals; title?: string }) {
  const remaining = Math.max(0, target.kcal - consumed.kcal)
  return (
    <Card className="flex flex-col gap-5 sm:flex-row sm:items-center">
      <div className="flex items-center gap-4">
        <ProgressRing value={consumed.kcal} max={target.kcal} size={128} label="Calorias consumidas">
          <div>
            <p className="text-2xl font-bold leading-none">{formatNumber(remaining)}</p>
            <p className="mt-1 text-[10px] uppercase tracking-wider text-ash">kcal restantes</p>
          </div>
        </ProgressRing>
        <div className="text-sm sm:hidden">
          <p className="text-ash">{title}</p>
          <p><strong>{formatNumber(consumed.kcal)}</strong> de {formatNumber(target.kcal)} kcal</p>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3">
        <p className="hidden text-sm sm:block">
          <span className="text-ash">{title}: </span>
          <strong>{formatNumber(consumed.kcal)}</strong> de {formatNumber(target.kcal)} kcal
        </p>
        <Row label="Proteínas" consumed={consumed.protein_g} target={target.protein_g} unit="g" />
        <Row label="Carboidratos" consumed={consumed.carbs_g} target={target.carbs_g} unit="g" tone="info" />
        <Row label="Gorduras" consumed={consumed.fat_g} target={target.fat_g} unit="g" tone="warning" />
      </div>
    </Card>
  )
}
