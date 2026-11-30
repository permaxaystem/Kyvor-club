import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function AdminSubscriptionsPage() {
  return (
    <PhasePlaceholder
      title="Assinaturas"
      description="Planos, preços e cupons."
      phase={9}
      features={["Criar e editar planos", "Preços, benefícios e limites", "Cupons e promoções"]}
    />
  )
}
