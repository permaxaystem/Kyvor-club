import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function AdminAIPage() {
  return (
    <PhasePlaceholder
      title="Inteligência artificial"
      description="Consumo, custos e limites da IA."
      phase={9}
      features={["Tokens e custo por usuário", "Limites por plano", "Modelos configuráveis", "Monitoramento de erros"]}
    />
  )
}
