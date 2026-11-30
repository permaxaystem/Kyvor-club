import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function EvolutionPage() {
  return (
    <PhasePlaceholder
      title="Evolução"
      description="Peso, medidas e fotos de progresso."
      phase={6}
      features={["Registro de peso e medidas", "Gráficos de evolução", "Fotos privadas com comparativo", "Relatórios semanais e mensais"]}
    />
  )
}
