import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function AdminUsersPage() {
  return (
    <PhasePlaceholder
      title="Usuários"
      description="Gestão de usuários."
      phase={9}
      features={["Busca e filtros", "Detalhe do cadastro e assinatura", "Bloqueio e reativação", "Permissões"]}
    />
  )
}
