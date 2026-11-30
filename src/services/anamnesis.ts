import { requireSupabase } from '@/lib/supabase'
import { invokeEdgeFunction } from '@/services/edgeFunctions'
import { HEALTH_CONSENT_VERSION } from '@/services/auth'
import type { DietaryRestrictionRow, FoodPreferencesRow, HealthProfileRow, NutritionTargetsRow, RestrictionKind } from '@/types/domain'

export interface AnamnesisData {
  health: Partial<HealthProfileRow> | null
  food: Partial<FoodPreferencesRow> | null
  restrictions: DietaryRestrictionRow[]
  consentAt: string | null
}

export async function loadAnamnesis(userId: string): Promise<AnamnesisData> {
  const db = requireSupabase()
  const [h, f, r, p] = await Promise.all([
    db.from('health_profiles').select('*').eq('user_id', userId).maybeSingle(),
    db.from('food_preferences').select('*').eq('user_id', userId).maybeSingle(),
    db.from('dietary_restrictions').select('*').eq('user_id', userId),
    db.from('profiles').select('health_data_consent_at').eq('id', userId).single(),
  ])
  for (const res of [h, f, r, p]) if (res.error) throw res.error
  return {
    health: h.data,
    food: f.data,
    restrictions: (r.data ?? []) as DietaryRestrictionRow[],
    consentAt: (p.data as { health_data_consent_at: string | null } | null)?.health_data_consent_at ?? null,
  }
}

export async function saveHealth(userId: string, values: Partial<HealthProfileRow>) {
  const { error } = await requireSupabase().from('health_profiles').upsert({ ...values, user_id: userId })
  if (error) throw error
}

export async function saveFoodPreferences(userId: string, values: Partial<FoodPreferencesRow>) {
  const { error } = await requireSupabase().from('food_preferences').upsert({ ...values, user_id: userId })
  if (error) throw error
}

/** Substitui as restrições do usuário pelas informadas. */
export async function saveRestrictions(userId: string, items: { kind: RestrictionKind; item: string }[]) {
  const db = requireSupabase()
  const del = await db.from('dietary_restrictions').delete().eq('user_id', userId)
  if (del.error) throw del.error
  if (items.length === 0) return
  const unique = [...new Map(items.map((i) => [`${i.kind}:${i.item.toLowerCase()}`, i])).values()]
  const { error } = await db.from('dietary_restrictions').insert(unique.map((i) => ({ ...i, user_id: userId })))
  if (error) throw error
}

export async function saveOnboardingStep(userId: string, step: number) {
  await requireSupabase().from('profiles').update({ onboarding_step: step }).eq('id', userId)
}

export async function giveHealthConsent(userId: string, granted: boolean) {
  const { error } = await requireSupabase()
    .from('profiles')
    .update({
      health_data_consent_at: granted ? new Date().toISOString() : null,
      health_data_consent_version: granted ? HEALTH_CONSENT_VERSION : null,
    })
    .eq('id', userId)
  if (error) throw error
}

/** Conclui a anamnese: o backend roda a triagem de segurança e calcula as metas. */
export async function completeOnboarding(): Promise<NutritionTargetsRow> {
  return invokeEdgeFunction<NutritionTargetsRow>('generate-meal-plan', { action: 'calculate_targets', complete_onboarding: true })
}

export async function loadCurrentTargets(userId: string): Promise<NutritionTargetsRow | null> {
  const { data, error } = await requireSupabase()
    .from('nutrition_targets')
    .select('*')
    .eq('user_id', userId)
    .eq('is_current', true)
    .maybeSingle()
  if (error) throw error
  return data as NutritionTargetsRow | null
}
