import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function RegisterPage() {
  return (
    <PhasePlaceholder
      title="Criar conta"
      description="Cadastre-se com nome, e-mail e senha."
      phase={3}
      features={["Cadastro com validação (Zod)", "Confirmação de e-mail", "Aceite de termos e política de privacidade", "Encaminhamento para a anamnese"]}
      compact
    />
  )
}
