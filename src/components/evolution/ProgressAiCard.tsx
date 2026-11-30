import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { Button, Card, CardHeader } from '@/components/ui'
import { errorMessage } from '@/components/nutrition/totals'
import { analyzeProgress, type ProgressReport } from '@/services/assistant'

function List({ title, items }: { title: string; items: string[] }) {
  return items.length ? (
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-lime">{title}</p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ash">
          {items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </div>
    ) : null
}

export function ProgressAiCard({ period }: { period: 7 | 30 }) {
  const [report, setReport] = useState<{ period: number; data: ProgressReport } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const current = report?.period === period ? report.data : null

  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await analyzeProgress(period)
      setReport({ period, data: res.report })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-4">
      <CardHeader
        icon={<Sparkles size={16} />}
        title="Análise da IA"
        subtitle={`Leitura dos seus registros dos últimos ${period} dias`}
        action={
          <Button size="sm" variant="secondary" loading={busy} onClick={run}>
            {current ? 'Atualizar' : 'Gerar análise'}
          </Button>
        }
      />
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      {current && (
        <div className="mt-3 space-y-3">
          <p className="text-sm">{current.summary}</p>
          <List title="Destaques" items={current.highlights} />
          <List title="Pontos de atenção" items={current.attention_points} />
          <List title="Sugestões" items={current.suggestions} />
          <p className="text-[11px] text-ash">Baseado apenas em dados registrados. Fotos não são analisadas e não há estimativa de percentual de gordura.</p>
        </div>
      )}
    </Card>
  )
}
