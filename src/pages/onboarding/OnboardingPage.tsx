import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function OnboardingPage() {
  return (
    <PhasePlaceholder
      title="Anamnese"
      description="Questionário em etapas para personalizar seu plano."
      phase={3}
      features={["Dados pessoais e rotina", "Nível de atividade física", "Objetivos", "Preferências e restrições alimentares", "Saúde e segurança com consentimento específico", "Indicador de progresso por etapa"]}
    />
  )
}
