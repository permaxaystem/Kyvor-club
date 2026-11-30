/**
 * Edge Function: analyze-progress
 * Relatório de progresso escrito pela IA a partir de dados AGREGADOS do período (7 ou 30 dias):
 * peso, medidas, adesão alimentar, treinos, hidratação e consistência da rotina.
 * Não usa fotos e nunca estima percentual de gordura. Sugestões apenas comportamentais.
 */
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createHandler } from '../_shared/handler.ts'
import { ok, readJson } from '../_shared/http.ts'
import { adminClient, requireUser } from '../_shared/supabase.ts'
import { callStructured, guardAi, recordGeneration } from '../_shared/ai.ts'
import { todayBR } from '../_shared/dates.ts'
import { consistencyIndex } from '../_shared/engine/habits.ts'

const Body = z.object({ period: z.union([z.literal(7), z.literal(30)]) })
const Report = z.object({
  summary: z.string().max(800),
  highlights: z.array(z.string().max(200)).max(5),
  attention_points: z.array(z.string().max(200)).max(5),
  suggestions: z.array(z.string().max(200)).max(5),
})

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export async function aggregate(admin: SupabaseClient, userId: string, period: number) {
  const today = todayBR()
  const from = addDays(today, -(period - 1))
  const [metrics, food, targets, water, hydration, workouts, tasks, taskLogs, health] = await Promise.all([
    admin.from('body_metrics').select('measured_on, weight_kg, waist_cm').eq('user_id', userId).gte('measured_on', addDays(from, -30)).order('measured_on'),
    admin.from('food_logs').select('log_date, kcal, protein_g').eq('user_id', userId).gte('log_date', from),
    admin.from('nutrition_targets').select('target_kcal, protein_g').eq('user_id', userId).eq('is_current', true).maybeSingle(),
    admin.from('hydration_logs').select('log_date, amount_ml').eq('user_id', userId).gte('log_date', from),
    admin.from('hydration_settings').select('daily_goal_ml').eq('user_id', userId).maybeSingle(),
    admin.from('workout_logs').select('performed_on').eq('user_id', userId).gte('performed_on', from),
    admin.from('daily_tasks').select('id').eq('user_id', userId).eq('is_active', true),
    admin.from('daily_task_logs').select('log_date').eq('user_id', userId).gte('log_date', from),
    admin.from('health_profiles').select('primary_goal, target_weight_kg').eq('user_id', userId).maybeSingle(),
  ])
  const byDay = <T extends Record<string, unknown>>(rows: T[], dateKey: keyof T, valKey: keyof T) => {
    const m = new Map<string, number>()
    for (const r of rows) m.set(String(r[dateKey]), (m.get(String(r[dateKey])) ?? 0) + Number(r[valKey]))
    return m
  }
  const mm = (metrics.data ?? []) as { measured_on: string; weight_kg: number | null; waist_cm: number | null }[]
  const weightsIn = mm.filter((m) => m.weight_kg != null && m.measured_on >= from)
  const before = mm.filter((m) => m.weight_kg != null && m.measured_on < from).at(-1)
  const startW = before?.weight_kg ?? weightsIn[0]?.weight_kg ?? null
  const endW = weightsIn.at(-1)?.weight_kg ?? null
  const kcal = byDay((food.data ?? []) as { log_date: string; kcal: number }[], 'log_date', 'kcal')
  const prot = byDay((food.data ?? []) as { log_date: string; protein_g: number }[], 'log_date', 'protein_g')
  const t = targets.data as { target_kcal: number; protein_g: number } | null
  const w = byDay((water.data ?? []) as { log_date: string; amount_ml: number }[], 'log_date', 'amount_ml')
  const goalMl = (hydration.data as { daily_goal_ml?: number } | null)?.daily_goal_ml ?? 2000
  const activeTasks = (tasks.data ?? []).length
  const logsByDay = new Map<string, number>()
  for (const l of (taskLogs.data ?? []) as { log_date: string }[]) logsByDay.set(l.log_date, (logsByDay.get(l.log_date) ?? 0) + 1)
  const ratios = activeTasks ? [...logsByDay.entries()].map(([date, n]) => ({ date, ratio: Math.min(1, n / activeTasks) })) : []
  const avg = (vals: number[]) => (vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null)
  const kcalDays = [...kcal.values()]
  return {
    period_days: period,
    goal: (health.data as { primary_goal?: string } | null)?.primary_goal ?? null,
    target_weight_kg: (health.data as { target_weight_kg?: number } | null)?.target_weight_kg ?? null,
    weight_start_kg: startW != null ? Number(startW) : null,
    weight_end_kg: endW != null ? Number(endW) : null,
    weigh_ins: weightsIn.length,
    waist_change_cm: (() => {
      const ws = mm.filter((m) => m.waist_cm != null && m.measured_on >= from)
      return ws.length > 1 ? Math.round((Number(ws.at(-1)!.waist_cm) - Number(ws[0]!.waist_cm)) * 10) / 10 : null
    })(),
    food_logged_days: kcal.size,
    avg_kcal: avg(kcalDays),
    target_kcal: t?.target_kcal ?? null,
    days_within_10pct_of_kcal_target: t ? kcalDays.filter((k) => Math.abs(k - t.target_kcal) <= t.target_kcal * 0.1).length : null,
    avg_protein_g: avg([...prot.values()]),
    target_protein_g: t?.protein_g ?? null,
    workout_days: new Set(((workouts.data ?? []) as { performed_on: string }[]).map((x) => x.performed_on)).size,
    avg_water_ml: avg([...w.values()]),
    water_goal_ml: goalMl,
    days_water_goal_met: [...w.values()].filter((v) => v >= goalMl).length,
    checklist_consistency_pct: consistencyIndex(ratios, today, period),
  }
}

Deno.serve(
  createHandler('analyze-progress', async (req) => {
    const user = await requireUser(req)
    const { period } = Body.parse(await readJson(req))
    const admin = adminClient()
    const ai = await guardAi(admin, user.id, 'progress')
    const stats = await aggregate(admin, user.id, period)
    const started = Date.now()
    const { data, inputTokens, outputTokens, cost } = await callStructured({
      ctx: ai,
      feature: 'progress',
      maxTokens: 1500,
      system:
        'Você escreve relatórios de progresso motivadores e honestos a partir de estatísticas agregadas. ' +
        'Use somente os números fornecidos (null = sem dados; diga que faltam registros em vez de supor). ' +
        'Não estime percentual de gordura, não diagnostique e não sugira medicamentos ou suplementos. ' +
        'Sugestões devem ser comportamentais e específicas (registro, sono, hidratação, regularidade dos treinos, proteína).',
      messages: [{ role: 'user', content: `Estatísticas do período (JSON):\n${JSON.stringify(stats)}` }],
      schema: Report,
    })
    await recordGeneration(admin, { userId: user.id, feature: 'progress', model: ai.model, status: 'success', output: { ...data, stats }, inputTokens, outputTokens, cost, latencyMs: Date.now() - started })
    return ok(req, { report: data, stats })
  }),
)
