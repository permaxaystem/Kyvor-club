import { Construction } from 'lucide-react'
import { Badge, Card, PageHeader } from '@/components/ui'

interface PhasePlaceholderProps {
  title: string
  description: string
  phase: number
  features: string[]
  /** Em telas de autenticação, não usa o PageHeader grande. */
  compact?: boolean
}

/**
 * Tela provisória de um módulo cuja implementação está agendada para uma fase futura.
 * Não exibe dados fictícios nem botões sem função: apenas o escopo planejado.
 */
export function PhasePlaceholder({ title, description, phase, features, compact }: PhasePlaceholderProps) {
  return (
    <section aria-labelledby="placeholder-title">
      {compact ? (
        <h1 id="placeholder-title" className="mb-2 text-2xl font-bold">
          {title}
        </h1>
      ) : (
        <PageHeader title={title} description={description} />
      )}
      <Card className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-lime-soft text-lime">
            <Construction size={20} />
          </span>
          <div>
            <p className="text-sm font-semibold">Módulo em construção</p>
            <p className="text-xs text-ash">Implementação prevista para a Fase {phase}.</p>
          </div>
          <Badge tone="lime" className="ml-auto">
            Fase {phase}
          </Badge>
        </div>
        {compact && <p className="text-sm text-ash">{description}</p>}
        <ul className="grid gap-2 sm:grid-cols-2">
          {features.map((f) => (
            <li key={f} className="flex items-start gap-2 text-sm text-white/85">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-lime" />
              {f}
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}
