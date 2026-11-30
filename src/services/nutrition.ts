import { requireSupabase } from '@/lib/supabase'
import { invokeEdgeFunction } from '@/services/edgeFunctions'
import type { FoodLogRow, FoodRow, MealPlanRow, MealRow, MealType, NutritionTargetsRow } from '@/types/domain'
import { scaleFood } from '@engine/nutrition.ts'

export async function getCurrentTargets(userId: string): Promise<NutritionTargetsRow | null> {
  const { data, error } = await requireSupabase().from('nutrition_targets').select('*').eq('user_id', userId).eq('is_current', true).maybeSingle()
  if (error) throw error
  return data as NutritionTargetsRow | null
}

const PLAN_SELECT = '*, meals(*, meal_items(*))'

function sortPlan(plan: MealPlanRow | null): MealPlanRow | null {
  if (!plan) return null
  plan.meals?.forEach((m) => m.meal_items?.sort((a, b) => a.sort_order - b.sort_order))
  return plan
}

export async function getActivePlan(userId: string): Promise<MealPlanRow | null> {
  const { data, error } = await requireSupabase().from('meal_plans').select(PLAN_SELECT).eq('user_id', userId).eq('status', 'active').maybeSingle()
  if (error) throw error
  return sortPlan(data as MealPlanRow | null)
}

export async function getPlan(planId: string): Promise<MealPlanRow | null> {
  const { data, error } = await requireSupabase().from('meal_plans').select(PLAN_SELECT).eq('id', planId).maybeSingle()
  if (error) throw error
  return sortPlan(data as MealPlanRow | null)
}

export async function listPlans(userId: string): Promise<MealPlanRow[]> {
  const { data, error } = await requireSupabase().from('meal_plans').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(20)
  if (error) throw error
  return (data ?? []) as MealPlanRow[]
}

export const generateWeek = () => invokeEdgeFunction<{ plan_id: string; skipped_meals: number }>('generate-meal-plan', { action: 'generate_week' })
export const swapMeal = (mealId: string, opts: { disliked?: boolean; note?: string } = {}) =>
  invokeEdgeFunction<{ meal_id: string }>('generate-meal-plan', { action: 'swap_meal', meal_id: mealId, ...opts })
export const swapItem = (itemId: string, foodId: string) => invokeEdgeFunction<{ grams: number }>('generate-meal-plan', { action: 'swap_item', item_id: itemId, food_id: foodId })
export const activatePlan = (planId: string) => invokeEdgeFunction<{ plan_id: string }>('generate-meal-plan', { action: 'activate_plan', plan_id: planId })

export async function toggleFavoriteMeal(meal: MealRow) {
  const { error } = await requireSupabase().from('meals').update({ is_favorite: !meal.is_favorite }).eq('id', meal.id)
  if (error) throw error
}

export async function markPlanReviewed(planId: string, reviewer: string) {
  const { error } = await requireSupabase().from('meal_plans').update({ professional_reviewer: reviewer.trim().slice(0, 120), professional_reviewed_at: new Date().toISOString() }).eq('id', planId)
  if (error) throw error
}

/* ----------------------------- Biblioteca ----------------------------- */

export async function searchFoods(query: string, limit = 25): Promise<FoodRow[]> {
  const q = query.trim()
  if (q.length < 2) return []
  const { data, error } = await requireSupabase()
    .from('food_database')
    .select('*')
    .eq('is_active', true)
    .ilike('name', `%${q.replace(/[%_]/g, '')}%`)
    .order('name')
    .limit(limit)
  if (error) throw error
  return (data ?? []) as FoodRow[]
}

export async function addCustomFood(userId: string, food: Pick<FoodRow, 'name' | 'category' | 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g'> & { fiber_g?: number | null }) {
  const { data, error } = await requireSupabase()
    .from('food_database')
    .insert({ ...food, owner_id: userId, source: 'custom', reference_amount_g: 100 })
    .select('*')
    .single()
  if (error) throw error
  return data as FoodRow
}

/* ----------------------------- Registro ----------------------------- */

export async function listFoodLogs(userId: string, from: string, to = from): Promise<FoodLogRow[]> {
  const { data, error } = await requireSupabase()
    .from('food_logs')
    .select('*')
    .eq('user_id', userId)
    .gte('log_date', from)
    .lte('log_date', to)
    .order('logged_at')
  if (error) throw error
  return (data ?? []) as FoodLogRow[]
}

export type NewFoodLog = Omit<FoodLogRow, 'id' | 'user_id' | 'logged_at'>

export async function addFoodLogs(userId: string, logs: NewFoodLog[]) {
  if (logs.length === 0) return
  const { error } = await requireSupabase().from('food_logs').insert(logs.map((l) => ({ ...l, user_id: userId })))
  if (error) throw error
}

export async function deleteFoodLog(id: string) {
  const { error } = await requireSupabase().from('food_logs').delete().eq('id', id)
  if (error) throw error
}

export function logFromFood(food: FoodRow, grams: number, mealType: MealType, date: string): NewFoodLog {
  return { log_date: date, meal_type: mealType, food_id: food.id, meal_id: null, name: food.name, quantity_g: grams, source: 'library', ...scaleFood(food, grams) }
}

/** Registra uma refeição do cardápio como consumida (copia os itens). */
export async function logPlannedMeal(userId: string, meal: MealRow, date: string) {
  await addFoodLogs(
    userId,
    (meal.meal_items ?? []).map((it) => ({
      log_date: date,
      meal_type: meal.meal_type,
      food_id: it.food_id,
      meal_id: meal.id,
      name: it.name,
      quantity_g: it.quantity_g,
      kcal: it.kcal,
      protein_g: it.protein_g,
      carbs_g: it.carbs_g,
      fat_g: it.fat_g,
      source: 'plan' as const,
    })),
  )
}
