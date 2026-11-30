import { useState } from 'react'
import { CalendarDays, ListChecks, Salad, UtensilsCrossed } from 'lucide-react'
import { ButtonLink, Card, EmptyState, ErrorState, PageHeader, SectionSpinner } from '@/components/ui'
import { MacroSummary } from '@/components/nutrition/MacroSummary'
import { MealCard } from '@/components/nutrition/MealCard'
import { SwapItemModal } from '@/components/nutrition/SwapItemModal'
import { errorMessage, sumMacros } from '@/components/nutrition/totals'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { MEAL_ORDER, weekdayLabels } from '@/lib/labels'
import { getActivePlan, getCurrentTargets, listFoodLogs, logPlannedMeal, swapItem, swapMeal, toggleFavoriteMeal } from '@/services/nutrition'
import type { MealItemRow } from '@/types/domain'
import { dayOfWeek, todayISO } from '@/utils/dates'

export default function NutritionPage() {
  const { profile } = useAuth()
  const toast = useToast()
  const userId = profile?.id ?? ''
  const today = todayISO()
  const [swapTarget, setSwapTarget] = useState<MealItemRow | null>(null)

  const { data, error, loading, reload } = useAsync(async () => {
    const [targets, logs, plan] = await Promise.all([getCurrentTargets(userId), listFoodLogs(userId, today), getActivePlan(userId)])
    return { targets, logs, plan }
  }, [userId, today])

  if (loading && !data) return <SectionSpinner />
  if (error || !data) return <ErrorState onRetry={reload} />

  const { targets, logs, plan } = data
  const consumed = sumMacros(logs)
  const dow = dayOfWeek(today)
  const meals = (plan?.meals ?? []).filter((m) => m.day_of_week === dow).sort((a, b) => MEAL_ORDER.indexOf(a.meal_type) - MEAL_ORDER.indexOf(b.meal_type))
  const loggedMealIds = new Set(logs.map((l) => l.meal_id).filter(Boolean))

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn()
      toast.success(ok)
      await reload()
    } catch (err) {
      toast.error('Não foi possível concluir', errorMessage(err))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nutrição"
        description={`${weekdayLabels[dow]} · metas calculadas pelo motor nutricional KYVOR`}
        actions={
          <div className="flex gap-2">
            <ButtonLink to="/nutrition/food-log" variant="outline" size="sm">
              <ListChecks size={16} /> Registro
            </ButtonLink>
            <ButtonLink to="/nutrition/weekly" variant="secondary" size="sm">
              <CalendarDays size={16} /> Semana
            </ButtonLink>
          </div>
        }
      />

      {targets ? (
        <MacroSummary title="Hoje" consumed={consumed} target={{ kcal: targets.target_kcal, protein_g: targets.protein_g, carbs_g: targets.carbs_g, fat_g: targets.fat_g }} />
      ) : (
        <EmptyState icon={<Salad />} title="Metas ainda não calculadas" description="Conclua a anamnese para calcularmos suas calorias e macronutrientes." action={<ButtonLink to="/onboarding">Completar anamnese</ButtonLink>} />
      )}

      {targets && targets.warnings.length > 0 && (
        <Card className="border-warning/40 p-4 text-sm text-ash">
          <p className="mb-1 font-semibold text-warning">Atenção</p>
          <ul className="list-disc space-y-1 pl-5">
            {targets.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Card>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Cardápio de hoje</h2>
        {!plan ? (
          <EmptyState
            icon={<UtensilsCrossed />}
            title="Nenhum cardápio ativo"
            description="Gere o cardápio da semana a partir das suas metas, preferências e restrições."
            action={<ButtonLink to="/nutrition/weekly">Gerar cardápio</ButtonLink>}
          />
        ) : meals.length === 0 ? (
          <EmptyState icon={<UtensilsCrossed />} title="Sem refeições para hoje" description="O cardápio ativo não tem refeições planejadas para este dia." />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {meals.map((meal) => (
              <MealCard
                key={meal.id}
                meal={meal}
                logged={loggedMealIds.has(meal.id)}
                onLog={() => act(() => logPlannedMeal(userId, meal, today), 'Refeição registrada')}
                onSwap={(disliked) => act(() => swapMeal(meal.id, { disliked }), disliked ? 'Anotamos que você não gostou. Nova opção gerada.' : 'Nova opção gerada')}
                onFavorite={() => act(() => toggleFavoriteMeal(meal), meal.is_favorite ? 'Removida dos favoritos' : 'Adicionada aos favoritos')}
                onSwapItem={setSwapTarget}
              />
            ))}
          </div>
        )}
        {plan && !plan.professional_reviewed_at && (
          <p className="text-xs text-ash">Este cardápio é uma sugestão automatizada e não substitui a orientação de um nutricionista.</p>
        )}
      </section>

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
