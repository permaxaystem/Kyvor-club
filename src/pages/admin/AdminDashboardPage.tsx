import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function AdminDashboardPage() {
  return (
    <PhasePlaceholder
      title="Visão geral"
      description="Indicadores do negócio."
      phase={9}
      features={["Usuários totais, ativos e novos", "Assinaturas, MRR e ARR estimado", "Conversão e cancelamento", "Consumo e custo de IA"]}
    />
  )
}
