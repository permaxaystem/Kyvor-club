import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function DashboardPage() {
  return (
    <PhasePlaceholder
      title="Início"
      description="Seu resumo diário de performance."
      phase={6}
      features={["Saudação e objetivo atual", "Peso atual e desejado", "Calorias e macronutrientes do dia", "Próxima refeição e próximo treino", "Hidratação e checklist", "Evolução semanal"]}
    />
  )
}
