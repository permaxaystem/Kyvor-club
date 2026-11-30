import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function FoodLogPage() {
  return (
    <PhasePlaceholder
      title="Registro alimentar"
      description="Registre o que você comeu."
      phase={4}
      features={["Registro manual", "Busca na biblioteca TBCA/TACO", "Refeições fora do planejamento", "Análise de refeição por foto (com confirmação)"]}
    />
  )
}
