import { useState } from 'react'
import { Camera, Info } from 'lucide-react'
import { Badge, Button, Input } from '@/components/ui'
import { analyzeMealPhoto, type PhotoEstimateItem } from '@/services/assistant'
import { scaleFood } from '@engine/nutrition.ts'
import type { FoodRow } from '@/types/domain'
import { formatNumber } from '@/utils/format'
import { errorMessage } from './totals'

type Row = PhotoEstimateItem & { include: boolean; grams: string; foodId: string | null }

/** Fluxo de foto: enviar → revisar itens/porções/alimento da tabela → confirmar. Nada é salvo sem confirmação. */
export function PhotoEstimate({ userId, onConfirm }: { userId: string; onConfirm: (items: { food: FoodRow; grams: number }[]) => Promise<void> }) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [meta, setMeta] = useState<{ notes: string; disclaimer: string } | null>(null)
  const [busy, setBusy] = useState<'analyze' | 'save' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const analyze = async (file: File) => {
    setBusy('analyze')
    setError(null)
    try {
      const res = await analyzeMealPhoto(userId, file)
      setRows(res.items.map((it) => ({ ...it, include: !!it.selected_food_id && !it.restriction_warning, grams: String(it.estimated_grams), foodId: it.selected_food_id })))
      setMeta({ notes: res.notes, disclaimer: res.disclaimer })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const resolved = (rows ?? [])
    .filter((r) => r.include && r.foodId)
    .map((r) => {
      const c = r.candidates.find((x) => x.id === r.foodId)!
      const food = { ...c, category: '', reference_amount_g: 100 } as unknown as FoodRow
      return { food, grams: Number(r.grams.replace(',', '.')) }
    })
    .filter((x) => Number.isFinite(x.grams) && x.grams > 0 && x.grams <= 1500)
  const total = resolved.reduce((a, x) => a + scaleFood(x.food, x.grams).kcal, 0)
  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs!.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  if (!rows) {
    return (
      <div className="space-y-3">
        <p className="text-xs text-ash">Fotografe o prato de cima, com boa luz. A IA identifica os alimentos e estima as porções; os valores nutricionais vêm da tabela oficial. Você revisa tudo antes de registrar.</p>
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-line p-6 text-sm text-ash hover:border-lime/60">
          <Camera className="text-lime" />
          {busy === 'analyze' ? 'Analisando…' : 'Tirar ou escolher foto'}
          <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" disabled={busy === 'analyze'} aria-label="Foto da refeição" onChange={(e) => e.target.files?.[0] && analyze(e.target.files[0])} />
        </label>
        {error && <p className="text-sm text-danger">{error}</p>}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {meta && (
        <p className="flex gap-2 rounded-xl bg-surface-2 p-3 text-xs text-ash">
          <Info size={14} className="mt-0.5 shrink-0 text-lime" /> {meta.disclaimer}
        </p>
      )}
      {rows.length === 0 ? (
        <p className="text-sm text-ash">{meta?.notes}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r, i) => (
            <li key={i} className="rounded-xl border border-line p-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={r.include} onChange={(e) => update(i, { include: e.target.checked })} />
                {r.name}
                <Badge tone={r.confidence === 'alta' ? 'lime' : r.confidence === 'media' ? 'info' : 'warning'}>confiança {r.confidence}</Badge>
              </label>
              {r.restriction_warning && <p className="mt-1 text-xs text-warning">{r.restriction_warning}</p>}
              {r.candidates.length === 0 ? (
                <p className="mt-1 text-xs text-ash">Não encontramos este alimento na tabela. Use a aba Biblioteca ou Fora do plano.</p>
              ) : (
                <div className="mt-2 grid grid-cols-[1fr_6rem] gap-2">
                  <select aria-label={`Alimento da tabela para ${r.name}`} value={r.foodId ?? ''} onChange={(e) => update(i, { foodId: e.target.value })} className="h-10 rounded-lg border border-line bg-surface-2 px-2 text-sm">
                    {r.candidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({formatNumber(c.kcal)} kcal/100 g)
                      </option>
                    ))}
                  </select>
                  <Input id={`ph-g-${i}`} aria-label={`Gramas de ${r.name}`} inputMode="numeric" value={r.grams} onChange={(e) => update(i, { grams: e.target.value })} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => (setRows(null), setMeta(null))}>
          Outra foto
        </Button>
        <Button
          disabled={resolved.length === 0}
          loading={busy === 'save'}
          onClick={async () => {
            setBusy('save')
            try {
              await onConfirm(resolved)
            } finally {
              setBusy(null)
            }
          }}
        >
          Confirmar {resolved.length ? `(${formatNumber(total)} kcal)` : ''}
        </Button>
      </div>
    </div>
  )
}
