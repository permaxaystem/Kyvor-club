import { useMemo, useState } from 'react'
import { BadgeCheck, CheckCircle2, ShoppingCart, Sparkles, UtensilsCrossed } from 'lucide-react'
import { Badge, Button, Card, EmptyState, ErrorState, Input, Modal, PageHeader, SectionSpinner } from '@/components/ui'
import { MealCard } from '@/components/nutrition/MealCard'
import { SwapItemModal } from '@/components/nutrition/SwapItemModal'
import { errorMessage, sumMacros } from '@/components/nutrition/totals'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { MEAL_ORDER, mealLabels, weekdayLabels, weekdayShort } from '@/lib/labels'
import { activatePlan, generateWeek, getPlan, listPlans, markPlanReviewed, swapItem, swapMeal, toggleFavoriteMeal } from '@/services/nutrition'
import type { MealItemRow, MealPlanRow } from '@/types/domain'
import { dayOfWeek, shortDate, todayISO } from '@/utils/dates'
import { formatDate, formatNumber } from '@/utils/format'
import { buildShoppingList } from '@engine/shopping.ts'

const statusLabel: Record<MealPlanRow['status'], { label: string; tone: 'lime' | 'warning' | 'neutral' }> = {
  active: { label: 'Ativo', tone: 'lime' },
  draft: { label: 'Rascunho', tone: 'warning' },
  archived: { label: 'Arquivado', tone: 'neutral' },
}

