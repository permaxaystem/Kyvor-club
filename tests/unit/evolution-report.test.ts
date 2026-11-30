import { describe, expect, it } from 'vitest'
import { buildReport } from '@/components/evolution/report'
import type { BodyMetricRow } from '@/types/domain'

const metric = (d: string, w: number | null, waist: number | null = null): BodyMetricRow => ({ id: d, user_id: 'u', measured_on: d, weight_kg: w, waist_cm: waist, abdomen_cm: null, hip_cm: null, chest_cm: null, arm_cm: null, thigh_cm: null, calf_cm: null, notes: null })

describe('relatório do período', () => {
  it('usa apenas registros do período e não inventa valores', () => {
    const r = buildReport(7, '2026-11-30', {
      metrics: [metric('2026-11-01', 90), metric('2026-11-24', 82, 95), metric('2026-11-30', 81.4, 93.5)],
      food: [
        { id: '1', user_id: 'u', log_date: '2026-11-29', logged_at: '', meal_type: 'lunch', food_id: null, meal_id: null, name: 'x', quantity_g: 1, kcal: 1000, protein_g: 0, carbs_g: 0, fat_g: 0, source: 'manual' },
        { id: '2', user_id: 'u', log_date: '2026-11-29', logged_at: '', meal_type: 'dinner', food_id: null, meal_id: null, name: 'y', quantity_g: 1, kcal: 800, protein_g: 0, carbs_g: 0, fat_g: 0, source: 'manual' },
        { id: '3', user_id: 'u', log_date: '2026-11-30', logged_at: '', meal_type: 'lunch', food_id: null, meal_id: null, name: 'z', quantity_g: 1, kcal: 1600, protein_g: 0, carbs_g: 0, fat_g: 0, source: 'manual' },
      ],
      water: [{ id: 'w', user_id: 'u', log_date: '2026-11-30', logged_at: '', amount_ml: 2000 }],
      workouts: [],
    })
    expect(r.from).toBe('2026-11-24')
    expect(r.weightStart).toBe(82)
    expect(r.weightDelta).toBe(-0.6)
    expect(r.waistDelta).toBe(-1.5)
    expect(r.avgKcal).toBe(1700)
    expect(r.loggedDays).toBe(2)
    expect(r.avgWaterMl).toBe(2000)
    expect(r.workouts).toBe(0)
  })
  it('sem dados, retorna nulos', () => {
    const r = buildReport(30, '2026-11-30', { metrics: [], food: [], water: [], workouts: [] })
    expect([r.weightDelta, r.avgKcal, r.avgWaterMl]).toEqual([null, null, null])
  })
})
