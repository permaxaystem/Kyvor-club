import { Bell, Check, ChevronRight, Droplets, Dumbbell, Scale, ShieldAlert, Target, UtensilsCrossed } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, ButtonLink, Card, CardHeader, ErrorState, ProgressBar, SectionSpinner, StatCard } from '@/components/ui'
import { TrendChart } from '@/components/charts/TrendChart'
import { MacroSummary } from '@/components/nutrition/MacroSummary'
import { MaterialsCard } from '@/components/dashboard/MaterialsCard'
import { errorMessage, sumMacros } from '@/components/nutrition/totals'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { goalLabels, mealLabels, MEAL_ORDER } from '@/lib/labels'
import { getDashboardHealth, getMealTimes } from '@/services/dashboard'
import { listBodyMetrics } from '@/services/evolution'
import { addWater, getHydrationSettings, listHydrationLogs } from '@/services/hydration'
import { listNotifications, markNotificationRead } from '@/services/notifications'
import { getActivePlan, getCurrentTargets, listFoodLogs } from '@/services/nutrition'
import { listTaskLogs, listTasks, setTaskDone, autoCompleteSystemTask } from '@/services/routine'
import { getActiveWorkoutPlan } from '@/services/workouts'
import { dayOfWeek, shortDate, todayISO } from '@/utils/dates'
import { formatNumber, formatVolume, greeting } from '@/utils/format'

function nowHHMM() {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date())
}

