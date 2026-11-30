/** Tipos compartilhados entre frontend (Vite) e Edge Functions (Deno). Sem dependências. */
export type Sex = 'female' | 'male'
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very_active' | 'extra_active'
export type Goal =
  | 'weight_loss'
  | 'fat_loss'
  | 'visceral_fat_reduction'
  | 'muscle_gain'
  | 'hypertrophy'
  | 'definition'
  | 'recomposition'
  | 'conditioning'
  | 'health'
export type MealType = 'breakfast' | 'morning_snack' | 'lunch' | 'afternoon_snack' | 'dinner' | 'supper'

export interface HealthInput {
  birthDate: string // YYYY-MM-DD
  sex: Sex
  heightCm: number
  weightKg: number
  targetWeightKg?: number | null
  activityLevel: ActivityLevel
  primaryGoal: Goal
  pregnant?: boolean
  breastfeeding?: boolean
  healthConditions?: string[]
  medications?: string | null
  hydrationRestriction?: boolean
}
