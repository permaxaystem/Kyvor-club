import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function AdminExercisesPage() {
  return (
    <PhasePlaceholder
      title="Exercícios"
      description="Biblioteca de exercícios."
      phase={9}
      features={["Grupos musculares e equipamentos", "Instruções e dificuldade", "Vínculo com vídeos"]}
    />
  )
}
