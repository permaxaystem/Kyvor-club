import { cn } from '@/lib/cn'

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto rounded-xl bg-surface p-1">
      {tabs.map((t) => (
        <button key={t.value} type="button" role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)} className={cn('shrink-0 rounded-lg px-4 py-2 text-sm font-medium', value === t.value ? 'bg-lime text-graphite' : 'text-ash hover:text-white')}>
          {t.label}
        </button>
      ))}
    </div>
  )
}
