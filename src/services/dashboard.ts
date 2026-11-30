import { requireSupabase } from '@/lib/supabase'
import type { Goal } from '@/types/domain'

export interface DashboardHealth {
  current_weight_kg: number | null
  target_weight_kg: number | null
  primary_goal: Goal | null
  requires_professional_review: boolean
  review_reasons: string[]
}

export async function getDashboardHealth(userId: string): Promise<DashboardHealth | null> {
  const { data, error } = await requireSupabase()
    .from('health_profiles')
    .select('current_weight_kg, target_weight_kg, primary_goal, requires_professional_review, review_reasons')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const d = data as DashboardHealth
  return { ...d, current_weight_kg: d.current_weight_kg != null ? Number(d.current_weight_kg) : null, target_weight_kg: d.target_weight_kg != null ? Number(d.target_weight_kg) : null }
}

export async function getMealTimes(userId: string): Promise<Record<string, string>> {
  const { data } = await requireSupabase().from('food_preferences').select('meal_times').eq('user_id', userId).maybeSingle()
  return ((data as { meal_times?: Record<string, string> } | null)?.meal_times ?? {}) as Record<string, string>
}
