import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function AdminFoodsPage() {
  return (
    <PhasePlaceholder
      title="Biblioteca de alimentos"
      description="Base nutricional (TBCA/TACO)."
      phase={9}
      features={["Cadastro e edição de alimentos", "Fonte dos dados obrigatória", "Categorias"]}
    />
  )
}
