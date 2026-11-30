import type { SupabaseClient } from '@supabase/supabase-js'
import { HttpError } from './http.ts'
import type { HealthInput } from './engine/types.ts'

export interface UserContext {
  profile: { full_name: string | null; health_data_consent_at: string | null }
  health: Record<string, unknown> & {
    birth_date: string | null
    sex: 'female' | 'male' | null
    height_cm: number | null
    current_weight_kg: number | null
    target_weight_kg: number | null
    activity_level: HealthInput['activityLevel'] | null
    primary_goal: HealthInput['primaryGoal'] | null
    goals: string[]
    health_conditions: string[]
    medications: string | null
    pregnant: boolean
    breastfeeding: boolean
    hydration_restriction: boolean
  }
  food: Record<string, unknown> & { meals_per_day: number | null; favorite_foods: string[]; disliked_foods: string[] } | null
  restrictions: { kind: string; item: string }[]
}

export async function loadUserContext(admin: SupabaseClient, userId: string): Promise<UserContext> {
  const [p, h, f, r] = await Promise.all([
    admin.from('profiles').select('full_name, health_data_consent_at').eq('id', userId).single(),
    admin.from('health_profiles').select('*').eq('user_id', userId).maybeSingle(),
    admin.from('food_preferences').select('*').eq('user_id', userId).maybeSingle(),
    admin.from('dietary_restrictions').select('kind, item').eq('user_id', userId),
  ])
  if (!h.data) throw new HttpError(409, 'anamnesis_incomplete', 'Conclua a anamnese antes de continuar.')
  return { profile: p.data as UserContext['profile'], health: h.data as UserContext['health'], food: f.data as UserContext['food'], restrictions: (r.data ?? []) as UserContext['restrictions'] }
}

/** Converte o perfil do banco na entrada do motor determinístico, validando campos obrigatórios. */
export function toHealthInput(h: UserContext['health']): HealthInput {
  const missing = (['birth_date', 'sex', 'height_cm', 'current_weight_kg', 'activity_level', 'primary_goal'] as const).filter((k) => h[k] == null)
  if (missing.length) throw new HttpError(409, 'anamnesis_incomplete', 'Conclua a anamnese (dados pessoais, atividade e objetivo).')
  return {
    birthDate: h.birth_date!,
    sex: h.sex!,
    heightCm: Number(h.height_cm),
    weightKg: Number(h.current_weight_kg),
    targetWeightKg: h.target_weight_kg != null ? Number(h.target_weight_kg) : null,
    activityLevel: h.activity_level!,
    primaryGoal: h.primary_goal!,
    pregnant: h.pregnant,
    breastfeeding: h.breastfeeding,
    healthConditions: h.health_conditions,
    medications: h.medications,
    hydrationRestriction: h.hydration_restriction,
  }
}

/** Expansão de alérgenos/estilos para termos de alimentos (português). */
const EXPANSIONS: Record<string, string[]> = {
  leite: ['leite', 'queijo', 'iogurte', 'requeijão', 'manteiga', 'creme de leite', 'nata', 'muçarela', 'whey', 'kefir', 'ricota', 'cottage'],
  lactose: ['leite', 'queijo', 'iogurte', 'requeijão', 'manteiga', 'creme de leite', 'nata', 'muçarela', 'ricota', 'cottage', 'leite condensado'],
  ovo: ['ovo', 'gema', 'clara', 'maionese'],
  amendoim: ['amendoim', 'paçoca'],
  castanhas: ['castanha', 'noz', 'nozes', 'amêndoa', 'avelã', 'pistache', 'macadâmia', 'pecã'],
  soja: ['soja', 'tofu', 'shoyu', 'missô', 'edamame'],
  trigo: ['trigo', 'pão', 'macarrão', 'farinha de trigo', 'biscoito', 'bolo', 'cuscuz marroquino', 'torrada'],
  glúten: ['trigo', 'pão', 'macarrão', 'farinha de trigo', 'biscoito', 'bolo', 'cevada', 'centeio', 'malte', 'aveia', 'torrada'],
  peixes: ['peixe', 'atum', 'sardinha', 'tilápia', 'salmão', 'bacalhau', 'merluza', 'pescada', 'pescadinha', 'truta', 'cação', 'corvina'],
  crustáceos: ['camarão', 'lagosta', 'caranguejo', 'siri', 'lagostim'],
  gergelim: ['gergelim', 'tahine', 'tahini'],
  vegetariana: ['carne', 'frango', 'peito de peru', 'presunto', 'peixe', 'atum', 'sardinha', 'tilápia', 'salmão', 'camarão', 'bacon', 'linguiça', 'salsicha', 'porco', 'suína', 'bovina', 'patinho', 'alcatra', 'fígado', 'pernil', 'lombo', 'peru'],
  vegana: ['carne', 'frango', 'peixe', 'atum', 'sardinha', 'camarão', 'bacon', 'linguiça', 'presunto', 'ovo', 'leite', 'queijo', 'iogurte', 'manteiga', 'mel', 'requeijão', 'whey', 'patinho', 'alcatra', 'porco', 'peru'],
  'sem carne vermelha': ['carne bovina', 'patinho', 'alcatra', 'contrafilé', 'picanha', 'acém', 'músculo', 'cordeiro', 'carne moída'],
  'sem carne suína': ['porco', 'suína', 'bacon', 'pernil', 'lombo', 'linguiça', 'presunto', 'toucinho', 'torresmo'],
}

/** Itens que NUNCA podem aparecer em sugestões (alergias, intolerâncias, não consome, estilo alimentar). */
export function blockedTerms(ctx: UserContext): string[] {
  const out = new Set<string>()
  for (const r of ctx.restrictions) {
    const key = r.item.toLowerCase().trim()
    out.add(key)
    for (const t of EXPANSIONS[key] ?? []) out.add(t)
  }
  return [...out]
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Verificação defensiva pós-IA: nenhum item pode conter termo bloqueado. */
export function violatesRestrictions(names: string[], blocked: string[]): string | null {
  const b = blocked.map(norm)
  for (const n of names) {
    const nn = norm(n)
    const hit = b.find((t) => t.length >= 3 && nn.includes(t))
    if (hit) return n
  }
  return null
}
