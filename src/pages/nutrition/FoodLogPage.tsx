import { useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { Button, Card, CardHeader, EmptyState, ErrorState, Input, Modal, PageHeader, SectionSpinner, Select } from '@/components/ui'
import { TrendChart } from '@/components/charts/TrendChart'
import { FoodSearch } from '@/components/nutrition/FoodSearch'
import { PhotoEstimate } from '@/components/nutrition/PhotoEstimate'
import { MacroSummary } from '@/components/nutrition/MacroSummary'
import { errorMessage, sumMacros } from '@/components/nutrition/totals'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { FOOD_DB_CATEGORIES, MEAL_ORDER, mealLabels, weekdayLabels } from '@/lib/labels'
import { addCustomFood, addFoodLogs, deleteFoodLog, getCurrentTargets, listFoodLogs, logFromFood } from '@/services/nutrition'
import type { MealType } from '@/types/domain'
import { addDays, dayOfWeek, lastNDays, shortDate, todayISO } from '@/utils/dates'
import { formatNumber } from '@/utils/format'

type AddMode = 'library' | 'photo' | 'manual' | 'custom'
const emptyManual = { name: '', grams: '100', kcal: '', protein: '', carbs: '', fat: '' }

function num(v: string): number | null {
  if (v.trim() === '') return null
  const n = Number(v.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : null
}

export default function FoodLogPage() {
  const { profile } = useAuth()
  const toast = useToast()
  const userId = profile?.id ?? ''
  const today = todayISO()
  const [date, setDate] = useState(today)
  const [addOpen, setAddOpen] = useState(false)
  const [mealType, setMealType] = useState<MealType>('lunch')
  const [mode, setMode] = useState<AddMode>('library')
  const [manual, setManual] = useState(emptyManual)
  const [category, setCategory] = useState<string>(FOOD_DB_CATEGORIES[0])
  const [saving, setSaving] = useState(false)

  const day = useAsync(async () => {
    const [logs, targets] = await Promise.all([listFoodLogs(userId, date), getCurrentTargets(userId)])
    return { logs, targets }
  }, [userId, date])
  const week = useAsync(() => listFoodLogs(userId, addDays(today, -6), today), [userId, today])

  const reloadAll = async () => {
    await Promise.all([day.reload(), week.reload()])
  }

  const openAdd = (mt: MealType) => {
    setMealType(mt)
    setMode('library')
    setManual(emptyManual)
    setAddOpen(true)
  }

  const saveLogs = async (fn: () => Promise<void>, ok: string) => {
    setSaving(true)
    try {
      await fn()
      toast.success(ok)
      setAddOpen(false)
      await reloadAll()
    } catch (err) {
      toast.error('Não foi possível registrar', errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const manualValues = {
    grams: num(manual.grams),
    kcal: num(manual.kcal),
    protein: num(manual.protein),
    carbs: num(manual.carbs),
    fat: num(manual.fat),
  }
  const manualValid = manual.name.trim().length >= 2 && manualValues.grams !== null && manualValues.grams > 0 && manualValues.kcal !== null && manualValues.protein !== null && manualValues.carbs !== null && manualValues.fat !== null

  const submitManual = () => {
    if (!manualValid) return
    const grams = manualValues.grams as number
    if (mode === 'manual') {
      return saveLogs(
        () =>
          addFoodLogs(userId, [
            { log_date: date, meal_type: mealType, food_id: null, meal_id: null, name: manual.name.trim(), quantity_g: grams, kcal: manualValues.kcal as number, protein_g: manualValues.protein as number, carbs_g: manualValues.carbs as number, fat_g: manualValues.fat as number, source: 'manual' },
          ]),
        'Refeição registrada',
      )
    }
    // Alimento personalizado: valores informados por 100 g, depois registra a quantidade consumida.
    return saveLogs(async () => {
      const food = await addCustomFood(userId, { name: manual.name.trim(), category, kcal: manualValues.kcal as number, protein_g: manualValues.protein as number, carbs_g: manualValues.carbs as number, fat_g: manualValues.fat as number })
      await addFoodLogs(userId, [logFromFood(food, grams, mealType, date)])
    }, 'Alimento criado e registrado')
  }

  const remove = async (id: string) => {
    try {
      await deleteFoodLog(id)
      toast.success('Registro removido')
      await reloadAll()
    } catch (err) {
      toast.error('Não foi possível remover', errorMessage(err))
    }
  }

  const chartData = lastNDays(7, today).map((d) => ({ label: shortDate(d), value: Math.round(sumMacros((week.data ?? []).filter((l) => l.log_date === d)).kcal) }))

  return (
    <div className="space-y-6">
      <PageHeader title="Registro alimentar" description="Registre o que você comeu, incluindo refeições fora do plano." />

      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="icon" aria-label="Dia anterior" onClick={() => setDate(addDays(date, -1))}>
          <ChevronLeft size={18} />
        </Button>
        <div className="text-center">
          <p className="font-semibold">{date === today ? 'Hoje' : weekdayLabels[dayOfWeek(date)]}</p>
          <p className="text-xs text-ash">{shortDate(date)}</p>
        </div>
        <Button variant="ghost" size="icon" aria-label="Próximo dia" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>
          <ChevronRight size={18} />
        </Button>
      </div>

      {day.loading && !day.data ? (
        <SectionSpinner />
      ) : day.error || !day.data ? (
        <ErrorState onRetry={day.reload} />
      ) : (
        <>
          {day.data.targets && (
            <MacroSummary
              title="Consumido no dia"
              consumed={sumMacros(day.data.logs)}
              target={{ kcal: day.data.targets.target_kcal, protein_g: day.data.targets.protein_g, carbs_g: day.data.targets.carbs_g, fat_g: day.data.targets.fat_g }}
            />
          )}
          <div className="grid gap-3 lg:grid-cols-2">
            {MEAL_ORDER.map((mt) => {
              const items = day.data!.logs.filter((l) => l.meal_type === mt)
              const t = sumMacros(items)
              return (
                <Card key={mt} className="p-4">
                  <CardHeader
                    title={mealLabels[mt]}
                    subtitle={items.length ? `${formatNumber(t.kcal)} kcal · P ${formatNumber(t.protein_g)} g` : 'Nada registrado'}
                    action={
                      <Button variant="secondary" size="sm" leftIcon={<Plus size={14} />} onClick={() => openAdd(mt)} aria-label={`Adicionar em ${mealLabels[mt]}`}>
                        Adicionar
                      </Button>
                    }
                  />
                  {items.length > 0 && (
                    <ul className="mt-3 divide-y divide-line">
                      {items.map((l) => (
                        <li key={l.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                          <div className="min-w-0">
                            <p className="truncate">{l.name}</p>
                            <p className="text-xs text-ash">
                              {formatNumber(l.quantity_g)} g · {formatNumber(l.kcal)} kcal · {l.source === 'plan' ? 'do cardápio' : l.source === 'photo' ? 'por foto' : l.source === 'manual' ? 'manual' : 'biblioteca'}
                            </p>
                          </div>
                          <Button variant="ghost" size="icon" aria-label={`Remover ${l.name}`} onClick={() => remove(l.id)}>
                            <Trash2 size={16} />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              )
            })}
          </div>
        </>
      )}

      <Card className="p-4">
        <CardHeader title="Últimos 7 dias" subtitle="Calorias registradas por dia" />
        {week.error ? <ErrorState onRetry={week.reload} /> : (week.data ?? []).length === 0 ? <EmptyState title="Sem registros na semana" /> : <TrendChart data={chartData} unit="kcal" height={200} />}
      </Card>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={`Adicionar em ${mealLabels[mealType]}`}>
        <div role="tablist" className="mb-4 grid grid-cols-4 gap-1 rounded-xl bg-surface-2 p-1 text-sm">
          {(
            [
              ['library', 'Biblioteca'],
              ['photo', 'Foto'],
              ['manual', 'Fora do plano'],
              ['custom', 'Novo alimento'],
            ] as const
          ).map(([m, label]) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={cn('h-9 rounded-lg font-medium', mode === m ? 'bg-lime text-graphite' : 'text-ash hover:text-white')}>
              {label}
            </button>
          ))}
        </div>
        {mode === 'library' ? (
          <FoodSearch actionLabel="Registrar" onPick={(food, grams) => saveLogs(() => addFoodLogs(userId, [logFromFood(food, grams, mealType, date)]), `${food.name} registrado`)} />
        ) : mode === 'photo' ? (
          <PhotoEstimate
            userId={userId}
            onConfirm={(items) => saveLogs(() => addFoodLogs(userId, items.map(({ food, grams }) => ({ ...logFromFood(food, grams, mealType, date), source: 'photo' as const }))), 'Refeição registrada a partir da foto')}
          />
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              void submitManual()
            }}
          >
            <p className="text-xs text-ash">
              {mode === 'manual'
                ? 'Para refeições fora do plano: informe os valores totais do que você comeu (rótulo, restaurante ou estimativa).'
                : 'Cadastre um alimento só seu com os valores do rótulo por 100 g. Depois informe quanto você comeu.'}
            </p>
            <Input id="m-name" label="Nome" value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} maxLength={120} required />
            {mode === 'custom' && <Select id="m-cat" label="Categoria" value={category} onChange={(e) => setCategory(e.target.value)} options={FOOD_DB_CATEGORIES.map((c) => ({ value: c, label: c }))} />}
            <Input id="m-grams" label="Quantidade consumida (g)" inputMode="decimal" value={manual.grams} onChange={(e) => setManual({ ...manual, grams: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input id="m-kcal" label={mode === 'custom' ? 'kcal / 100 g' : 'kcal'} inputMode="decimal" value={manual.kcal} onChange={(e) => setManual({ ...manual, kcal: e.target.value })} />
              <Input id="m-prot" label="Proteína (g)" inputMode="decimal" value={manual.protein} onChange={(e) => setManual({ ...manual, protein: e.target.value })} />
              <Input id="m-carb" label="Carboidratos (g)" inputMode="decimal" value={manual.carbs} onChange={(e) => setManual({ ...manual, carbs: e.target.value })} />
              <Input id="m-fat" label="Gorduras (g)" inputMode="decimal" value={manual.fat} onChange={(e) => setManual({ ...manual, fat: e.target.value })} />
            </div>
            <Button type="submit" className="w-full" disabled={!manualValid} loading={saving}>
              {mode === 'manual' ? 'Registrar refeição' : 'Criar e registrar'}
            </Button>
          </form>
        )}
      </Modal>
    </div>
  )
}
