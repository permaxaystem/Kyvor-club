import { useState } from 'react'
import { Cpu } from 'lucide-react'
import { Badge, Button, Card, CardHeader, Checkbox, DataTable, ErrorState, Input, PageHeader, SectionSpinner, Select, Textarea } from '@/components/ui'
import { errorMessage } from '@/components/nutrition/totals'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { listAiUsage, listSettings, saveSetting } from '@/services/admin'
import { formatDate, formatNumber } from '@/utils/format'

const MODELS = [
  { value: 'claude-opus-5-5', label: 'Claude Opus 5.5 (mais capaz)' },
  { value: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (equilíbrio custo/qualidade)' },
  { value: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (mais econômico)' },
]

export default function AdminAIPage() {
  const { profile } = useAuth()
  const toast = useToast()
  const settings = useAsync(listSettings, [])
  const usage = useAsync(listAiUsage, [])
  const [draft, setDraft] = useState<Record<string, unknown> | null>(null)
  const [pricing, setPricing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (settings.loading && !settings.data) return <SectionSpinner />
  if (settings.error || !settings.data) return <ErrorState onRetry={settings.reload} />
  const map = Object.fromEntries(settings.data.map((s) => [s.key, s.value]))
  const v = { ...map, ...(draft ?? {}) }
  const set = (k: string, val: unknown) => setDraft((d) => ({ ...(d ?? {}), [k]: val }))
  const pricingText = pricing ?? JSON.stringify(map['ai.pricing_usd_per_mtok'] ?? {}, null, 2)

  const save = async () => {
    setBusy(true)
    try {
      let parsedPricing: unknown
      try {
        parsedPricing = JSON.parse(pricingText)
        if (!parsedPricing || typeof parsedPricing !== 'object') throw new Error()
      } catch {
        throw new Error('Tabela de preços: JSON inválido.')
      }
      const budget = Number(v['ai.global_daily_budget_usd'])
      if (!Number.isFinite(budget) || budget < 0) throw new Error('Teto diário inválido.')
      const maxChars = Number(v['ai.max_message_chars'])
      if (!Number.isInteger(maxChars) || maxChars < 200 || maxChars > 2000) throw new Error('Tamanho de mensagem deve estar entre 200 e 2000.')
      const entries: [string, unknown][] = [
        ['ai.enabled', Boolean(v['ai.enabled'])],
        ['ai.model_default', v['ai.model_default']],
        ['ai.model_assistant', v['ai.model_assistant']],
        ['ai.model_vision', v['ai.model_vision']],
        ['ai.global_daily_budget_usd', budget],
        ['ai.max_message_chars', maxChars],
        ['ai.pricing_usd_per_mtok', parsedPricing],
      ]
      for (const [k, val] of entries) await saveSetting(k, val, profile!.id)
      toast.success('Configurações de IA salvas')
      setDraft(null)
      setPricing(null)
      await settings.reload()
    } catch (err) {
      toast.error('Não foi possível salvar', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Inteligência artificial" description="Modelos, limites de custo e auditoria de uso da Claude API. Limites por plano ficam em Assinaturas → Planos." />
      <Card className="p-4">
        <CardHeader icon={<Cpu size={16} />} title="Configuração" />
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Checkbox id="ai-enabled" label="Recursos de IA ligados (desligar bloqueia todas as chamadas imediatamente)" checked={Boolean(v['ai.enabled'])} onChange={(e) => set('ai.enabled', e.target.checked)} />
          </div>
          <Select id="ai-model" label="Modelo para cardápios, treinos e relatórios" value={String(v['ai.model_default'] ?? '')} onChange={(e) => set('ai.model_default', e.target.value)} options={MODELS} />
          <Select id="ai-assistant" label="Modelo do assistente (chat)" value={String(v['ai.model_assistant'] ?? '')} onChange={(e) => set('ai.model_assistant', e.target.value)} options={MODELS} />
          <Select id="ai-vision" label="Modelo para fotos de refeição" value={String(v['ai.model_vision'] ?? '')} onChange={(e) => set('ai.model_vision', e.target.value)} options={MODELS} />
          <Input id="ai-budget" label="Teto diário de custo (US$)" inputMode="decimal" value={String(v['ai.global_daily_budget_usd'] ?? '')} onChange={(e) => set('ai.global_daily_budget_usd', e.target.value)} />
          <Input id="ai-chars" label="Tamanho máximo da mensagem (caracteres)" inputMode="numeric" value={String(v['ai.max_message_chars'] ?? '')} onChange={(e) => set('ai.max_message_chars', e.target.value)} />
          <Textarea id="ai-pricing" label="Preços por milhão de tokens (USD)" rows={7} className="font-mono text-xs" value={pricingText} onChange={(e) => setPricing(e.target.value)} hint="Usado para calcular o custo registrado em cada chamada." />
        </div>
        <Button className="mt-3" loading={busy} onClick={save} disabled={!draft && pricing == null}>
          Salvar configurações
        </Button>
      </Card>

      <Card className="p-4">
        <CardHeader title="Últimas chamadas" subtitle="Tokens, custo, latência e erros (sem conteúdo das conversas)." />
        <div className="mt-3">
          {usage.loading && !usage.data ? <SectionSpinner /> : usage.error ? <ErrorState onRetry={usage.reload} /> : (
            <DataTable
              caption="Uso de IA"
              rows={usage.data ?? []}
              rowKey={(u) => u.id}
              empty={<p className="text-sm text-ash">Nenhuma chamada registrada.</p>}
              columns={[
                { key: 'when', header: 'Quando', cell: (u) => formatDate(u.created_at, { dateStyle: 'short', timeStyle: 'short' }) },
                { key: 'feature', header: 'Recurso', cell: (u) => u.feature },
                { key: 'model', header: 'Modelo', cell: (u) => <span className="text-xs">{u.model}</span> },
                { key: 'status', header: 'Status', cell: (u) => <Badge tone={u.status === 'success' ? 'lime' : u.status === 'limited' ? 'warning' : 'danger'}>{u.status}{u.error_code ? ` · ${u.error_code}` : ''}</Badge> },
                { key: 'tokens', header: 'Tokens (ent./saída)', cell: (u) => `${formatNumber(u.input_tokens)} / ${formatNumber(u.output_tokens)}` },
                { key: 'cost', header: 'Custo', cell: (u) => `US$ ${Number(u.cost_usd).toFixed(4)}` },
                { key: 'lat', header: 'Latência', cell: (u) => (u.latency_ms ? `${(u.latency_ms / 1000).toFixed(1)} s` : '—') },
              ]}
            />
          )}
        </div>
      </Card>
    </div>
  )
}
