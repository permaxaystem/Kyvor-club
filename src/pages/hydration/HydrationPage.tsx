import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function HydrationPage() {
  return (
    <PhasePlaceholder
      title="Hidratação"
      description="Acompanhe sua ingestão de água."
      phase={6}
      features={["Meta individualizada", "Copo digital animado", "Atalhos de 200, 300, 500 e 750 ml", "Histórico e lembretes"]}
    />
  )
}
