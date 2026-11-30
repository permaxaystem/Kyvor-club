import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function AdminSettingsPage() {
  return (
    <PhasePlaceholder
      title="Configurações"
      description="Configurações gerais e auditoria."
      phase={9}
      features={["Parâmetros gerais", "Logs de auditoria", "Materiais educativos"]}
    />
  )
}
