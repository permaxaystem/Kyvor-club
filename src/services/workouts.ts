import { requireSupabase } from '@/lib/supabase'
import { invokeEdgeFunction } from '@/services/edgeFunctions'
import type { WorkoutLogRow, WorkoutPlanRow } from '@/types/domain'

const PLAN_SELECT = '*, workout_sessions(*, workout_exercises(*, exercises(*, exercise_videos(*))))'

function sortPlan(plan: WorkoutPlanRow | null): WorkoutPlanRow | null {
  if (!plan) return null
  plan.workout_sessions?.sort((a, b) => a.sort_order - b.sort_order)
  plan.workout_sessions?.forEach((s) => s.workout_exercises?.sort((a, b) => a.sort_order - b.sort_order))
  return plan
}

export async function getActiveWorkoutPlan(userId: string): Promise<WorkoutPlanRow | null> {
  const { data, error } = await requireSupabase().from('workout_plans').select(PLAN_SELECT).eq('user_id', userId).eq('status', 'active').maybeSingle()
  if (error) throw error
  return sortPlan(data as WorkoutPlanRow | null)
}

export async function getWorkoutPlan(planId: string): Promise<WorkoutPlanRow | null> {
  const { data, error } = await requireSupabase().from('workout_plans').select(PLAN_SELECT).eq('id', planId).maybeSingle()
  if (error) throw error
  return sortPlan(data as WorkoutPlanRow | null)
}

export async function listWorkoutPlans(userId: string): Promise<WorkoutPlanRow[]> {
  const { data, error } = await requireSupabase().from('workout_plans').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(20)
  if (error) throw error
  return (data ?? []) as WorkoutPlanRow[]
}

export const generateWorkoutPlan = (notes?: string) => invokeEdgeFunction<{ plan_id: string; sessions: number }>('generate-workout', { action: 'generate_plan', ...(notes ? { notes } : {}) })
export const activateWorkoutPlan = (planId: string) => invokeEdgeFunction<{ plan_id: string }>('generate-workout', { action: 'activate_plan', plan_id: planId })
export const substituteExercise = (workoutExerciseId: string) =>
  invokeEdgeFunction<{ exercise_id: string; name: string }>('generate-workout', { action: 'substitute_exercise', workout_exercise_id: workoutExerciseId })

export interface SetInput {
  set_number: number
  reps: number | null
  load_kg: number | null
  rpe: number | null
  completed: boolean
}

export async function logExerciseSets(userId: string, args: { workoutExerciseId: string | null; exerciseId: string; date: string; sets: SetInput[]; notes?: string }) {
  if (args.sets.length === 0) return
  const { error } = await requireSupabase()
    .from('workout_logs')
    .insert(
      args.sets.map((s) => ({
        user_id: userId,
        workout_exercise_id: args.workoutExerciseId,
        exercise_id: args.exerciseId,
        performed_on: args.date,
        notes: args.notes?.slice(0, 500) || null,
        ...s,
      })),
    )
  if (error) throw error
}

export async function listWorkoutLogs(userId: string, since: string, exerciseId?: string): Promise<WorkoutLogRow[]> {
  let q = requireSupabase().from('workout_logs').select('*').eq('user_id', userId).gte('performed_on', since)
  if (exerciseId) q = q.eq('exercise_id', exerciseId)
  const { data, error } = await q.order('performed_on').order('set_number').limit(2000)
  if (error) throw error
  return (data ?? []) as WorkoutLogRow[]
}

export async function deleteWorkoutLogs(userId: string, exerciseId: string, date: string) {
  const { error } = await requireSupabase().from('workout_logs').delete().eq('user_id', userId).eq('exercise_id', exerciseId).eq('performed_on', date)
  if (error) throw error
}

export async function listExercisesByIds(ids: string[]) {
  if (ids.length === 0) return []
  const { data, error } = await requireSupabase().from('exercises').select('id, name, muscle_group').in('id', ids)
  if (error) throw error
  return (data ?? []) as { id: string; name: string; muscle_group: string }[]
}

/** URL assinada e temporária (1 h) para vídeo do bucket privado. Exige assinatura ativa (política de storage). */
export async function getVideoUrl(storagePath: string): Promise<string> {
  const { data, error } = await requireSupabase().storage.from('exercise-videos').createSignedUrl(storagePath, 3600)
  if (error || !data?.signedUrl) throw error ?? new Error('Vídeo indisponível')
  return data.signedUrl
}
