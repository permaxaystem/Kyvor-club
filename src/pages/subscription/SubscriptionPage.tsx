import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function SubscriptionPage() {
  return (
    <PhasePlaceholder
      title="Assinatura"
      description="Seu plano e pagamentos."
      phase={8}
      features={["Plano atual e renovação", "Checkout via Mercado Pago", "Histórico de pagamentos", "Cancelamento e reativação"]}
    />
  )
}