export default function DashboardPage() {
  const { profile } = useAuth()
  const toast = useToast()
  const userId = profile?.id ?? ''
  const today = todayISO()

  const d = useAsync(async () => {
    const [health, targets, food, plan, workout, hydration, water, tasks, taskLogs, metrics, mealTimes, notifications] = await Promise.all([
      getDashboardHealth(userId),
      getCurrentTargets(userId),
      listFoodLogs(userId, today),
      getActivePlan(userId),
      getActiveWorkoutPlan(userId),
      getHydrationSettings(userId),
      listHydrationLogs(userId, today),
      listTasks(userId),
      listTaskLogs(userId, today, today),
      listBodyMetrics(userId, 60),
      getMealTimes(userId),
      listNotifications(userId, 5),
    ])
    return { health, targets, food, plan, workout, hydration, water, tasks, taskLogs, metrics, mealTimes, notifications }
  }, [userId, today])

  if (d.loading && !d.data) return <SectionSpinner />
  if (d.error || !d.data) return <ErrorState onRetry={d.reload} />
  const x = d.data
  const firstName = profile?.fullName?.split(' ')[0] ?? ''
  const consumed = sumMacros(x.food)
  const dow = dayOfWeek(today)
  const loggedMeals = new Set(x.food.map((f) => f.meal_id).filter(Boolean))
  const loggedTypes = new Set(x.food.map((f) => f.meal_type))
  const todaysMeals = (x.plan?.meals ?? []).filter((m) => m.day_of_week === dow).sort((a, b) => MEAL_ORDER.indexOf(a.meal_type) - MEAL_ORDER.indexOf(b.meal_type))
  const now = nowHHMM()
  const nextMeal = todaysMeals.find((m) => !loggedMeals.has(m.id) && !loggedTypes.has(m.meal_type) && (x.mealTimes[m.meal_type] ?? '23:59') >= now) ?? todaysMeals.find((m) => !loggedMeals.has(m.id) && !loggedTypes.has(m.meal_type))
  const session = x.workout?.workout_sessions?.find((s) => s.day_of_week === dow)
  const water = x.water.reduce((a, l) => a + l.amount_ml, 0)
  const done = new Set(x.taskLogs.map((l) => l.task_id))
  const weights = x.metrics.filter((m) => m.weight_kg != null).slice(-12)
  const currentWeight = weights.at(-1)?.weight_kg ?? x.health?.current_weight_kg ?? null
  const unread = x.notifications.filter((n) => !n.read_at)

  const quickWater = async () => {
    try {
      await addWater(userId, 250, today)
      if (water < x.hydration.daily_goal_ml && water + 250 >= x.hydration.daily_goal_ml) await autoCompleteSystemTask(userId, 'water', today)
      toast.success('+250 ml')
      await d.reload()
    } catch (err) {
      toast.error('Não foi possível registrar', errorMessage(err))
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm text-ash">{greeting()}{firstName ? `, ${firstName}` : ''}</p>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Início</h1>
      </header>

      {x.health?.requires_professional_review && (
        <Card className="flex gap-3 border-warning/40 p-4 text-sm">
          <ShieldAlert className="mt-0.5 shrink-0 text-warning" size={18} />
          <div>
            <p className="font-semibold text-warning">Recomendamos acompanhamento profissional</p>
            <p className="text-ash">{x.health.review_reasons.join(' ') || 'Seu perfil indica cuidados adicionais.'} As metas foram calculadas de forma conservadora.</p>
          </div>
        </Card>
      )}

      {unread.length > 0 && (
        <Card className="p-4">
          <CardHeader icon={<Bell size={16} />} title="Lembretes" />
          <ul className="mt-2 divide-y divide-line">
            {unread.map((n) => (
              <li key={n.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <Link to={n.url ?? '/dashboard'} className="min-w-0 flex-1" onClick={() => void markNotificationRead(n.id)}>
                  <p className="font-medium">{n.title}</p>
                  {n.body && <p className="truncate text-xs text-ash">{n.body}</p>}
                </Link>
                <Button variant="ghost" size="sm" onClick={async () => (await markNotificationRead(n.id), d.reload())}>
                  Dispensar
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Objetivo" value={x.health?.primary_goal ? (goalLabels[x.health.primary_goal] ?? '—') : '—'} icon={<Target size={18} />} />
        <StatCard label="Peso atual" value={currentWeight != null ? `${formatNumber(currentWeight, 1)} kg` : '—'} icon={<Scale size={18} />} hint={weights.at(-1) ? `em ${shortDate(weights.at(-1)!.measured_on)}` : undefined} />
        <StatCard label="Peso desejado" value={x.health?.target_weight_kg != null ? `${formatNumber(x.health.target_weight_kg, 1)} kg` : '—'} hint={currentWeight != null && x.health?.target_weight_kg != null ? `faltam ${formatNumber(Math.abs(currentWeight - x.health.target_weight_kg), 1)} kg` : undefined} />
        <StatCard label="Meta calórica" value={x.targets ? `${formatNumber(x.targets.target_kcal)} kcal` : '—'} hint={x.targets ? `restam ${formatNumber(Math.max(0, x.targets.target_kcal - consumed.kcal))} kcal` : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {x.targets ? (
          <MacroSummary title="Macros de hoje" consumed={consumed} target={{ kcal: x.targets.target_kcal, protein_g: x.targets.protein_g, carbs_g: x.targets.carbs_g, fat_g: x.targets.fat_g }} />
        ) : (
          <Card className="p-4 text-sm text-ash">Conclua a anamnese para ver suas metas. <Link to="/onboarding" className="text-lime">Completar</Link></Card>
        )}

        <div className="grid gap-4">
          <Card interactive className="p-4">
            <Link to="/nutrition" className="flex items-center gap-3">
              <UtensilsCrossed className="text-lime" size={20} />
              <div className="min-w-0 flex-1">
                <p className="text-xs uppercase tracking-wider text-ash">Próxima refeição</p>
                {nextMeal ? (
                  <>
                    <p className="truncate font-semibold">{mealLabels[nextMeal.meal_type]}: {nextMeal.name}</p>
                    <p className="text-xs text-ash">{x.mealTimes[nextMeal.meal_type] ? `${x.mealTimes[nextMeal.meal_type]} · ` : ''}{formatNumber(nextMeal.kcal)} kcal</p>
                  </>
                ) : (
                  <p className="font-semibold">{x.plan ? 'Todas as refeições registradas' : 'Gere seu cardápio'}</p>
                )}
              </div>
              <ChevronRight size={18} className="text-ash" />
            </Link>
          </Card>
          <Card interactive className="p-4">
            <Link to="/workouts" className="flex items-center gap-3">
              <Dumbbell className="text-lime" size={20} />
              <div className="min-w-0 flex-1">
                <p className="text-xs uppercase tracking-wider text-ash">Treino de hoje</p>
                <p className="truncate font-semibold">{session ? session.name : x.workout ? 'Dia de descanso' : 'Gere sua ficha de treino'}</p>
                {session?.focus && <p className="truncate text-xs text-ash">{session.focus}</p>}
              </div>
              <ChevronRight size={18} className="text-ash" />
            </Link>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <Droplets className="text-lime" size={20} />
              <div className="flex-1">
                <div className="mb-1 flex justify-between text-sm">
                  <Link to="/hydration" className="font-semibold">Hidratação</Link>
                  <span className="text-ash">{formatVolume(water)} / {formatVolume(x.hydration.daily_goal_ml)}</span>
                </div>
                <ProgressBar value={water} max={x.hydration.daily_goal_ml} label="Hidratação" tone="info" />
              </div>
              <Button size="sm" variant="secondary" onClick={quickWater}>+250 ml</Button>
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <CardHeader title="Checklist de hoje" subtitle={`${done.size} de ${x.tasks.length}`} action={<ButtonLink to="/routine" variant="ghost" size="sm">Ver rotina</ButtonLink>} />
          <ul className="mt-2 grid gap-1.5">
            {x.tasks.slice(0, 6).map((t) => {
              const isDone = done.has(t.id)
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    aria-pressed={isDone}
                    onClick={async () => {
                      try {
                        await setTaskDone(userId, t.id, today, !isDone)
                        await d.reload()
                      } catch (err) {
                        toast.error('Não foi possível atualizar', errorMessage(err))
                      }
                    }}
                    className={cn('flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm', isDone ? 'text-white' : 'text-ash hover:bg-surface-2')}
                  >
                    <span className={cn('flex h-5 w-5 items-center justify-center rounded-full border', isDone ? 'border-lime bg-lime text-graphite' : 'border-ash')}>{isDone && <Check size={12} />}</span>
                    {t.title}
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>
        <Card className="p-4">
          <CardHeader title="Evolução do peso" action={<ButtonLink to="/evolution" variant="ghost" size="sm">Detalhes</ButtonLink>} />
          {weights.length > 1 ? <TrendChart data={weights.map((m) => ({ label: shortDate(m.measured_on), value: Number(m.weight_kg) }))} unit="kg" height={180} /> : <p className="mt-3 text-sm text-ash">Registre seu peso em Evolução para acompanhar a tendência.</p>}
        </Card>
      </div>
      <MaterialsCard />
    </div>
  )
}
