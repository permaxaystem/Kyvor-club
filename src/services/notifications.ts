import { requireSupabase } from '@/lib/supabase'
import { env } from '@/lib/env'
import type { NotificationRow, NotificationSettingsRow } from '@/types/domain'

export const NOTIFICATION_KINDS = [
  { key: 'meals', label: 'Refeições', defaultTimes: ['07:30', '12:30', '19:30'] },
  { key: 'hydration', label: 'Hidratação', defaultTimes: ['10:00', '15:00'] },
  { key: 'workout', label: 'Treino', defaultTimes: ['18:00'] },
  { key: 'cardio', label: 'Cardio', defaultTimes: ['07:00'] },
  { key: 'checklist', label: 'Checklist diário', defaultTimes: ['21:00'] },
  { key: 'weigh_in', label: 'Registro de peso', defaultTimes: ['07:00'] },
  { key: 'weekly_review', label: 'Revisão semanal', defaultTimes: ['10:00'] },
] as const

export type NotificationKindKey = (typeof NOTIFICATION_KINDS)[number]['key']

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export async function loadNotificationSettings(userId: string) {
  const db = requireSupabase()
  const [s, p] = await Promise.all([
    db.from('notification_settings').select('*').eq('user_id', userId).maybeSingle(),
    db.from('profiles').select('quiet_hours_start, quiet_hours_end').eq('id', userId).single(),
  ])
  if (s.error) throw s.error
  if (p.error) throw p.error
  return {
    settings: (s.data ?? { user_id: userId, push_enabled: false, in_app_enabled: true, preferences: {} }) as NotificationSettingsRow,
    quiet: p.data as { quiet_hours_start: string | null; quiet_hours_end: string | null },
  }
}

export async function saveNotificationSettings(userId: string, settings: Partial<NotificationSettingsRow>, quiet?: { start: string; end: string }) {
  const db = requireSupabase()
  const { error } = await db.from('notification_settings').upsert({ ...settings, user_id: userId })
  if (error) throw error
  if (quiet) {
    const r = await db.from('profiles').update({ quiet_hours_start: quiet.start, quiet_hours_end: quiet.end }).eq('id', userId)
    if (r.error) throw r.error
  }
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/** Pede autorização ao navegador e registra a inscrição de push. Nunca envia sem autorização. */
export async function enablePush(userId: string): Promise<'granted' | 'denied' | 'unsupported' | 'not_configured'> {
  if (!pushSupported()) return 'unsupported'
  if (!env.VITE_VAPID_PUBLIC_KEY) return 'not_configured'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return 'denied'
  const reg = await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(env.VITE_VAPID_PUBLIC_KEY) }))
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
  const db = requireSupabase()
  const { error } = await db
    .from('push_subscriptions')
    .upsert({ user_id: userId, endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, user_agent: navigator.userAgent.slice(0, 200) }, { onConflict: 'endpoint' })
  if (error) throw error
  await saveNotificationSettings(userId, { push_enabled: true })
  return 'granted'
}

export async function disablePush(userId: string) {
  if (pushSupported()) {
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (sub) {
      await requireSupabase().from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
      await sub.unsubscribe()
    }
  }
  await saveNotificationSettings(userId, { push_enabled: false })
}

export async function listNotifications(userId: string, limit = 20): Promise<NotificationRow[]> {
  const { data, error } = await requireSupabase()
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .lte('scheduled_for', new Date().toISOString())
    .order('scheduled_for', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []) as NotificationRow[]
}

export async function markNotificationRead(id: string) {
  await requireSupabase().from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id)
}
