import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function RoutinePage() {
  return (
    <PhasePlaceholder
      title="Minha rotina"
      description="Checklist diário e hábitos."
      phase={6}
      features={["Checklist diário", "Tarefas personalizadas", "Sequência de dias e consistência", "Histórico semanal"]}
    />
  )
}
