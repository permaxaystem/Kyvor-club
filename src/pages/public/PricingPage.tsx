import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function PricingPage() {
  return (
    <PhasePlaceholder
      title="Planos"
      description="Planos mensais e anuais do KYVOR CLUB."
      phase={8}
      features={["Planos configurados pelo administrador", "Cupons e períodos promocionais", "Checkout seguro via Mercado Pago"]}
    />
  )
}
