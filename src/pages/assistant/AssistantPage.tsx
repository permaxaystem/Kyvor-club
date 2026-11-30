import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function AssistantPage() {
  return (
    <PhasePlaceholder
      title="Assistente KYVOR"
      description="Seu assistente pessoal com Claude AI."
      phase={7}
      features={["Conversas com contexto do seu plano", "Histórico de conversas", "Sugestões que exigem sua confirmação", "Limites de uso por plano"]}
    />
  )
}
