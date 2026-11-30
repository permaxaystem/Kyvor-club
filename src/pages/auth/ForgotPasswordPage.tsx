import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function ForgotPasswordPage() {
  return (
    <PhasePlaceholder
      title="Recuperar senha"
      description="Receba um link seguro para redefinir sua senha."
      phase={3}
      features={["Envio de link de recuperação", "Redefinição de senha", "Mensagens que não revelam se o e-mail existe"]}
      compact
    />
  )
}
