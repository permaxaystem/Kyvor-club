/**
 * Edge Function: generate-workout
 * Ações:
 *  - generate_plan:       ficha semanal com IA usando SOMENTE exercícios da biblioteca (por exercise_id),
 *                         respeitando local, equipamentos, experiência, tempo disponível e limitações.
 *  - activate_plan:       ativa uma ficha e arquiva a anterior.
 *  - substitute_exercise: troca determinística por outro exercício do mesmo grupo muscular, compatível
 *                         com o local e os equipamentos do usuário (sem IA).
 */
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createHandler } from '../_shared/handler.ts'
import { HttpError, ok, readJson } from '../_shared/http.ts'
import { adminClient, requireUser } from '../_shared/supabase.ts'
import { loadUserContext, toHealthInput } from '../_shared/context.ts'
import { callStructured, guardAi, recordGeneration } from '../_shared/ai.ts'
import { screenSafety } from '../_shared/engine/safety.ts'
import { compatibleExercises, type LibraryExercise as Exercise } from '../_shared/engine/training.ts'

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('generate_plan'), notes: z.string().max(500).optional() }),
  z.object({ action: z.literal('activate_plan'), plan_id: z.uuid() }),
  z.object({ action: z.literal('substitute_exercise'), workout_exercise_id: z.uuid(), reason: z.string().max(200).optional() }),
])

const MIN_LIBRARY = 12

const PlanSchema = z.object({
  name: z.string().min(2).max(80),
  progression_notes: z.string().max(1200),
  cardio: z.object({
    sessions_per_week: z.number().int().min(0).max(7),
    minutes: z.number().int().min(0).max(90),
    intensity: z.enum(['leve', 'moderada', 'intervalada']),
    modality: z.string().max(80),
    notes: z.string().max(400),
  }),
  sessions: z
    .array(
      z.object({
        day_of_week: z.number().int().min(1).max(7),
        name: z.string().min(2).max(60),
        focus: z.string().max(120),
        exercises: z
          .array(
            z.object({
              exercise_id: z.string(),
              sets: z.number().int().min(1).max(6),
              reps: z.string().max(20),
              rest_s: z.number().int().min(15).max(300),
              notes: z.string().max(200),
            }),
          )
          .min(1)
          .max(12),
      }),
    )
    .min(1)
    .max(7),
})

function profileOf(h: Record<string, unknown>) {
  return {
    location: (h.training_location as Exercise['locations'][number] | null) ?? 'gym',
    level: (h.training_experience as Exercise['difficulty'] | null) ?? 'beginner',
    equipment: (h.equipment as string[] | null) ?? [],
  }
}

async function loadLibrary(admin: SupabaseClient): Promise<Exercise[]> {
  const { data, error } = await admin.from('exercises').select('id, name, muscle_group, secondary_muscles, equipment, locations, difficulty').eq('is_active', true).limit(1000)
  if (error) throw error
  return (data ?? []) as Exercise[]
}

