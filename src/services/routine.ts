import { requireSupabase } from '@/lib/supabase'
import type { DailyTaskLogRow, DailyTaskRow } from '@/types/domain'

export async function listTasks(userId: string, includeInactive = false): Promise<DailyTaskRow[]> {
  let q = requireSupabase().from('daily_tasks').select('*').eq('user_id', userId)
  if (!includeInactive) q = q.eq('is_active', true)
  const { data, error } = await q.order('sort_order').order('created_at')
  if (error) throw error
  return (data ?? []) as DailyTaskRow[]
}

export async function addTask(userId: string, title: string) {
  const t = title.trim()
  if (t.length < 1 || t.length > 80) throw new Error('O título deve ter entre 1 e 80 caracteres.')
  const { error } = await requireSupabase().from('daily_tasks').insert({ user_id: userId, title: t, icon: 'check', sort_order: 100 })
  if (error) throw error
}

export async function setTaskActive(taskId: string, active: boolean) {
  const { error } = await requireSupabase().from('daily_tasks').update({ is_active: active }).eq('id', taskId)
  if (error) throw error
}

/** Tarefas personalizadas são excluídas; as do sistema apenas desativadas. */
export async function removeTask(task: DailyTaskRow) {
  if (task.system_key) return setTaskActive(task.id, false)
  const { error } = await requireSupabase().from('daily_tasks').delete().eq('id', task.id)
  if (error) throw error
}

export async function listTaskLogs(userId: string, from: string, to: string): Promise<DailyTaskLogRow[]> {
  const { data, error } = await requireSupabase().from('daily_task_logs').select('*').eq('user_id', userId).gte('log_date', from).lte('log_date', to)
  if (error) throw error
  return (data ?? []) as DailyTaskLogRow[]
}

export async function setTaskDone(userId: string, taskId: string, date: string, done: boolean) {
  const db = requireSupabase()
  if (done) {
    const { error } = await db.from('daily_task_logs').upsert({ user_id: userId, task_id: taskId, log_date: date }, { onConflict: 'task_id,log_date', ignoreDuplicates: true })
    if (error) throw error
  } else {
    const { error } = await db.from('daily_task_logs').delete().eq('task_id', taskId).eq('log_date', date)
    if (error) throw error
  }
}

/** Conclusão diária (0–1) a partir dos registros e do número de tarefas ativas. */
export function dailyRatios(logs: DailyTaskLogRow[], activeCount: number): { date: string; ratio: number }[] {
  if (activeCount === 0) return []
  const m = new Map<string, number>()
  for (const l of logs) m.set(l.log_date, (m.get(l.log_date) ?? 0) + 1)
  return [...m.entries()].map(([date, n]) => ({ date, ratio: Math.min(1, n / activeCount) }))
}

/** Marca automaticamente uma tarefa do sistema (ex.: "water" ao bater a meta). Silencioso em caso de falha. */
export async function autoCompleteSystemTask(userId: string, systemKey: string, date: string) {
  const db = requireSupabase()
  const { data } = await db.from('daily_tasks').select('id').eq('user_id', userId).eq('system_key', systemKey).eq('is_active', true).maybeSingle()
  const id = (data as { id: string } | null)?.id
  if (id) await setTaskDone(userId, id, date, true).catch(() => undefined)
}
