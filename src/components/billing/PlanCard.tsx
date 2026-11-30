import { Check } from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge, Card } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { PlanRow } from '@/types/domain'
import { formatCurrencyBRL } from '@/utils/format'

function planPrice(plan: PlanRow, now = new Date()) {
  const promo = plan.promo_price_cents != null && (!plan.promo_ends_at || new Date(plan.promo_ends_at) > now)
  return { current: promo ? plan.promo_price_cents! : plan.price_cents, list: plan.price_cents, promo }
}

export function PlanCard({ plan, highlight, action }: { plan: PlanRow; highlight?: boolean; action: ReactNode }) {
  const p = planPrice(plan)
  const perMonth = plan.interval === 'yearly' ? Math.round(p.current / 12) : null
  return (
    <Card highlight={highlight} className={cn('flex flex-col p-6', highlight && 'ring-1 ring-lime/50')}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">{plan.name}</h3>
        {plan.trial_days > 0 && <Badge tone="lime">{plan.trial_days} dias grátis</Badge>}
      </div>
      {plan.description && <p className="mt-1 text-sm text-ash">{plan.description}</p>}
      <div className="mt-4">
        {p.promo && <p className="text-sm text-ash line-through">{formatCurrencyBRL(p.list)}</p>}
        <p className="text-3xl font-bold tracking-tight">
          {formatCurrencyBRL(p.current)}
          <span className="text-sm font-normal text-ash">/{plan.interval === 'yearly' ? 'ano' : 'mês'}</span>
        </p>
        {perMonth && <p className="text-xs text-lime">equivale a {formatCurrencyBRL(perMonth)}/mês</p>}
        {p.promo && plan.promo_ends_at && <p className="text-xs text-ash">promoção até {new Date(plan.promo_ends_at).toLocaleDateString('pt-BR')}</p>}
      </div>
      <ul className="mt-5 flex-1 space-y-2 text-sm">
        {plan.benefits.map((b) => (
          <li key={b} className="flex gap-2">
            <Check size={16} className="mt-0.5 shrink-0 text-lime" /> {b}
          </li>
        ))}
      </ul>
      <div className="mt-6">{action}</div>
    </Card>
  )
}
