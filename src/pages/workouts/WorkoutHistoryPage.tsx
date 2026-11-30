import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function WorkoutHistoryPage() {
  return (
    <PhasePlaceholder
      title="Histórico de treinos"
      description="Cargas e sessões anteriores."
      phase={5}
      features={["Histórico por exercício", "Progressão de cargas", "Sinais de excesso de treinamento"]}
    />
  )
}
