import { requireSupabase } from '@/lib/supabase'
import type { HydrationLogRow, HydrationSettingsRow } from '@/types/domain'

export const QUICK_AMOUNTS = [200, 300, 500, 750] as const

export async function getHydrationSettings(userId: string): Promise<HydrationSettingsRow> {
  const { data, error } = await requireSupabase().from('hydration_settings').select('*').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return (data ?? { user_id: userId, daily_goal_ml: 2000, goal_source: 'default', reminders_enabled: false, reminder_interval_min: 90, reminder_start: '08:00', reminder_end: '21:00' }) as HydrationSettingsRow
}

export async function saveHydrationSettings(userId: string, patch: Partial<Omit<HydrationSettingsRow, 'user_id'>>) {
  const { error } = await requireSupabase().from('hydration_settings').upsert({ ...patch, user_id: userId })
  if (error) throw error
}

export async function listHydrationLogs(userId: string, from: string, to = from): Promise<HydrationLogRow[]> {
  const { data, error } = await requireSupabase().from('hydration_logs').select('*').eq('user_id', userId).gte('log_date', from).lte('log_date', to).order('logged_at')
  if (error) throw error
  return (data ?? []) as HydrationLogRow[]
}

export async function addWater(userId: string, amountMl: number, date: string) {
  const amount = Math.round(amountMl)
  if (!Number.isFinite(amount) || amount < 10 || amount > 3000) throw new Error('Informe entre 10 ml e 3.000 ml.')
  const { error } = await requireSupabase().from('hydration_logs').insert({ user_id: userId, amount_ml: amount, log_date: date })
  if (error) throw error
}

export async function deleteHydrationLog(id: string) {
  const { error } = await requireSupabase().from('hydration_logs').delete().eq('id', id)
  if (error) throw error
}

export function totalByDay(logs: HydrationLogRow[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const l of logs) m.set(l.log_date, (m.get(l.log_date) ?? 0) + l.amount_ml)
  return m
}
