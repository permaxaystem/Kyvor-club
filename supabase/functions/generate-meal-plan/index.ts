/**
 * Edge Function: generate-meal-plan
 * Ações:
 *  - calculate_targets: triagem de segurança + metas determinísticas (sem IA). Conclui a anamnese.
 *  - generate_week:     cardápio semanal com IA usando SOMENTE alimentos da biblioteca e metas do sistema.
 *  - swap_meal:         nova opção para uma refeição (mesma meta), opcionalmente marcando "não gostei".
 *  - swap_item:         troca de alimento com equivalência nutricional (determinística, sem IA).
 *  - activate_plan:     ativa um cardápio e arquiva o anterior.
 */
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createHandler } from '../_shared/handler.ts'
import { HttpError, ok, readJson } from '../_shared/http.ts'
import { adminClient, requireUser } from '../_shared/supabase.ts'
import { blockedTerms, loadUserContext, toHealthInput, violatesRestrictions, type UserContext } from '../_shared/context.ts'
import { callStructured, guardAi, recordGeneration, type AiContext } from '../_shared/ai.ts'
import { calculateTargets, scaleFood, sumMacros } from '../_shared/engine/nutrition.ts'
import { equivalentGrams } from '../_shared/engine/substitution.ts'
import { mondayOf, todayBR } from '../_shared/dates.ts'
import type { MealType } from '../_shared/engine/types.ts'

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('calculate_targets'), complete_onboarding: z.boolean().optional() }),
  z.object({ action: z.literal('generate_week'), week_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
  z.object({ action: z.literal('swap_meal'), meal_id: z.uuid(), disliked: z.boolean().optional(), note: z.string().max(300).optional() }),
  z.object({ action: z.literal('swap_item'), item_id: z.uuid(), food_id: z.uuid() }),
  z.object({ action: z.literal('activate_plan'), plan_id: z.uuid() }),
])

