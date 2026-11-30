import type { SupabaseClient } from '@supabase/supabase-js'

/** Lê configurações administrativas (tabela admin_settings) com cache por invocação. */
export async function loadSettings(admin: SupabaseClient): Promise<Map<string, unknown>> {
  const { data, error } = await admin.from('admin_settings').select('key, value')
  if (error) throw error
  return new Map((data ?? []).map((r: { key: string; value: unknown }) => [r.key, r.value]))
}

export function setting<T>(settings: Map<string, unknown>, key: string, fallback: T): T {
  const v = settings.get(key)
  return v === undefined || v === null ? fallback : (v as T)
}
