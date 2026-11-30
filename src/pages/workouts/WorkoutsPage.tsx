import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function WorkoutsPage() {
  return (
    <PhasePlaceholder
      title="Treinos"
      description="Sua ficha de treino personalizada."
      phase={5}
      features={["Divisão semanal", "Séries, repetições e descanso", "Vídeos demonstrativos", "Registro de cargas e repetições", "Substituição de exercícios"]}
    />
  )
}
