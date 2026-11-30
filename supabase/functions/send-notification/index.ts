/**
 * Edge Function: send-notification
 *  - dispatch (agendador, a cada 15 min): cria lembretes in-app conforme as preferências de cada usuário
 *    e envia Web Push (VAPID) a quem autorizou, respeitando o horário de silêncio.
 *    Autenticação: cabeçalho `x-cron-secret` = CRON_SECRET (nunca exposto ao navegador).
 *  - test (usuário autenticado): envia um push de teste para os próprios dispositivos.
 * Idempotente: índice único (user_id, kind, scheduled_for) impede lembretes duplicados.
 */
import webpush from 'web-push'
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createHandler } from '../_shared/handler.ts'
import { HttpError, ok, readJson } from '../_shared/http.ts'
import { adminClient, requireUser } from '../_shared/supabase.ts'
import { requireSecret } from '../_shared/env.ts'
import { log } from '../_shared/logger.ts'
import { todayBR } from '../_shared/dates.ts'
import { dueTimes, hydrationSlot, inQuietHours, KIND_BY_PREF, REMINDER_COPY } from '../_shared/engine/reminders.ts'

const WINDOW_MIN = 15
const Body = z.discriminatedUnion('action', [z.object({ action: z.literal('dispatch') }), z.object({ action: z.literal('test') })])

function configureVapid() {
  webpush.setVapidDetails(requireSecret('VAPID_SUBJECT'), requireSecret('VITE_VAPID_PUBLIC_KEY'), requireSecret('VAPID_PRIVATE_KEY'))
}

function nowBR(): { minutes: number; date: string } {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date())
  const [h, m] = parts.split(':').map(Number)
  return { minutes: (h ?? 0) * 60 + (m ?? 0), date: todayBR() }
}

