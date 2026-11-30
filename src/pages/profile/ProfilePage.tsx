import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function ProfilePage() {
  return (
    <PhasePlaceholder
      title="Perfil"
      description="Seus dados, privacidade e conta."
      phase={3}
      features={["Atualização de perfil", "Edição da anamnese", "Exportação dos seus dados (LGPD)", "Exclusão de conta"]}
    />
  )
}
