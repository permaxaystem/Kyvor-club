import { CreditCard } from 'lucide-react'
import { cn } from '@/lib/cn'
import { ButtonLink, EmptyState, ErrorState, SectionSpinner } from '@/components/ui'
import { PlanCard } from '@/components/billing/PlanCard'
import { FaqSection } from '@/components/billing/FaqSection'
import { useAuth } from '@/contexts/AuthContext'
import { useAsync } from '@/hooks/useAsync'
import { isSupabaseConfigured } from '@/lib/env'
import { listActivePlans } from '@/services/billing'

export default function PricingPage() {
  const { session } = useAuth()
  const plans = useAsync(() => (isSupabaseConfigured ? listActivePlans() : Promise.resolve([])), [])
  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <header className="mx-auto max-w-2xl text-center">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Planos KYVOR CLUB</h1>
        <p className="mt-3 text-ash">Alimentação, treino, hidratação e assistente com IA em um só lugar. Cancele quando quiser.</p>
      </header>
      <div className="mt-10">
        {plans.loading && !plans.data ? (
          <SectionSpinner />
        ) : plans.error ? (
          <ErrorState onRetry={plans.reload} />
        ) : !plans.data?.length ? (
          <EmptyState icon={<CreditCard />} title="Planos em breve" description="Os planos ainda estão sendo configurados. Volte em instantes." />
        ) : (
          <div className={cn('grid gap-4 md:grid-cols-2 lg:grid-cols-3', plans.data.length === 2 && 'mx-auto max-w-4xl lg:grid-cols-2')}>
            {plans.data.map((p, i) => (
              <PlanCard
                key={p.id}
                plan={p}
                highlight={plans.data!.length > 1 ? p.interval === 'yearly' : i === 0}
                action={
                  <ButtonLink className="w-full" to={session ? `/subscription?plan=${p.id}` : `/register?plan=${p.id}`} variant={p.interval === 'yearly' ? 'primary' : 'outline'}>
                    Assinar {p.name}
                  </ButtonLink>
                }
              />
            ))}
          </div>
        )}
      </div>
      <p className="mt-6 text-center text-xs text-ash">Pagamento processado com segurança pelo nosso parceiro de pagamentos (Mercado Pago ou Kiwify). O KYVOR CLUB não armazena dados do seu cartão.</p>
      <FaqSection />
    </div>
  )
}
