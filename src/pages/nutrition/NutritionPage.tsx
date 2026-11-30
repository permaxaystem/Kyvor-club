import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function NutritionPage() {
  return (
    <PhasePlaceholder
      title="Nutrição"
      description="Metas calóricas, macronutrientes e cardápio do dia."
      phase={4}
      features={["Metas calculadas pelo motor nutricional", "Consumido e restante por macro", "Cardápio do dia gerado por IA", "Troca de refeições e alimentos"]}
    />
  )
}
