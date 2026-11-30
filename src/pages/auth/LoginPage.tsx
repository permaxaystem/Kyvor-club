import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function LoginPage() {
  return (
    <PhasePlaceholder
      title="Entrar"
      description="Acesse sua conta KYVOR CLUB."
      phase={3}
      features={["Login com e-mail e senha", "Gerenciamento de sessão seguro (PKCE)", "Redirecionamento para a anamnese ou dashboard"]}
      compact
    />
  )
}
