import type { ReactNode } from 'react'

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-card border border-dashed border-line px-6 py-12 text-center">
      {icon && <span className="grid h-14 w-14 place-items-center rounded-2xl bg-lime-soft text-lime">{icon}</span>}
      <h3 className="text-base font-semibold text-white">{title}</h3>
      {description && <p className="max-w-sm text-sm text-ash">{description}</p>}
      {action}
    </div>
  )
}
