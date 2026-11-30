import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/cn'

interface CardProps extends ComponentProps<'div'> {
  interactive?: boolean
  highlight?: boolean
}

export function Card({ className, interactive, highlight, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-card border border-line bg-surface p-5 animate-fade-in',
        interactive && 'cursor-pointer transition-colors hover:border-lime/50 hover:bg-surface-2',
        highlight && 'border-lime/40 bg-gradient-to-br from-forest/60 to-surface',
        className,
      )}
      {...props}
    />
  )
}

export function CardHeader({
  title,
  subtitle,
  action,
  icon,
}: {
  title: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        {icon && <span className="grid h-9 w-9 place-items-center rounded-xl bg-lime-soft text-lime">{icon}</span>}
        <div>
          <h3 className="text-base font-semibold text-white">{title}</h3>
          {subtitle && <p className="text-sm text-ash">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  )
}