async function generatePlan(admin: SupabaseClient, userId: string, notes?: string) {
  const ai = await guardAi(admin, userId, 'workout')
  const ctx = await loadUserContext(admin, userId)
  const h = ctx.health
  const library = compatibleExercises(await loadLibrary(admin), profileOf(h))
  if (library.length < MIN_LIBRARY) {
    throw new HttpError(409, 'exercise_library_empty', 'A biblioteca de exercícios ainda não tem exercícios suficientes para o seu local de treino. O administrador precisa cadastrá-los.')
  }
  const byId = new Map(library.map((e) => [e.id, e]))
  const days = Math.min(6, Math.max(1, Number(h.training_days_per_week ?? 3) || 3))
  const minutes = Number(h.training_minutes ?? 60) || 60

  let safetyNote = ''
  try {
    const s = screenSafety(toHealthInput(h))
    if (s.level !== 'ok') safetyNote = `Atenção de segurança (${s.level}): ${s.reasons.join('; ')}. Use intensidade conservadora, sem exercícios de alto impacto, e recomende liberação profissional.`
  } catch {
    // anamnese incompleta para triagem: segue conservador
    safetyNote = 'Dados de saúde incompletos: use intensidade conservadora.'
  }

  const catalog = library.map((e) => `${e.id}|${e.name}|${e.muscle_group}|${e.secondary_muscles.join(',')}|${e.equipment.join(',') || 'peso corporal'}|${e.difficulty}`).join('\n')
  const started = Date.now()
  const { data, inputTokens, outputTokens, cost } = await callStructured({
    ctx: ai,
    feature: 'workout',
    maxTokens: 8000,
    effort: 'medium',
    system:
      'Você é um planejador de treinos de musculação e condicionamento. Monte fichas seguras, progressivas e realistas para o tempo disponível. ' +
      'Use EXCLUSIVAMENTE exercícios do catálogo, referenciando o id exato. Repetições no formato "8-12" ou "12". ' +
      'Iniciantes: 2–3 séries por exercício, técnica antes de carga. Respeite limitações físicas evitando exercícios que sobrecarreguem a região informada. ' +
      'Nunca prescreva medicamentos, suplementos ou substâncias.\n\nCATÁLOGO (id|nome|grupo|secundários|equipamentos|nível):\n' + catalog,
    messages: [
      {
        role: 'user',
        content: [
          `Objetivo principal: ${h.primary_goal ?? 'não informado'}; objetivos: ${(h.goals ?? []).join(', ') || '—'}`,
          `Experiência: ${h.training_experience ?? 'beginner'}; local: ${h.training_location ?? 'gym'}; equipamentos: ${((h.equipment as string[]) ?? []).join(', ') || 'nenhum'}`,
          `Dias por semana: ${days}; minutos por treino: ${minutes}`,
          `Músculos prioritários: ${((h.priority_muscles as string[]) ?? []).join(', ') || 'nenhum'}`,
          `Limitações físicas: ${h.physical_limitations || 'nenhuma informada'}`,
          `Condições de saúde: ${(h.health_conditions ?? []).join(', ') || 'nenhuma'}`,
          safetyNote,
          notes ? `Observação do usuário: ${notes}` : '',
          `Gere exatamente ${days} sessões em dias distintos da semana (1=segunda ... 7=domingo), com descanso entre sessões do mesmo grupo, e inclua recomendação de cardio e notas de progressão.`,
        ]
          .filter(Boolean)
          .join('\n'),
      },
    ],
    schema: PlanSchema,
  })

  // Validação no servidor: descarta ids fora do catálogo, dias repetidos e formatos inválidos.
  const usedDays = new Set<number>()
  const sessions = data.sessions
    .filter((s) => (usedDays.has(s.day_of_week) ? false : (usedDays.add(s.day_of_week), true)))
    .map((s) => ({ ...s, exercises: s.exercises.filter((e) => byId.has(e.exercise_id) && /^\d{1,3}(\s*-\s*\d{1,3})?$/.test(e.reps.trim())) }))
    .filter((s) => s.exercises.length > 0)
  if (sessions.length === 0) throw new HttpError(502, 'ai_invalid_output', 'Não foi possível montar uma ficha válida. Tente novamente.')

  const genId = await recordGeneration(admin, { userId, feature: 'workout', model: ai.model, status: 'success', output: { sessions: sessions.length }, inputTokens, outputTokens, cost, latencyMs: Date.now() - started })
  const { data: plan, error } = await admin
    .from('workout_plans')
    .insert({ user_id: userId, status: 'draft', name: data.name, goal: h.primary_goal ?? null, days_per_week: sessions.length, cardio: data.cardio, progression_notes: data.progression_notes + (safetyNote ? `\n\n${safetyNote}` : ''), ai_generation_id: genId })
    .select('id')
    .single()
  if (error) throw error
  const planId = (plan as { id: string }).id

  for (const [i, s] of sessions.sort((a, b) => a.day_of_week - b.day_of_week).entries()) {
    const { data: sess, error: sErr } = await admin
      .from('workout_sessions')
      .insert({ plan_id: planId, user_id: userId, day_of_week: s.day_of_week, name: s.name, focus: s.focus, sort_order: i })
      .select('id')
      .single()
    if (sErr) throw sErr
    const sessionId = (sess as { id: string }).id
    const { error: eErr } = await admin.from('workout_exercises').insert(
      s.exercises.map((e, j) => ({ session_id: sessionId, user_id: userId, exercise_id: e.exercise_id, sets: e.sets, reps: e.reps.replace(/\s+/g, ''), rest_s: e.rest_s, notes: e.notes || null, sort_order: j })),
    )
    if (eErr) throw eErr
  }
  return { plan_id: planId, sessions: sessions.length }
}

async function activatePlan(admin: SupabaseClient, userId: string, planId: string) {
  const { data: plan } = await admin.from('workout_plans').select('id, status').eq('id', planId).eq('user_id', userId).maybeSingle()
  if (!plan) throw new HttpError(404, 'not_found', 'Ficha não encontrada.')
  await admin.from('workout_plans').update({ status: 'archived' }).eq('user_id', userId).eq('status', 'active').neq('id', planId)
  const { error } = await admin.from('workout_plans').update({ status: 'active' }).eq('id', planId)
  if (error) throw error
  return { plan_id: planId }
}

async function substituteExercise(admin: SupabaseClient, userId: string, workoutExerciseId: string) {
  const { data: we } = await admin.from('workout_exercises').select('id, exercise_id, session_id').eq('id', workoutExerciseId).eq('user_id', userId).maybeSingle()
  if (!we) throw new HttpError(404, 'not_found', 'Exercício não encontrado na sua ficha.')
  const row = we as { id: string; exercise_id: string; session_id: string }
  const ctx = await loadUserContext(admin, userId)
  const all = await loadLibrary(admin)
  const library = compatibleExercises(all, profileOf(ctx.health))
  const current = all.find((e) => e.id === row.exercise_id)
  if (!current) throw new HttpError(404, 'not_found', 'Exercício original indisponível.')
  const { data: siblings } = await admin.from('workout_exercises').select('exercise_id').eq('session_id', row.session_id)
  const inSession = new Set(((siblings ?? []) as { exercise_id: string }[]).map((s) => s.exercise_id))
  const candidates = library.filter((e) => e.muscle_group === current.muscle_group && !inSession.has(e.id))
  if (candidates.length === 0) throw new HttpError(409, 'no_alternative', 'Não há outro exercício compatível para esse grupo muscular na biblioteca.')
  // Prioriza maior sobreposição de músculos secundários; desempate aleatório para variar.
  const score = (e: Exercise) => e.secondary_muscles.filter((m) => current.secondary_muscles.includes(m)).length + Math.random() * 0.5
  const pick = candidates.sort((a, b) => score(b) - score(a))[0]!
  const { error } = await admin.from('workout_exercises').update({ exercise_id: pick.id }).eq('id', row.id)
  if (error) throw error
  return { exercise_id: pick.id, name: pick.name }
}

Deno.serve(
  createHandler('generate-workout', async (req) => {
    const user = await requireUser(req)
    const body = Body.parse(await readJson(req))
    const admin = adminClient()
    switch (body.action) {
      case 'generate_plan':
        return ok(req, await generatePlan(admin, user.id, body.notes))
      case 'activate_plan':
        return ok(req, await activatePlan(admin, user.id, body.plan_id))
      case 'substitute_exercise':
        return ok(req, await substituteExercise(admin, user.id, body.workout_exercise_id))
    }
  }),
)
