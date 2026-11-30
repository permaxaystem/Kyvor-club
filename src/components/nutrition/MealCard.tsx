import { useState } from 'react'
import { ChevronDown, Heart, RefreshCw, ThumbsDown, Check, Replace } from 'lucide-react'
import { Button, Card } from '@/components/ui'
import { cn } from '@/lib/cn'
import { mealLabels } from '@/lib/labels'
import { formatNumber } from '@/utils/format'
import type { MealItemRow, MealRow } from '@/types/domain'

interface MealCardProps {
  meal: MealRow
  onLog?: () => Promise<void>
  onSwap?: (disliked: boolean) => Promise<void>
  onFavorite?: () => Promise<void>
  onSwapItem?: (item: MealItemRow) => void
  logged?: boolean
  defaultOpen?: boolean
}

export function MealCard({ meal, onLog, onSwap, onFavorite, onSwapItem, logged, defaultOpen = false }: MealCardProps) {
  const [open, setOpen] = useState(defaultOpen)
  const [busy, setBusy] = useState<string | null>(null)
  const run = async (key: string, fn?: () => Promise<void>) => {
    if (!fn) return
    setBusy(key)
    try {
      await fn()
    } finally {
      setBusy(null)
    }
  }
  return (
    <Card className="p-4">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-start justify-between gap-3 text-left" aria-expanded={open}>
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-lime">{mealLabels[meal.meal_type]}</p>
          <p className="mt-0.5 font-semibold">{meal.name}</p>
          <p className="mt-1 text-xs text-ash">
            {formatNumber(meal.kcal)} kcal · P {formatNumber(meal.protein_g)} g · C {formatNumber(meal.carbs_g)} g · G {formatNumber(meal.fat_g)} g
          </p>
        </div>
        <ChevronDown size={18} className={cn('mt-1 shrink-0 text-ash transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="mt-4 animate-fade-in">
          <ul className="divide-y divide-line rounded-xl border border-line">
            {(meal.meal_items ?? []).map((it) => (
              <li key={it.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span>
                  {it.name}
                  <span className="block text-xs text-ash">
                    {formatNumber(it.quantity_g)} g{it.quantity_units ? ` · ${formatNumber(it.quantity_units, 1)} ${it.unit_label ?? 'un.'}` : ''} · {formatNumber(it.kcal)} kcal
                  </span>
                </span>
                {onSwapItem && (
                  <button type="button" onClick={() => onSwapItem(it)} className="rounded-lg p-1.5 text-ash hover:bg-surface-2 hover:text-lime" aria-label={`Trocar ${it.name}`}>
                    <Replace size={16} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {meal.instructions && <p className="mt-3 text-sm text-white/80"><strong className="text-white">Preparo: </strong>{meal.instructions}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {onLog && (
              <Button size="sm" variant={logged ? 'secondary' : 'primary'} leftIcon={<Check size={16} />} loading={busy === 'log'} disabled={logged} onClick={() => run('log', onLog)}>
                {logged ? 'Registrada' : 'Comi esta refeição'}
              </Button>
            )}
            {onSwap && (
              <>
                <Button size="sm" variant="outline" leftIcon={<RefreshCw size={16} />} loading={busy === 'swap'} onClick={() => run('swap', () => onSwap(false))}>Outra opção</Button>
                <Button size="sm" variant="ghost" leftIcon={<ThumbsDown size={16} />} loading={busy === 'dislike'} onClick={() => run('dislike', () => onSwap(true))}>Não gostei</Button>
              </>
            )}
            {onFavorite && (
              <Button size="sm" variant="ghost" leftIcon={<Heart size={16} className={meal.is_favorite ? 'fill-lime text-lime' : ''} />} loading={busy === 'fav'} onClick={() => run('fav', onFavorite)}>
                {meal.is_favorite ? 'Favorita' : 'Favoritar'}
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}
