import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function WeeklyMenuPage() {
  return (
    <PhasePlaceholder
      title="Cardápio semanal"
      description="Planejamento de segunda a domingo."
      phase={4}
      features={["Visualização por dia ou semana", "Substituições com equivalência nutricional", "Favoritos e histórico de cardápios", "Lista de compras semanal"]}
    />
  )
}
