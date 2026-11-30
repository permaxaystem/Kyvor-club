import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { cn } from '@/lib/cn'

interface ChipSelectProps {
  options: { value: string; label: string }[]
  value: string[]
  onChange: (next: string[]) => void
  max?: number
  /** Permite adicionar itens livres digitados pelo usuário. */
  allowCustom?: boolean
  customPlaceholder?: string
  label?: string
  error?: string
}

/** Seleção múltipla por "chips" (toque/clique), acessível como grupo de checkboxes. */
export function ChipSelect({ options, value, onChange, max, allowCustom, customPlaceholder = 'Adicionar outro', label, error }: ChipSelectProps) {
  const [custom, setCustom] = useState('')
  const toggle = (v: string) => {
    if (value.includes(v)) onChange(value.filter((x) => x !== v))
    else if (!max || value.length < max) onChange([...value, v])
  }
  const extra = value.filter((v) => !options.some((o) => o.value === v))
  const addCustom = () => {
    const v = custom.trim()
    if (v && !value.includes(v) && v.length <= 60) onChange([...value, v])
    setCustom('')
  }
  return (
    <fieldset className="flex flex-col gap-2">
      {label && <legend className="mb-2 text-sm font-medium text-white/90">{label}</legend>}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const active = value.includes(o.value)
          return (
            <button
              key={o.value}
              type="button"
              role="checkbox"
              aria-checked={active}
              onClick={() => toggle(o.value)}
              className={cn(
                'rounded-full border px-3.5 py-2 text-sm transition-all',
                active ? 'border-lime bg-lime-soft text-lime' : 'border-line text-white/80 hover:border-ash',
              )}
            >
              {o.label}
            </button>
          )
        })}
        {extra.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-full border border-lime bg-lime-soft px-3.5 py-2 text-sm text-lime">
            {v}
            <button type="button" aria-label={`Remover ${v}`} onClick={() => onChange(value.filter((x) => x !== v))}>
              <X size={14} />
            </button>
          </span>
        ))}
      </div>
      {allowCustom && (
        <div className="mt-1 flex gap-2">
          <input
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addCustom()
              }
            }}
            placeholder={customPlaceholder}
            maxLength={60}
            className="h-10 flex-1 rounded-xl border border-line bg-surface-2 px-3 text-sm focus:border-lime focus:outline-none"
          />
          <button type="button" onClick={addCustom} aria-label="Adicionar" className="grid h-10 w-10 place-items-center rounded-xl border border-line text-lime hover:border-lime">
            <Plus size={18} />
          </button>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </fieldset>
  )
}

interface OptionCardsProps<T extends string> {
  options: { value: T; label: string; hint?: string }[]
  value: T | undefined | null
  onChange: (v: T) => void
  label?: string
  error?: string
  columns?: 1 | 2 | 3
}

/** Seleção única em cartões (radio group). */
export function OptionCards<T extends string>({ options, value, onChange, label, error, columns = 1 }: OptionCardsProps<T>) {
  return (
    <fieldset className="flex flex-col gap-2">
      {label && <legend className="mb-2 text-sm font-medium text-white/90">{label}</legend>}
      <div role="radiogroup" className={cn('grid gap-2', columns === 2 && 'sm:grid-cols-2', columns === 3 && 'grid-cols-3')}>
        {options.map((o) => {
          const active = value === o.value
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.value)}
              className={cn(
                'flex flex-col items-start rounded-2xl border px-4 py-3 text-left transition-all',
                active ? 'border-lime bg-lime-soft' : 'border-line hover:border-ash',
              )}
            >
              <span className={cn('text-sm font-semibold', active ? 'text-lime' : 'text-white')}>{o.label}</span>
              {o.hint && <span className="mt-0.5 text-xs text-ash">{o.hint}</span>}
            </button>
          )
        })}
      </div>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </fieldset>
  )
}
