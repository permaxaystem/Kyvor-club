import type { ActivityLevel, Goal, HealthInput, MealType } from './types.ts'
import { ageFrom, bmi, LOSS_GOALS, screenSafety, type SafetyResult } from './safety.ts'

/**
 * Motor nutricional DETERMINÍSTICO. A IA nunca calcula metas: ela recebe estes
 * números prontos para montar cardápios.
 *
 * Metodologia:
 *  - Metabolismo basal (TMB): equação de Mifflin-St Jeor (1990).
 *  - Gasto energético total (GET): TMB × fator de atividade (FAO/OMS, adaptado).
 *  - Meta calórica: ajuste percentual conforme objetivo, com limites de segurança.
 *  - Proteína em g/kg de peso de referência; gordura em % das calorias (mín. 0,6 g/kg);
 *    carboidratos pelo restante.
 * Limitações: equações populacionais com erro individual de ±10% ou mais; não
 * consideram composição corporal, condições clínicas ou medicamentos. Valores são
 * ponto de partida e devem ser ajustados pela evolução real e, quando possível,
 * revisados por nutricionista.
 */
export const METHOD = 'Mifflin-St Jeor × fator de atividade; macros por g/kg e % do VET'

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very_active: 1.725,
  extra_active: 1.9,
}

export const MIN_KCAL = { female: 1200, male: 1500 } as const

const PROTEIN_G_PER_KG: Record<Goal, number> = {
  weight_loss: 1.8,
  fat_loss: 1.8,
  visceral_fat_reduction: 1.6,
  definition: 2.0,
  recomposition: 2.0,
  muscle_gain: 1.8,
  hypertrophy: 1.8,
  conditioning: 1.4,
  health: 1.2,
}

export const MEAL_DISTRIBUTIONS: Record<number, { meal: MealType; share: number }[]> = {
  3: [
    { meal: 'breakfast', share: 0.3 },
    { meal: 'lunch', share: 0.4 },
    { meal: 'dinner', share: 0.3 },
  ],
  4: [
    { meal: 'breakfast', share: 0.25 },
    { meal: 'lunch', share: 0.35 },
    { meal: 'afternoon_snack', share: 0.15 },
    { meal: 'dinner', share: 0.25 },
  ],
  5: [
    { meal: 'breakfast', share: 0.2 },
    { meal: 'morning_snack', share: 0.1 },
    { meal: 'lunch', share: 0.3 },
    { meal: 'afternoon_snack', share: 0.15 },
    { meal: 'dinner', share: 0.25 },
  ],
  6: [
    { meal: 'breakfast', share: 0.2 },
    { meal: 'morning_snack', share: 0.1 },
    { meal: 'lunch', share: 0.3 },
    { meal: 'afternoon_snack', share: 0.1 },
    { meal: 'dinner', share: 0.2 },
    { meal: 'supper', share: 0.1 },
  ],
}

export interface MealTarget {
  meal: MealType
  share: number
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
}

export interface NutritionTargets {
  age: number
  bmi: number
  bmrKcal: number
  tdeeKcal: number
  targetKcal: number
  proteinG: number
  carbsG: number
  fatG: number
  waterMl: number | null
  mealDistribution: MealTarget[]
  adjustment: 'deficit' | 'maintenance' | 'surplus'
  method: string
  warnings: string[]
  safety: SafetyResult
}

export function mifflinStJeor(sex: 'female' | 'male', weightKg: number, heightCm: number, age: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161)
}

/** Peso de referência para proteína: em obesidade usa o peso equivalente a IMC 27. */
export function referenceWeight(weightKg: number, heightCm: number): number {
  const h = heightCm / 100
  return bmi(weightKg, heightCm) >= 30 ? 27 * h * h : weightKg
}

/** Meta de água: 35 ml/kg (limitada a 1,5–4 L). Restrição hídrica clínica ⇒ sem meta automática. */
export function waterGoalMl(weightKg: number, restriction = false): number | null {
  if (restriction) return null
  return Math.round(Math.min(4000, Math.max(1500, weightKg * 35)) / 50) * 50
}

const round5 = (n: number) => Math.round(n / 5) * 5

