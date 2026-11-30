import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function ResetPasswordPage() {
  return (
    <PhasePlaceholder
      title="Nova senha"
      description="Defina uma nova senha para sua conta."
      phase={3}
      features={["Validação de força de senha", "Encerramento das outras sessões"]}
      compact
    />
  )
}
