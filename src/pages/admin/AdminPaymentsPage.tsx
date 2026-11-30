import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function AdminPaymentsPage() {
  return (
    <PhasePlaceholder
      title="Pagamentos"
      description="Transações do Mercado Pago."
      phase={9}
      features={["Histórico de pagamentos", "Inadimplência", "Erros de pagamento"]}
    />
  )
}
