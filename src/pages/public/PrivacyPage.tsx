import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function PrivacyPage() {
  return (
    <PhasePlaceholder
      title="Política de privacidade"
      description="Como tratamos seus dados (LGPD)."
      phase={3}
      features={["Tratamento de dados de saúde como dados sensíveis", "Consentimento específico", "Exportação e exclusão de dados", "Texto deverá ser revisado por advogado antes da publicação"]}
    />
  )
}