/** "YYYY-MM-DD" + "HH:MM" em Brasília → ISO UTC (Brasil sem horário de verão desde 2019: UTC-3). */
const slotIso = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00-03:00`).toISOString()

interface Sub { id: string; endpoint: string; p256dh: string; auth: string }

async function pushTo(admin: SupabaseClient, subs: Sub[], payload: { title: string; body: string; url: string; tag: string }) {
  let sent = 0
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 3600, urgency: 'normal' })
      sent++
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode
      // Inscrição expirada/revogada: remove para não tentar de novo.
      if (status === 404 || status === 410) await admin.from('push_subscriptions').delete().eq('id', s.id)
      else log('warn', 'send-notification', 'push_failed', { status: status ?? null })
    }
  }
  return sent
}

async function dispatch(admin: SupabaseClient) {
  const { minutes, date } = nowBR()
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay() // 0 = domingo
  const [settingsRes, profilesRes, hydrationRes] = await Promise.all([
    admin.from('notification_settings').select('user_id, push_enabled, in_app_enabled, preferences').or('push_enabled.eq.true,in_app_enabled.eq.true').limit(10000),
    admin.from('profiles').select('id, status, quiet_hours_start, quiet_hours_end').eq('status', 'active').limit(10000),
    admin.from('hydration_settings').select('user_id, reminders_enabled, reminder_interval_min, reminder_start, reminder_end').eq('reminders_enabled', true).limit(10000),
  ])
  if (settingsRes.error) throw settingsRes.error
  const profiles = new Map(((profilesRes.data ?? []) as { id: string; quiet_hours_start: string | null; quiet_hours_end: string | null }[]).map((p) => [p.id, p]))
  const hydration = new Map(((hydrationRes.data ?? []) as { user_id: string; reminder_interval_min: number; reminder_start: string; reminder_end: string }[]).map((h) => [h.user_id, h]))

  type Pending = { user_id: string; kind: string; title: string; body: string; url: string; scheduled_for: string; push: boolean }
  const pending: Pending[] = []
  for (const s of (settingsRes.data ?? []) as { user_id: string; push_enabled: boolean; in_app_enabled: boolean; preferences: Record<string, { enabled?: boolean; times?: string[] }> }[]) {
    const p = profiles.get(s.user_id)
    if (!p) continue // bloqueado ou inexistente
    if (inQuietHours(minutes, p.quiet_hours_start, p.quiet_hours_end)) continue
    for (const [pref, cfg] of Object.entries(s.preferences ?? {})) {
      if (!cfg?.enabled || !KIND_BY_PREF[pref] || pref === 'hydration') continue
      if (pref === 'weekly_review' && dow !== 0) continue // revisão semanal aos domingos
      for (const t of dueTimes(cfg.times ?? [], minutes, WINDOW_MIN)) {
        const c = REMINDER_COPY[pref]!
        pending.push({ user_id: s.user_id, kind: KIND_BY_PREF[pref]!, ...c, scheduled_for: slotIso(date, t), push: s.push_enabled })
      }
    }
    const h = hydration.get(s.user_id)
    const hydPref = s.preferences?.hydration
    if (h && hydPref?.enabled !== false) {
      const slot = hydrationSlot(minutes, h.reminder_start.slice(0, 5), h.reminder_end.slice(0, 5), h.reminder_interval_min, WINDOW_MIN)
      if (slot) pending.push({ user_id: s.user_id, kind: 'hydration', ...REMINDER_COPY.hydration!, scheduled_for: slotIso(date, slot), push: s.push_enabled })
    }
  }
  if (pending.length === 0) return { created: 0, pushed: 0 }

  // Inserção idempotente: só retorna as linhas realmente criadas nesta execução.
  const { data: created, error } = await admin
    .from('notifications')
    .upsert(pending.map(({ push: _push, ...n }) => n), { onConflict: 'user_id,kind,scheduled_for', ignoreDuplicates: true })
    .select('id, user_id, kind, title, body, url')
  if (error) throw error
  const rows = (created ?? []) as { id: string; user_id: string; kind: string; title: string; body: string; url: string }[]

  const pushUsers = new Set(pending.filter((p) => p.push).map((p) => p.user_id))
  const toPush = rows.filter((r) => pushUsers.has(r.user_id))
  let pushed = 0
  if (toPush.length) {
    configureVapid()
    const { data: subs } = await admin.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth').in('user_id', [...new Set(toPush.map((r) => r.user_id))])
    const byUser = new Map<string, Sub[]>()
    for (const s of (subs ?? []) as (Sub & { user_id: string })[]) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s])
    for (const r of toPush) {
      const n = await pushTo(admin, byUser.get(r.user_id) ?? [], { title: r.title, body: r.body, url: r.url, tag: r.kind })
      if (n > 0) {
        pushed += n
        await admin.from('notifications').update({ sent_at: new Date().toISOString() }).eq('id', r.id)
      }
    }
  }
  return { created: rows.length, pushed }
}

async function sendTest(admin: SupabaseClient, userId: string) {
  configureVapid()
  const { data: subs } = await admin.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId)
  if (!subs?.length) throw new HttpError(409, 'no_subscription', 'Ative as notificações neste dispositivo primeiro.')
  const sent = await pushTo(admin, subs as Sub[], { title: 'KYVOR CLUB', body: 'Notificações ativadas com sucesso.', url: '/dashboard', tag: 'test' })
  return { sent }
}

Deno.serve(
  createHandler('send-notification', async (req) => {
    const body = Body.parse(await readJson(req))
    const admin = adminClient()
    if (body.action === 'dispatch') {
      const secret = req.headers.get('x-cron-secret')
      const expected = requireSecret('CRON_SECRET')
      if (!secret || secret.length !== expected.length || !timingSafeEqual(secret, expected)) throw new HttpError(401, 'unauthorized', 'Não autorizado.')
      return ok(req, await dispatch(admin))
    }
    const user = await requireUser(req)
    return ok(req, await sendTest(admin, user.id))
  }),
)

function timingSafeEqual(a: string, b: string): boolean {
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}
