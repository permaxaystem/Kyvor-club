import type { ReactNode } from 'react'
import { Card } from './Card'
import { cn } from '@/lib/cn'

interface StatCardProps {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  trend?: { value: string; positive: boolean }
  className?: string
}

export function StatCard({ label, value, hint, icon, trend, className }: StatCardProps) {
  return (
    <Card className={cn('flex flex-col gap-2', className)}>
      <div className="flex items-center justify-between text-ash">
        <span className="text-xs font-medium uppercase tracking-wider">{label}</span>
        {icon && <span className="text-lime">{icon}</span>}
      </div>
      <div className="text-2xl font-bold text-white">{value}</div>
      <div className="flex items-center gap-2 text-xs">
        {trend && <span className={trend.positive ? 'text-lime' : 'text-danger'}>{trend.value}</span>}
        {hint && <span className="text-ash">{hint}</span>}
      </div>
    </Card>
  )
}