const MEAL_NAMES: Record<MealType, string> = {
  breakfast: 'Café da manhã', morning_snack: 'Lanche da manhã', lunch: 'Almoço', afternoon_snack: 'Lanche da tarde', dinner: 'Jantar', supper: 'Ceia',
}
const DAY_NAMES = ['', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo']

/* ------------------------------ Metas ------------------------------ */

async function calculateAndStore(admin: SupabaseClient, userId: string, completeOnboarding: boolean) {
  const ctx = await loadUserContext(admin, userId)
  if (!ctx.profile.health_data_consent_at) throw new HttpError(403, 'consent_required', 'O consentimento para dados de saúde é necessário.')
  const input = toHealthInput(ctx.health)
  const t = calculateTargets(input, ctx.food?.meals_per_day ?? 5)

  await admin.from('nutrition_targets').update({ is_current: false }).eq('user_id', userId).eq('is_current', true)
  const { data, error } = await admin
    .from('nutrition_targets')
    .insert({
      user_id: userId,
      bmr_kcal: t.bmrKcal,
      tdee_kcal: t.tdeeKcal,
      target_kcal: t.targetKcal,
      protein_g: t.proteinG,
      carbs_g: t.carbsG,
      fat_g: t.fatG,
      water_ml: t.waterMl,
      meal_distribution: t.mealDistribution,
      method: t.method,
      warnings: t.warnings,
      is_current: true,
    })
    .select('*')
    .single()
  if (error) throw error

  await admin
    .from('health_profiles')
    .update({ requires_professional_review: t.safety.requiresProfessionalReview, review_reasons: t.safety.reasons })
    .eq('user_id', userId)

  // Meta de água: só aplica automaticamente se o usuário não definiu manualmente nem há restrição clínica.
  const { data: hs } = await admin.from('hydration_settings').select('goal_source').eq('user_id', userId).maybeSingle()
  const src = (hs as { goal_source?: string } | null)?.goal_source
  if (t.waterMl && src !== 'custom' && src !== 'professional') {
    await admin.from('hydration_settings').upsert({ user_id: userId, daily_goal_ml: t.waterMl, goal_source: 'calculated' })
  }
  if (completeOnboarding) await admin.from('profiles').update({ onboarding_completed: true, onboarding_step: 8 }).eq('id', userId)
  return data
}

/* ------------------------------ Biblioteca ------------------------------ */

interface Food { id: string; name: string; category: string; kcal: number; protein_g: number; carbs_g: number; fat_g: number; reference_amount_g: number; grams_per_unit: number | null; household_measure: string | null }

async function candidateFoods(admin: SupabaseClient, userId: string, ctx: UserContext): Promise<Food[]> {
  const { data, error } = await admin
    .from('food_database')
    .select('id, name, category, kcal, protein_g, carbs_g, fat_g, reference_amount_g, grams_per_unit, household_measure')
    .eq('is_active', true)
    .or(`owner_id.is.null,owner_id.eq.${userId}`)
    .limit(2000)
  if (error) throw error
  const blocked = blockedTerms(ctx)
  const foods = ((data ?? []) as Food[]).filter((f) => !violatesRestrictions([f.name], blocked))
  if (foods.length < 30) {
    throw new HttpError(409, 'food_library_empty', 'A biblioteca de alimentos ainda não foi importada. O administrador precisa importar a tabela TBCA/TACO.')
  }
  return foods
}

function foodCatalogText(foods: Food[]): string {
  // Formato compacto: id|nome|categoria|kcal|P|C|G por 100 g|g por unidade
  return foods
    .map((f) => `${f.id}|${f.name}|${f.category}|${Math.round(f.kcal)}|${f.protein_g}|${f.carbs_g}|${f.fat_g}|${f.grams_per_unit ?? ''}`)
    .join('\n')
}

/* ------------------------------ Geração ------------------------------ */

const ItemSchema = z.object({
  food_id: z.string().describe('id exato de um alimento do catálogo'),
  grams: z.number().describe('quantidade em gramas'),
  units: z.number().nullable().describe('quantidade em unidades/medidas caseiras, se aplicável'),
  unit_label: z.string().nullable().describe('ex.: unidade, fatia, colher de sopa'),
})
const MealSchema = z.object({
  meal_type: z.enum(['breakfast', 'morning_snack', 'lunch', 'afternoon_snack', 'dinner', 'supper']),
  name: z.string().describe('nome curto e apetitoso da refeição'),
  instructions: z.string().describe('modo de preparo em até 3 frases'),
  items: z.array(ItemSchema),
})
const DaySchema = z.object({ meals: z.array(MealSchema) })

function profileSummary(ctx: UserContext): string {
  const f = ctx.food ?? ({} as Record<string, unknown>)
  return [
    `Objetivo: ${ctx.health.primary_goal}`,
    `Gosta de: ${(ctx.food?.favorite_foods ?? []).join(', ') || 'não informado'}`,
    `Não gosta de: ${(ctx.food?.disliked_foods ?? []).join(', ') || 'não informado'}`,
    `PROIBIDO (alergias/intolerâncias/não consome/estilo): ${ctx.restrictions.map((r) => `${r.item} (${r.kind})`).join(', ') || 'nenhum'}`,
    `Preparo: ${f.prep_preference ?? 'indiferente'}; orçamento: ${f.budget ?? 'indiferente'}; come fora: ${f.eating_out_frequency ?? 'n/i'}`,
    `Dificuldades: ${f.difficulties ?? 'n/i'}`,
  ].join('\n')
}

type Distribution = { meal: MealType; kcal: number; protein_g: number; carbs_g: number; fat_g: number }[]

/** Converte a resposta da IA em itens com macros CALCULADOS pela biblioteca e ajusta porções à meta. */
function materializeMeal(meal: z.infer<typeof MealSchema>, foodsById: Map<string, Food>, target: { kcal: number } | undefined, blocked: string[]) {
  const items = meal.items
    .map((it) => ({ it, food: foodsById.get(it.food_id) }))
    .filter((x): x is { it: z.infer<typeof ItemSchema>; food: Food } => Boolean(x.food) && x.it.grams > 0 && x.it.grams <= 1500)
  if (items.length === 0) return null
  if (violatesRestrictions(items.map((x) => x.food.name), blocked)) return null

  let rows = items.map(({ it, food }) => ({ food, grams: it.grams, units: it.units, unit_label: it.unit_label }))
  const total = sumMacros(rows.map((r) => scaleFood(r.food, r.grams)))
  if (target && total.kcal > 0) {
    // Ajuste determinístico das porções para aproximar a meta (limitado a ±30%).
    const factor = Math.min(1.3, Math.max(0.7, target.kcal / total.kcal))
    rows = rows.map((r) => ({
      ...r,
      grams: Math.max(5, Math.round((r.grams * factor) / 5) * 5),
      units: r.units != null && r.food.grams_per_unit ? Math.round(((r.grams * factor) / r.food.grams_per_unit) * 2) / 2 : r.units,
    }))
  }
  const built = rows.map((r, i) => ({ food_id: r.food.id, name: r.food.name, quantity_g: r.grams, quantity_units: r.units, unit_label: r.unit_label, sort_order: i, ...scaleFood(r.food, r.grams) }))
  return { meal_type: meal.meal_type, name: meal.name.slice(0, 120), instructions: meal.instructions.slice(0, 1000), items: built, totals: sumMacros(built) }
}

async function generateDay(ai: AiContext, ctx: UserContext, catalog: string, dist: Distribution, day: number, avoidNames: string[], extra = '') {
  const { data, inputTokens, outputTokens, cost } = await callStructured({
    ctx: ai,
    feature: 'meal_plan',
    maxTokens: 8000,
    system:
      'Você monta cardápios brasileiros práticos e variados. Use EXCLUSIVAMENTE alimentos do catálogo fornecido, referenciando o food_id exato. ' +
      'Os valores do catálogo são por 100 g. Ajuste as gramas para que cada refeição se aproxime da meta de calorias e macros indicada. ' +
      'Nunca use alimentos proibidos para o usuário.\n\nCATÁLOGO (id|nome|categoria|kcal|proteína|carboidrato|gordura|g por unidade):\n' + catalog,
    messages: [
      {
        role: 'user',
        content:
          `Perfil:\n${profileSummary(ctx)}\n\n` +
          `Monte as refeições de ${DAY_NAMES[day]} com estas metas (calculadas pelo sistema):\n` +
          dist.map((d) => `- ${d.meal} (${MEAL_NAMES[d.meal]}): ${d.kcal} kcal, P ${d.protein_g} g, C ${d.carbs_g} g, G ${d.fat_g} g`).join('\n') +
          (avoidNames.length ? `\n\nEvite repetir estas refeições: ${avoidNames.join('; ')}` : '') +
          (extra ? `\n\n${extra}` : ''),
      },
    ],
    schema: DaySchema,
  })
  return { data, inputTokens, outputTokens, cost }
}

async function generateWeek(admin: SupabaseClient, userId: string, weekStart?: string) {
  const ai = await guardAi(admin, userId, 'meal_plan')
  const ctx = await loadUserContext(admin, userId)
  const { data: targets } = await admin.from('nutrition_targets').select('*').eq('user_id', userId).eq('is_current', true).maybeSingle()
  if (!targets) throw new HttpError(409, 'targets_missing', 'Conclua a anamnese para calcular suas metas.')
  const t = targets as { target_kcal: number; protein_g: number; carbs_g: number; fat_g: number; meal_distribution: Distribution }

  const foods = await candidateFoods(admin, userId, ctx)
  const foodsById = new Map(foods.map((f) => [f.id, f]))
  const catalog = foodCatalogText(foods)
  const blocked = blockedTerms(ctx)
  const disliked = ((ctx.food as { disliked_meals?: string[] } | null)?.disliked_meals ?? []).slice(-30)
  const { data: favs } = await admin.from('meals').select('name').eq('user_id', userId).eq('is_favorite', true).limit(15)
  const extra = [
    disliked.length ? `O usuário NÃO gostou destas refeições (não repita): ${disliked.join('; ')}` : '',
    favs?.length ? `Refeições favoritas que podem se repetir: ${favs.map((m: { name: string }) => m.name).join('; ')}` : '',
  ].filter(Boolean).join('\n')

  const started = Date.now()
  // Dias gerados em paralelo, com temas para variedade.
  const themes = ['frango', 'carne bovina', 'peixe', 'ovos', 'leguminosas', 'carne suína ou peru', 'livre']
  const results = await Promise.all(
    [1, 2, 3, 4, 5, 6, 7].map((day) => generateDay(ai, ctx, catalog, t.meal_distribution, day, [], `${extra}\nProteína de destaque sugerida para o almoço (se permitida): ${themes[day - 1]}.`)),
  )
  const totals = results.reduce((a, r) => ({ i: a.i + r.inputTokens, o: a.o + r.outputTokens, c: a.c + r.cost }), { i: 0, o: 0, c: 0 })

  const week = mondayOf(weekStart ?? todayBR())
  const genId = await recordGeneration(admin, { userId, feature: 'meal_plan', model: ai.model, status: 'success', output: { days: results.length }, inputTokens: totals.i, outputTokens: totals.o, cost: totals.c, latencyMs: Date.now() - started })

  const { data: plan, error: planErr } = await admin
    .from('meal_plans')
    .insert({ user_id: userId, status: 'draft', week_start: week, targets: { kcal: t.target_kcal, protein_g: t.protein_g, carbs_g: t.carbs_g, fat_g: t.fat_g }, ai_generation_id: genId })
    .select('id')
    .single()
  if (planErr) throw planErr
  const planId = (plan as { id: string }).id

  let skipped = 0
  for (const [i, r] of results.entries()) {
    const day = i + 1
    const seen = new Set<string>()
    for (const raw of r.data.meals) {
      if (seen.has(raw.meal_type)) continue
      const target = t.meal_distribution.find((d) => d.meal === raw.meal_type)
      if (!target) continue
      const meal = materializeMeal(raw, foodsById, target, blocked)
      if (!meal) { skipped++; continue }
      seen.add(raw.meal_type)
      await insertMeal(admin, userId, planId, day, meal)
    }
  }
  return { plan_id: planId, skipped_meals: skipped }
}

async function insertMeal(admin: SupabaseClient, userId: string, planId: string, day: number, meal: NonNullable<ReturnType<typeof materializeMeal>>) {
  const { data: m, error } = await admin
    .from('meals')
    .insert({ meal_plan_id: planId, user_id: userId, day_of_week: day, meal_type: meal.meal_type, name: meal.name, instructions: meal.instructions, ...meal.totals })
    .select('id')
    .single()
  if (error) throw error
  const mealId = (m as { id: string }).id
  const ins = await admin.from('meal_items').insert(meal.items.map((it) => ({ ...it, meal_id: mealId, user_id: userId })))
  if (ins.error) throw ins.error
  return mealId
}

async function swapMeal(admin: SupabaseClient, userId: string, mealId: string, disliked?: boolean, note?: string) {
  const { data: meal } = await admin.from('meals').select('*').eq('id', mealId).eq('user_id', userId).maybeSingle()
  if (!meal) throw new HttpError(404, 'not_found', 'Refeição não encontrada.')
  const m = meal as { id: string; meal_plan_id: string; day_of_week: number; meal_type: MealType; name: string }
  const ai = await guardAi(admin, userId, 'meal_swap')
  const ctx = await loadUserContext(admin, userId)
  const { data: targets } = await admin.from('nutrition_targets').select('meal_distribution').eq('user_id', userId).eq('is_current', true).single()
  const target = (targets as { meal_distribution: Distribution }).meal_distribution.find((d) => d.meal === m.meal_type)
  const foods = await candidateFoods(admin, userId, ctx)
  const blocked = blockedTerms(ctx)

  const { data } = await generateDay(ai, ctx, foodCatalogText(foods), target ? [target] : [], m.day_of_week, [m.name], [
    `Gere apenas a refeição ${m.meal_type}, diferente de "${m.name}".`,
    disliked ? 'O usuário não gostou da refeição anterior.' : '',
    note ? `Pedido do usuário: ${note.replace(/[\r\n]+/g, ' ')}` : '',
  ].filter(Boolean).join('\n'))
  const raw = data.meals.find((x) => x.meal_type === m.meal_type) ?? data.meals[0]
  const built = raw ? materializeMeal({ ...raw, meal_type: m.meal_type }, new Map(foods.map((f) => [f.id, f])), target, blocked) : null
  if (!built) throw new HttpError(502, 'ai_invalid_output', 'Não foi possível gerar uma alternativa válida. Tente novamente.')

  // "Não gostei": guarda o nome para nunca mais sugerir.
  if (disliked) {
    const { data: fp } = await admin.from('food_preferences').select('disliked_meals').eq('user_id', userId).maybeSingle()
    const list = [...new Set([...(((fp as { disliked_meals?: string[] } | null)?.disliked_meals) ?? []), m.name])].slice(-60)
    await admin.from('food_preferences').upsert({ user_id: userId, disliked_meals: list })
  }
  await admin.from('meals').delete().eq('id', m.id)
  const newId = await insertMeal(admin, userId, m.meal_plan_id, m.day_of_week, built)
  return { meal_id: newId }
}

async function swapItem(admin: SupabaseClient, userId: string, itemId: string, foodId: string) {
  const { data: item } = await admin.from('meal_items').select('*, meals(id, user_id)').eq('id', itemId).eq('user_id', userId).maybeSingle()
  if (!item) throw new HttpError(404, 'not_found', 'Item não encontrado.')
  const it = item as { id: string; meal_id: string; food_id: string | null; quantity_g: number; kcal: number; protein_g: number; carbs_g: number; fat_g: number }
  const { data: sub } = await admin.from('food_database').select('*').eq('id', foodId).or(`owner_id.is.null,owner_id.eq.${userId}`).maybeSingle()
  if (!sub) throw new HttpError(404, 'not_found', 'Alimento não encontrado.')
  const ctx = await loadUserContext(admin, userId)
  const s = sub as Food
  if (violatesRestrictions([s.name], blockedTerms(ctx))) throw new HttpError(422, 'restricted_food', 'Esse alimento está nas suas restrições.')

  // Equivalência a partir dos macros já calculados do item original.
  const per100 = { kcal: (it.kcal / it.quantity_g) * 100, protein_g: (it.protein_g / it.quantity_g) * 100, carbs_g: (it.carbs_g / it.quantity_g) * 100, fat_g: (it.fat_g / it.quantity_g) * 100 }
  const grams = equivalentGrams(per100, it.quantity_g, s)
  if (!grams) throw new HttpError(422, 'no_equivalence', 'Não há equivalência nutricional razoável para essa troca.')
  const macros = scaleFood(s, grams)
  await admin
    .from('meal_items')
    .update({ food_id: s.id, name: s.name, quantity_g: grams, quantity_units: s.grams_per_unit ? Math.round((grams / s.grams_per_unit) * 2) / 2 : null, unit_label: s.grams_per_unit ? s.household_measure ?? 'unidade' : null, ...macros })
    .eq('id', it.id)
  const { data: items } = await admin.from('meal_items').select('kcal, protein_g, carbs_g, fat_g').eq('meal_id', it.meal_id)
  await admin.from('meals').update(sumMacros((items ?? []) as never[])).eq('id', it.meal_id)
  return { item_id: it.id, grams, ...macros }
}

async function activatePlan(admin: SupabaseClient, userId: string, planId: string) {
  const { data } = await admin.from('meal_plans').select('id').eq('id', planId).eq('user_id', userId).maybeSingle()
  if (!data) throw new HttpError(404, 'not_found', 'Cardápio não encontrado.')
  await admin.from('meal_plans').update({ status: 'archived' }).eq('user_id', userId).eq('status', 'active')
  await admin.from('meal_plans').update({ status: 'active' }).eq('id', planId)
  return { plan_id: planId }
}

Deno.serve(
  createHandler('generate-meal-plan', async (req) => {
    const user = await requireUser(req)
    const parsed = Body.safeParse(await readJson(req))
    if (!parsed.success) throw new HttpError(400, 'invalid_body', 'Requisição inválida.')
    const admin = adminClient()
    const b = parsed.data
    switch (b.action) {
      case 'calculate_targets':
        return ok(req, await calculateAndStore(admin, user.id, Boolean(b.complete_onboarding)))
      case 'generate_week':
        return ok(req, await generateWeek(admin, user.id, b.week_start))
      case 'swap_meal':
        return ok(req, await swapMeal(admin, user.id, b.meal_id, b.disliked, b.note))
      case 'swap_item':
        return ok(req, await swapItem(admin, user.id, b.item_id, b.food_id))
      case 'activate_plan':
        return ok(req, await activatePlan(admin, user.id, b.plan_id))
    }
  }),
)
