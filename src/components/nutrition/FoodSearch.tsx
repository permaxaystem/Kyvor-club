import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { Button, Input } from '@/components/ui'
import { searchFoods } from '@/services/nutrition'
import type { FoodRow } from '@/types/domain'
import { scaleFood } from '@engine/nutrition.ts'
import { formatNumber } from '@/utils/format'

/** Busca na biblioteca nutricional + escolha da quantidade, com prévia dos macros. */
export function FoodSearch({ onPick, actionLabel = 'Adicionar', showGrams = true }: { onPick: (food: FoodRow, grams: number) => void | Promise<void>; actionLabel?: string; showGrams?: boolean }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<FoodRow[]>([])
  const [selected, setSelected] = useState<FoodRow | null>(null)
  const [grams, setGrams] = useState('100')
  const [busy, setBusy] = useState(false)
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    const t = window.setTimeout(async () => {
      if (query.trim().length < 2) return setResults([])
      setSearching(true)
      try {
        setResults(await searchFoods(query))
      } finally {
        setSearching(false)
      }
    }, 250)
    return () => window.clearTimeout(t)
  }, [query])

  const g = Number(grams.replace(',', '.'))
  const valid = Number.isFinite(g) && g > 0 && g <= 5000
  const preview = selected && valid ? scaleFood(selected, g) : null

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ash" />
        <input
          autoFocus
          value={query}
          onChange={(e) => { setQuery(e.target.value); setSelected(null) }}
          placeholder="Buscar alimento (ex.: arroz, frango, banana)"
          aria-label="Buscar alimento"
          className="h-11 w-full rounded-xl border border-line bg-surface-2 pr-3 pl-9 text-sm focus:border-lime focus:outline-none"
        />
      </div>
      {!selected && (
        <ul className="max-h-72 overflow-y-auto rounded-xl border border-line" aria-live="polite">
          {searching && <li className="px-3 py-3 text-sm text-ash">Buscando…</li>}
          {!searching && query.length >= 2 && results.length === 0 && <li className="px-3 py-3 text-sm text-ash">Nenhum alimento encontrado. Você pode cadastrar um alimento personalizado.</li>}
          {results.map((f) => (
            <li key={f.id}>
              <button type="button" onClick={() => setSelected(f)} className="flex w-full items-center justify-between gap-3 border-b border-line px-3 py-2.5 text-left text-sm last:border-0 hover:bg-surface-2">
                <span>
                  {f.name}
                  <span className="block text-xs text-ash">{f.category} · {f.source}{f.owner_id ? ' (seu)' : ''}</span>
                </span>
                <span className="shrink-0 text-xs text-ash">{formatNumber(f.kcal)} kcal/100 g</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {selected && (
        <div className="rounded-xl border border-lime/40 p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold">{selected.name}</p>
            <button type="button" className="text-xs text-ash hover:text-white" onClick={() => setSelected(null)}>Trocar</button>
          </div>
          {showGrams && (
            <Input className="mt-3" label="Quantidade (g)" inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} error={valid ? undefined : 'Informe entre 1 e 5000 g'} hint={selected.grams_per_unit ? `1 ${selected.household_measure ?? 'unidade'} ≈ ${selected.grams_per_unit} g` : undefined} />
          )}
          {preview && (
            <p className="mt-2 text-xs text-ash">
              {formatNumber(preview.kcal)} kcal · P {formatNumber(preview.protein_g, 1)} g · C {formatNumber(preview.carbs_g, 1)} g · G {formatNumber(preview.fat_g, 1)} g
            </p>
          )}
          <Button
            className="mt-3 w-full"
            disabled={!valid}
            loading={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await onPick(selected, g)
              } finally {
                setBusy(false)
              }
            }}
          >
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  )
}
