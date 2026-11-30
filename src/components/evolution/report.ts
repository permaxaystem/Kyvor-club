import type { BodyMetricRow, FoodLogRow, HydrationLogRow, WorkoutLogRow } from '@/types/domain'
import { addDays } from '@/utils/dates'

export interface PeriodReport {
  from: string
  to: string
  weightStart: number | null
  weightEnd: number | null
  weightDelta: number | null
  waistDelta: number | null
  avgKcal: number | null
  loggedDays: number
  workouts: number
  avgWaterMl: number | null
}

/** Relatório objetivo do período, só com dados registrados pelo usuário (sem estimativas). */
export function buildReport(
  days: number,
  today: string,
  data: { metrics: BodyMetricRow[]; food: FoodLogRow[]; water: HydrationLogRow[]; workouts: WorkoutLogRow[] },
): PeriodReport {
  const from = addDays(today, -(days - 1))
  const inRange = (d: string) => d >= from && d <= today
  const m = data.metrics.filter((x) => inRange(x.measured_on))
  const weights = m.filter((x) => x.weight_kg != null)
  const waists = m.filter((x) => x.waist_cm != null)
  const first = weights[0]?.weight_kg ?? null
  const last = weights.at(-1)?.weight_kg ?? null
  const kcalByDay = new Map<string, number>()
  for (const f of data.food.filter((x) => inRange(x.log_date))) kcalByDay.set(f.log_date, (kcalByDay.get(f.log_date) ?? 0) + Number(f.kcal))
  const waterByDay = new Map<string, number>()
  for (const w of data.water.filter((x) => inRange(x.log_date))) waterByDay.set(w.log_date, (waterByDay.get(w.log_date) ?? 0) + w.amount_ml)
  const avg = (vals: number[]) => (vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null)
  return {
    from,
    to: today,
    weightStart: first,
    weightEnd: last,
    weightDelta: first != null && last != null && weights.length > 1 ? Math.round((last - first) * 10) / 10 : null,
    waistDelta: waists.length > 1 ? Math.round((waists.at(-1)!.waist_cm! - waists[0]!.waist_cm!) * 10) / 10 : null,
    avgKcal: avg([...kcalByDay.values()]),
    loggedDays: kcalByDay.size,
    workouts: new Set(data.workouts.filter((x) => inRange(x.performed_on)).map((x) => x.performed_on)).size,
    avgWaterMl: avg([...waterByDay.values()]),
  }
}
