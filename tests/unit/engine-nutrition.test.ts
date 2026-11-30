import { describe, expect, it } from 'vitest'
import { calculateTargets, mifflinStJeor, referenceWeight, scaleFood, sumMacros, waterGoalMl } from '@engine/nutrition.ts'
import { ageFrom, screenSafety } from '@engine/safety.ts'
import type { HealthInput } from '@engine/types.ts'

const today = new Date('2026-11-30T12:00:00Z')
const base: HealthInput = {
  birthDate: '1990-06-15',
  sex: 'female',
  heightCm: 165,
  weightKg: 75,
  activityLevel: 'moderate',
  primaryGoal: 'fat_loss',
}

describe('cálculos de referência', () => {
  it('Mifflin-St Jeor confere com o valor publicado', () => {
    // 10×75 + 6,25×165 − 5×36 − 161 = 1440,25
    expect(mifflinStJeor('female', 75, 165, 36)).toBeCloseTo(1440.25)
    expect(mifflinStJeor('male', 80, 180, 30)).toBeCloseTo(1780)
  })

  it('calcula idade corretamente antes e depois do aniversário', () => {
    expect(ageFrom('1990-06-15', today)).toBe(36)
    expect(ageFrom('1990-12-15', today)).toBe(35)
  })

  it('usa peso de referência em obesidade', () => {
    expect(referenceWeight(120, 170)).toBeCloseTo(27 * 1.7 * 1.7)
    expect(referenceWeight(70, 170)).toBe(70)
  })

  it('meta de água individualizada e limitada', () => {
    expect(waterGoalMl(70)).toBe(2450)
    expect(waterGoalMl(30)).toBe(1500)
    expect(waterGoalMl(150)).toBe(4000)
    expect(waterGoalMl(70, true)).toBeNull()
  })
})

describe('calculateTargets', () => {
  it('aplica déficit de 20% para emagrecimento sem risco', () => {
    const t = calculateTargets(base, 5, today)
    expect(t.adjustment).toBe('deficit')
    expect(t.targetKcal).toBeCloseTo(t.tdeeKcal * 0.8, -1)
    expect(t.proteinG).toBe(Math.round(1.8 * 75))
    // Macros fecham com a meta (tolerância de arredondamento)
    const kcalFromMacros = t.proteinG * 4 + t.carbsG * 4 + t.fatG * 9
    expect(Math.abs(kcalFromMacros - t.targetKcal)).toBeLessThan(15)
    expect(t.mealDistribution).toHaveLength(5)
  })

  it('nunca fica abaixo do mínimo de segurança nem do basal', () => {
    const t = calculateTargets({ ...base, weightKg: 48, heightCm: 150, activityLevel: 'sedentary', birthDate: '1960-01-01' }, 5, today)
    expect(t.targetKcal).toBeGreaterThanOrEqual(1200)
    expect(t.targetKcal).toBeGreaterThanOrEqual(t.bmrKcal)
  })

  it('limita o déficit a 750 kcal', () => {
    const t = calculateTargets({ ...base, sex: 'male', weightKg: 140, heightCm: 190, activityLevel: 'extra_active' }, 5, today)
    expect(t.tdeeKcal - t.targetKcal).toBeLessThanOrEqual(755)
  })

  it.each([
    ['menor de idade', { birthDate: '2011-01-01' }],
    ['gestante', { pregnant: true }],
    ['lactante', { breastfeeding: true }],
    ['doença renal', { healthConditions: ['kidney_disease'] }],
    ['transtorno alimentar', { healthConditions: ['eating_disorder'] }],
  ])('não gera déficit para %s', (_, extra) => {
    const t = calculateTargets({ ...base, ...extra }, 5, today)
    expect(t.adjustment).toBe('maintenance')
    expect(t.safety.level).toBe('restricted')
    expect(t.safety.requiresProfessionalReview).toBe(true)
    expect(t.warnings.length).toBeGreaterThan(0)
  })

  it('não gera déficit com IMC baixo e objetivo de emagrecimento', () => {
    const t = calculateTargets({ ...base, weightKg: 48, heightCm: 170 }, 5, today)
    expect(t.adjustment).toBe('maintenance')
  })

  it('aplica superávit moderado para hipertrofia', () => {
    const t = calculateTargets({ ...base, sex: 'male', weightKg: 70, heightCm: 178, primaryGoal: 'hypertrophy' }, 4, today)
    expect(t.adjustment).toBe('surplus')
    expect(t.targetKcal - t.tdeeKcal).toBeLessThanOrEqual(355)
    expect(t.mealDistribution).toHaveLength(4)
  })

  it('reduz o déficit em situações de cautela', () => {
    const t = calculateTargets({ ...base, healthConditions: ['hypertension'] }, 5, today)
    expect(t.safety.level).toBe('caution')
    expect(t.targetKcal).toBeCloseTo(t.tdeeKcal * 0.85, -1)
  })
})

describe('screenSafety', () => {
  it('perfil saudável é liberado', () => {
    expect(screenSafety(base, today)).toMatchObject({ level: 'ok', requiresProfessionalReview: false })
  })
  it('medicamentos geram cautela', () => {
    expect(screenSafety({ ...base, medications: 'levotiroxina' }, today).level).toBe('caution')
  })
})

describe('utilidades', () => {
  it('escala alimento por gramas', () => {
    expect(scaleFood({ kcal: 128, protein_g: 2.5, carbs_g: 28.1, fat_g: 0.2 }, 150)).toEqual({ kcal: 192, protein_g: 3.8, carbs_g: 42.2, fat_g: 0.3 })
  })
  it('soma macros', () => {
    expect(sumMacros([{ kcal: 100, protein_g: 1, carbs_g: 2, fat_g: 3 }, { kcal: 50.55, protein_g: 1, carbs_g: 1, fat_g: 1 }]).kcal).toBe(150.6)
  })
})