export function calculateTargets(input: HealthInput, mealsPerDay = 5, today = new Date()): NutritionTargets {
  const warnings: string[] = []
  const safety = screenSafety(input, today)
  const age = ageFrom(input.birthDate, today)
  const bmr = mifflinStJeor(input.sex, input.weightKg, input.heightCm, age)
  const tdee = bmr * ACTIVITY_FACTORS[input.activityLevel]

  let target = tdee
  let adjustment: NutritionTargets['adjustment'] = 'maintenance'
  const goal = input.primaryGoal

  if (LOSS_GOALS.includes(goal)) {
    if (safety.allowCaloricDeficit) {
      const pct = safety.level === 'caution' ? 0.15 : 0.2
      target = tdee - Math.min(tdee * pct, 750)
      adjustment = 'deficit'
    } else {
      warnings.push('Déficit calórico não aplicado por segurança. Meta em manutenção até avaliação profissional.')
    }
  } else if (goal === 'recomposition') {
    if (safety.allowCaloricDeficit) {
      target = tdee * 0.9
      adjustment = 'deficit'
    }
  } else if (goal === 'muscle_gain' || goal === 'hypertrophy') {
    target = tdee + Math.min(tdee * 0.1, 350)
    adjustment = 'surplus'
  }

  const floor = Math.max(MIN_KCAL[input.sex], Math.round(bmr))
  if (target < floor) {
    target = floor
    warnings.push(`Meta limitada ao mínimo de segurança (${floor} kcal), que não fica abaixo do metabolismo basal.`)
  }
  if (input.pregnant || input.breastfeeding) {
    warnings.push('Gestantes e lactantes têm necessidades adicionais que variam por fase. Os valores são apenas referência de manutenção.')
  }

  const kcal = round5(target)
  const refW = referenceWeight(input.weightKg, input.heightCm)
  let protein = PROTEIN_G_PER_KG[goal] * refW
  protein = Math.min(protein, 2.2 * input.weightKg, (kcal * 0.35) / 4)
  let fat = Math.max((kcal * 0.27) / 9, 0.6 * input.weightKg)
  let carbs = (kcal - protein * 4 - fat * 9) / 4
  if (carbs < 100) {
    // Preserva um mínimo de carboidratos reduzindo gordura até 0,6 g/kg.
    const needed = (100 - carbs) * 4
    const fatMin = 0.6 * input.weightKg
    const reducible = Math.max(0, (fat - fatMin) * 9)
    const cut = Math.min(needed, reducible)
    fat -= cut / 9
    carbs = (kcal - protein * 4 - fat * 9) / 4
    if (carbs < 100) warnings.push('Carboidratos abaixo de 100 g/dia. Recomendamos revisão por nutricionista.')
  }

  const proteinG = Math.round(protein)
  const fatG = Math.round(fat)
  const carbsG = Math.max(0, Math.round(carbs))

  const dist = MEAL_DISTRIBUTIONS[Math.min(6, Math.max(3, mealsPerDay))] ?? MEAL_DISTRIBUTIONS[5]!
  const mealDistribution = dist.map(({ meal, share }) => ({
    meal,
    share,
    kcal: Math.round(kcal * share),
    protein_g: Math.round(proteinG * share),
    carbs_g: Math.round(carbsG * share),
    fat_g: Math.round(fatG * share),
  }))

  if (safety.level !== 'ok') warnings.push(...safety.reasons)

  return {
    age,
    bmi: Math.round(bmi(input.weightKg, input.heightCm) * 10) / 10,
    bmrKcal: Math.round(bmr),
    tdeeKcal: Math.round(tdee),
    targetKcal: kcal,
    proteinG,
    carbsG,
    fatG,
    waterMl: waterGoalMl(input.weightKg, input.hydrationRestriction),
    mealDistribution,
    adjustment,
    method: METHOD,
    warnings,
    safety,
  }
}

/** Escala macros de um alimento (valores por `referenceG`) para uma quantidade. */
export function scaleFood(
  food: { kcal: number; protein_g: number; carbs_g: number; fat_g: number; reference_amount_g?: number },
  grams: number,
) {
  const f = grams / (food.reference_amount_g ?? 100)
  const r1 = (n: number) => Math.round(n * f * 10) / 10
  return { kcal: r1(food.kcal), protein_g: r1(food.protein_g), carbs_g: r1(food.carbs_g), fat_g: r1(food.fat_g) }
}

/** Soma macros de uma lista de itens. */
export function sumMacros<T extends { kcal: number; protein_g: number; carbs_g: number; fat_g: number }>(items: T[]) {
  const t = items.reduce(
    (a, i) => ({ kcal: a.kcal + Number(i.kcal), protein_g: a.protein_g + Number(i.protein_g), carbs_g: a.carbs_g + Number(i.carbs_g), fat_g: a.fat_g + Number(i.fat_g) }),
    { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
  )
  const r1 = (n: number) => Math.round(n * 10) / 10
  return { kcal: r1(t.kcal), protein_g: r1(t.protein_g), carbs_g: r1(t.carbs_g), fat_g: r1(t.fat_g) }
}
