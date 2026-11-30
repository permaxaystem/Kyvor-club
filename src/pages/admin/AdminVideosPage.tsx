import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'

export default function AdminVideosPage() {
  return (
    <PhasePlaceholder
      title="Vídeos"
      description="Upload e organização de vídeos."
      phase={9}
      features={["Upload em armazenamento privado", "Substituição e exclusão", "Categorias por grupo muscular"]}
    />
  )
}
