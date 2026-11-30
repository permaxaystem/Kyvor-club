import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function TermsPage() {
  return (
    <PhasePlaceholder
      title="Termos de uso"
      description="Condições de uso da plataforma."
      phase={3}
      features={["Texto jurídico em elaboração, deverá ser revisado por advogado antes da publicação"]}
    />
  )
}