export default function WeeklyMenuPage() {
  const { profile } = useAuth()
  const toast = useToast()
  const userId = profile?.id ?? ''
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [day, setDay] = useState(dayOfWeek(todayISO()))
  const [view, setView] = useState<'day' | 'week'>('day')
  const [generating, setGenerating] = useState(false)
  const [activating, setActivating] = useState(false)
  const [shoppingOpen, setShoppingOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [reviewer, setReviewer] = useState('')
  const [swapTarget, setSwapTarget] = useState<MealItemRow | null>(null)

  const plans = useAsync(() => listPlans(userId), [userId])
  const currentId = selectedId ?? plans.data?.find((p) => p.status === 'active')?.id ?? plans.data?.[0]?.id ?? null
  const plan = useAsync(() => (currentId ? getPlan(currentId) : Promise.resolve(null)), [currentId])

  const meals = useMemo(
    () => (plan.data?.meals ?? []).slice().sort((a, b) => a.day_of_week - b.day_of_week || MEAL_ORDER.indexOf(a.meal_type) - MEAL_ORDER.indexOf(b.meal_type)),
    [plan.data],
  )
  const shopping = useMemo(() => buildShoppingList(meals.flatMap((m) => m.meal_items ?? [])), [meals])

  const refresh = async () => {
    await Promise.all([plans.reload(), plan.reload()])
  }
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn()
      toast.success(ok)
      await plan.reload()
    } catch (err) {
      toast.error('Não foi possível concluir', errorMessage(err))
    }
  }

  const onGenerate = async () => {
    setGenerating(true)
    try {
      const res = await generateWeek()
      toast.success('Cardápio gerado', res.skipped_meals > 0 ? `${res.skipped_meals} refeição(ões) não puderam ser montadas com segurança e ficaram de fora.` : 'Revise e ative quando estiver pronto.')
      setSelectedId(res.plan_id)
      await refresh()
    } catch (err) {
      toast.error('Não foi possível gerar o cardápio', errorMessage(err))
    } finally {
      setGenerating(false)
    }
  }

  const onActivate = async () => {
    if (!plan.data) return
    setActivating(true)
    try {
      await activatePlan(plan.data.id)
      toast.success('Cardápio ativado')
      await refresh()
    } catch (err) {
      toast.error('Não foi possível ativar', errorMessage(err))
    } finally {
      setActivating(false)
    }
  }

  if (plans.loading && !plans.data) return <SectionSpinner />
  if (plans.error) return <ErrorState onRetry={plans.reload} />

  const header = (
    <PageHeader
      title="Cardápio semanal"
      description="Gerado a partir das suas metas, preferências e restrições, usando apenas alimentos da biblioteca nutricional."
      actions={
        <Button onClick={onGenerate} loading={generating} leftIcon={<Sparkles size={16} />}>
          {generating ? 'Gerando…' : 'Gerar nova semana'}
        </Button>
      }
    />
  )

  if (!plans.data?.length) {
    return (
      <div className="space-y-6">
        {header}
        <EmptyState icon={<UtensilsCrossed />} title="Você ainda não tem cardápios" description="A geração leva cerca de um minuto e cria 7 dias de refeições." action={<Button onClick={onGenerate} loading={generating}>Gerar meu primeiro cardápio</Button>} />
      </div>
    )
  }

  const p = plan.data
  const dayMeals = meals.filter((m) => m.day_of_week === day)
  const dayTotals = sumMacros(dayMeals)

  return (
    <div className="space-y-6">
      {header}

      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="plan-select" className="text-sm text-ash">
          Cardápio:
        </label>
        <select
          id="plan-select"
          value={currentId ?? ''}
          onChange={(e) => setSelectedId(e.target.value)}
          className="h-10 rounded-xl border border-line bg-surface px-3 text-sm text-white"
        >
          {plans.data.map((pl) => (
            <option key={pl.id} value={pl.id}>
              Semana de {formatDate(pl.week_start)} · {statusLabel[pl.status].label}
            </option>
          ))}
        </select>
      </div>

      {plan.loading && !p ? (
        <SectionSpinner />
      ) : plan.error || !p ? (
        <ErrorState onRetry={plan.reload} />
      ) : (
        <>
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge tone={statusLabel[p.status].tone}>{statusLabel[p.status].label}</Badge>
              <span className="text-ash">Meta diária: {formatNumber(p.targets.kcal)} kcal · P {formatNumber(p.targets.protein_g)} g · C {formatNumber(p.targets.carbs_g)} g · G {formatNumber(p.targets.fat_g)} g</span>
              {p.professional_reviewed_at && (
                <Badge tone="lime">
                  <BadgeCheck size={14} /> Revisado por {p.professional_reviewer}
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" leftIcon={<ShoppingCart size={16} />} onClick={() => setShoppingOpen(true)}>
                Lista de compras
              </Button>
              {!p.professional_reviewed_at && (
                <Button variant="ghost" size="sm" onClick={() => setReviewOpen(true)}>
                  Marcar revisão profissional
                </Button>
              )}
              {p.status === 'draft' && (
                <Button size="sm" loading={activating} leftIcon={<CheckCircle2 size={16} />} onClick={onActivate}>
                  Ativar cardápio
                </Button>
              )}
            </div>
          </Card>

          <div className="flex items-center justify-between gap-3">
            <div role="tablist" aria-label="Dia da semana" className="flex gap-1 overflow-x-auto">
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <button
                  key={d}
                  role="tab"
                  type="button"
                  aria-selected={view === 'day' && day === d}
                  onClick={() => {
                    setView('day')
                    setDay(d)
                  }}
                  className={cn('h-9 shrink-0 rounded-xl px-3 text-sm font-medium', view === 'day' && day === d ? 'bg-lime text-graphite' : 'bg-surface text-ash hover:text-white')}
                >
                  {weekdayShort[d]}
                </button>
              ))}
            </div>
            <Button variant={view === 'week' ? 'secondary' : 'ghost'} size="sm" onClick={() => setView(view === 'week' ? 'day' : 'week')}>
              {view === 'week' ? 'Ver por dia' : 'Ver semana'}
            </Button>
          </div>

          {view === 'day' ? (
            <section className="space-y-3">
              <p className="text-sm text-ash">
                {weekdayLabels[day]} · {formatNumber(dayTotals.kcal)} kcal · P {formatNumber(dayTotals.protein_g)} g · C {formatNumber(dayTotals.carbs_g)} g · G {formatNumber(dayTotals.fat_g)} g
              </p>
              {dayMeals.length === 0 ? (
                <EmptyState title="Sem refeições neste dia" />
              ) : (
                <div className="grid gap-3 lg:grid-cols-2">
                  {dayMeals.map((meal) => (
                    <MealCard
                      key={meal.id}
                      meal={meal}
                      onSwap={(disliked) => act(() => swapMeal(meal.id, { disliked }), 'Nova opção gerada')}
                      onFavorite={() => act(() => toggleFavoriteMeal(meal), meal.is_favorite ? 'Removida dos favoritos' : 'Adicionada aos favoritos')}
                      onSwapItem={setSwapTarget}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-ash">
                  <tr>
                    <th className="p-2">Dia</th>
                    {MEAL_ORDER.filter((mt) => meals.some((m) => m.meal_type === mt)).map((mt) => (
                      <th key={mt} className="p-2">
                        {mealLabels[mt]}
                      </th>
                    ))}
                    <th className="p-2 text-right">kcal</th>
                  </tr>
                </thead>
                <tbody>
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => {
                    const ms = meals.filter((m) => m.day_of_week === d)
                    return (
                      <tr key={d} className="border-t border-line align-top">
                        <td className="p-2 font-medium">{weekdayShort[d]}</td>
                        {MEAL_ORDER.filter((mt) => meals.some((m) => m.meal_type === mt)).map((mt) => (
                          <td key={mt} className="p-2 text-ash">
                            {ms.find((m) => m.meal_type === mt)?.name ?? '—'}
                          </td>
                        ))}
                        <td className="p-2 text-right">{formatNumber(sumMacros(ms).kcal)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-ash">Sugestão automatizada com base em tabelas oficiais de composição de alimentos. Não substitui a orientação de um nutricionista.</p>
        </>
      )}

      <Modal open={shoppingOpen} onClose={() => setShoppingOpen(false)} title="Lista de compras da semana">
        {shopping.length === 0 ? (
          <p className="text-sm text-ash">Sem itens.</p>
        ) : (
          <ShoppingList items={shopping} weekStart={p?.week_start} />
        )}
      </Modal>

      <Modal
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Revisão profissional"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReviewOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={reviewer.trim().length < 3}
              onClick={async () => {
                if (!p) return
                await act(() => markPlanReviewed(p.id, reviewer), 'Revisão registrada')
                setReviewOpen(false)
                setReviewer('')
              }}
            >
              Registrar
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-ash">Se um nutricionista revisou este cardápio, registre o nome e o registro profissional (CRN). Isso fica visível no seu histórico.</p>
        <Input id="reviewer" label="Nutricionista e CRN" placeholder="Ex.: Ana Souza — CRN-3 12345" value={reviewer} onChange={(e) => setReviewer(e.target.value)} maxLength={120} />
      </Modal>

      <SwapItemModal
        item={swapTarget}
        onClose={() => setSwapTarget(null)}
        onConfirm={async (item, food) => {
          await act(() => swapItem(item.id, food.id), `${item.name} trocado por ${food.name}`)
          setSwapTarget(null)
        }}
      />
    </div>
  )
}

function ShoppingList({ items, weekStart }: { items: ReturnType<typeof buildShoppingList>; weekStart?: string }) {
  const toast = useToast()
  const groups = items.reduce<Record<string, typeof items>>((acc, it) => {
    ;(acc[it.category] ??= []).push(it)
    return acc
  }, {})
  const asText = () =>
    [`Lista de compras KYVOR${weekStart ? ` — semana de ${shortDate(weekStart)}` : ''}`, ...Object.entries(groups).flatMap(([cat, its]) => [`\n${cat}`, ...its.map((i) => `- ${i.name}: ${formatQty(i)}`)])].join('\n')
  return (
    <div className="space-y-4">
      {Object.entries(groups).map(([cat, its]) => (
        <div key={cat}>
          <p className="mb-1 text-xs font-medium uppercase tracking-wider text-lime">{cat}</p>
          <ul className="divide-y divide-line">
            {its.map((i) => (
              <li key={i.name} className="flex justify-between py-1.5 text-sm">
                <span>{i.name}</span>
                <span className="text-ash">{formatQty(i)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={async () => {
          try {
            await navigator.clipboard.writeText(asText())
            toast.success('Lista copiada')
          } catch {
            toast.error('Não foi possível copiar', 'Seu navegador bloqueou a área de transferência.')
          }
        }}>
        Copiar lista
      </Button>
    </div>
  )
}

function formatQty(i: ReturnType<typeof buildShoppingList>[number]) {
  const g = i.totalG >= 1000 ? `${formatNumber(i.totalG / 1000, 2)} kg` : `${formatNumber(i.totalG)} g`
  return i.units != null && i.unitLabel ? `${formatNumber(i.units, 1)} ${i.unitLabel} (${g})` : g
}
