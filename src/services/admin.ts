import { requireSupabase } from '@/lib/supabase'
import { invokeEdgeFunction } from '@/services/edgeFunctions'
import type { CouponRow, ExerciseRow, ExerciseVideoRow, FoodRow, PaymentRow, PlanRow, SubscriptionRow } from '@/types/domain'

const db = () => requireSupabase()
const unwrap = <T>(r: { data: unknown; error: unknown }): T => {
  if (r.error) throw r.error
  return r.data as T
}

/* ------------------------------ Visão geral ------------------------------ */
export interface AdminMetrics {
  users_total: number
  users_new_30d: number
  users_blocked: number
  subscribers_active: number
  subscribers_trialing: number
  subscribers_grace: number
  mrr_cents: number
  cancellations_30d: number
  revenue_30d_cents: number
  payments_failed_30d: number
  webhooks_failed: number
  ai_calls_30d: number
  ai_cost_30d_usd: number
  ai_cost_today_usd: number
  ai_errors_30d: number
  signups_by_day: { day: string; n: number }[]
  revenue_by_day: { day: string; cents: number }[]
  ai_by_feature: { feature: string; calls: number; cost_usd: number; errors: number }[]
}
export const getAdminMetrics = async () => unwrap<AdminMetrics>(await db().rpc('admin_metrics'))

/* ------------------------------ Usuários ------------------------------ */
export interface AdminUserRow {
  id: string
  full_name: string | null
  email: string | null
  role: 'member' | 'admin'
  status: 'active' | 'blocked'
  onboarding_completed: boolean
  created_at: string
  subscription_status: SubscriptionRow['status'] | null
  plan_name: string | null
  ai_cost_30d_usd: number
  total: number
  /** Acesso atual liberado pelo admin, sem cobrança. */
  courtesy_active?: boolean
  /** Fim da cortesia; null = sem prazo. */
  courtesy_until?: string | null
}
export const searchUsers = async (q: string, limit = 25, offset = 0) => unwrap<AdminUserRow[]>(await db().rpc('admin_users', { q: q.trim() || null, lim: limit, off: offset }))
export async function setUserAccess(userId: string, role: 'member' | 'admin', status: 'active' | 'blocked') {
  const { error } = await db().rpc('admin_set_user_access', { target: userId, new_role: role, new_status: status })
  if (error) throw error
}

/* ------------------------------ Acesso cortesia ------------------------------ */
export interface CourtesyInviteInput {
  email: string
  fullName?: string
  planId: string
  /** Duração em meses; null = sem prazo (até revogar). */
  months: number | null
}
export interface CourtesyInviteResult { user_id: string; existing: boolean; invite_sent: boolean }

/** Libera acesso sem cobrança e, se a conta não existir, envia o convite por e-mail (Edge Function). */
export const inviteCourtesyUser = (input: CourtesyInviteInput) =>
  invokeEdgeFunction<CourtesyInviteResult>('admin-invite-user', {
    action: 'invite',
    email: input.email,
    full_name: input.fullName || undefined,
    plan_id: input.planId,
    months: input.months,
  })

export async function revokeCourtesy(userId: string) {
  const { error } = await db().rpc('admin_revoke_courtesy', { target: userId })
  if (error) throw error
}

/* ------------------------------ Comercial ------------------------------ */
export const listAllPlans = async () => unwrap<PlanRow[]>(await db().from('subscription_plans').select('*').order('sort_order').order('created_at'))
export async function savePlan(plan: Partial<PlanRow> & { id?: string }) {
  const { id, ...rest } = plan
  const r = id ? await db().from('subscription_plans').update(rest).eq('id', id) : await db().from('subscription_plans').insert(rest)
  if (r.error) throw r.error
}
export const listCoupons = async () => unwrap<CouponRow[]>(await db().from('coupons').select('*').order('created_at', { ascending: false }))
export async function saveCoupon(c: Partial<CouponRow> & { id?: string }) {
  const { id, ...rest } = c
  const r = id ? await db().from('coupons').update(rest).eq('id', id) : await db().from('coupons').insert(rest)
  if (r.error) throw r.error
}
export async function listSubscriptions(status?: string) {
  let q = db().from('subscriptions').select('*, subscription_plans(name, interval)').order('created_at', { ascending: false }).limit(200)
  if (status) q = q.eq('status', status)
  const subs = unwrap<SubscriptionRow[]>(await q)
  const ids = [...new Set(subs.map((s) => s.user_id))]
  const people = ids.length ? unwrap<{ id: string; full_name: string | null; email: string | null }[]>(await db().from('profiles').select('id, full_name, email').in('id', ids)) : []
  const byId = new Map(people.map((p) => [p.id, p]))
  return subs.map((s) => ({ ...s, profile: byId.get(s.user_id) ?? null }))
}
export async function listPayments(status?: string) {
  let q = db().from('payments').select('*').order('created_at', { ascending: false }).limit(200)
  if (status) q = q.eq('status', status)
  return unwrap<PaymentRow[]>(await q)
}
export interface WebhookEventRow { id: string; provider: string; event_key: string; topic: string | null; resource_id: string | null; status: string; error: string | null; received_at: string; processed_at: string | null }
export const listWebhookEvents = async () => unwrap<WebhookEventRow[]>(await db().from('webhook_events').select('*').order('received_at', { ascending: false }).limit(100))

/* ------------------------------ Conteúdo ------------------------------ */
export async function listFoodsAdmin(q: string, limit = 50) {
  let query = db().from('food_database').select('*').is('owner_id', null).order('name').limit(limit)
  if (q.trim()) query = query.ilike('name', `%${q.trim().replace(/[%_]/g, '')}%`)
  return unwrap<FoodRow[]>(await query)
}
export async function saveFood(f: Partial<FoodRow> & { id?: string }) {
  const { id, ...rest } = f
  if (!id && !rest.source) throw new Error('Informe a fonte dos dados nutricionais.')
  const r = id ? await db().from('food_database').update(rest).eq('id', id) : await db().from('food_database').insert({ ...rest, owner_id: null })
  if (r.error) throw r.error
}
export async function countFoods() {
  const { count, error } = await db().from('food_database').select('id', { count: 'exact', head: true }).is('owner_id', null).eq('is_active', true)
  if (error) throw error
  return count ?? 0
}

export const listExercisesAdmin = async () => unwrap<ExerciseRow[]>(await db().from('exercises').select('*, exercise_videos(id, title)').order('muscle_group').order('name'))
export async function saveExercise(e: Partial<ExerciseRow> & { id?: string }) {
  const { id, exercise_videos: _v, ...rest } = e
  const r = id ? await db().from('exercises').update(rest).eq('id', id) : await db().from('exercises').insert(rest)
  if (r.error) throw r.error
}

export const listVideos = async () => unwrap<ExerciseVideoRow[]>(await db().from('exercise_videos').select('*').order('category').order('sort_order'))

const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime']
const MAX_VIDEO = 200 * 1024 * 1024
function videoPath(category: string, file: File) {
  const ext = file.type === 'video/webm' ? 'webm' : file.type === 'video/quicktime' ? 'mov' : 'mp4'
  return `${category}/${crypto.randomUUID()}.${ext}`
}
function checkVideo(file: File) {
  if (!VIDEO_TYPES.includes(file.type)) throw new Error('Envie um vídeo MP4, WEBM ou MOV.')
  if (file.size > MAX_VIDEO) throw new Error('O vídeo deve ter no máximo 200 MB.')
}

export async function uploadVideo(meta: Pick<ExerciseVideoRow, 'title' | 'category' | 'difficulty'> & Partial<ExerciseVideoRow>, file: File, onProgress?: (msg: string) => void) {
  checkVideo(file)
  const path = videoPath(meta.category, file)
  onProgress?.('Enviando vídeo…')
  const up = await db().storage.from('exercise-videos').upload(path, file, { contentType: file.type, upsert: false })
  if (up.error) throw up.error
  const { id: _id, ...rest } = meta
  const r = await db().from('exercise_videos').insert({ ...rest, storage_path: path })
  if (r.error) {
    await db().storage.from('exercise-videos').remove([path])
    throw r.error
  }
}

export async function replaceVideoFile(video: ExerciseVideoRow, file: File) {
  checkVideo(file)
  const path = videoPath(video.category, file)
  const up = await db().storage.from('exercise-videos').upload(path, file, { contentType: file.type, upsert: false })
  if (up.error) throw up.error
  const r = await db().from('exercise_videos').update({ storage_path: path }).eq('id', video.id)
  if (r.error) {
    await db().storage.from('exercise-videos').remove([path])
    throw r.error
  }
  await db().storage.from('exercise-videos').remove([video.storage_path])
}

export async function updateVideo(id: string, patch: Partial<ExerciseVideoRow>) {
  const { error } = await db().from('exercise_videos').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteVideo(video: ExerciseVideoRow) {
  const { error } = await db().from('exercise_videos').delete().eq('id', video.id)
  if (error) throw error
  await db().storage.from('exercise-videos').remove([video.storage_path])
}

/* ------------------------------ IA e configurações ------------------------------ */
export interface SettingRow { key: string; value: unknown; description: string | null; updated_at: string }
export const listSettings = async () => unwrap<SettingRow[]>(await db().from('admin_settings').select('*').order('key'))
export async function saveSetting(key: string, value: unknown, userId: string) {
  const { error } = await db().from('admin_settings').upsert({ key, value, updated_by: userId, updated_at: new Date().toISOString() })
  if (error) throw error
}

export interface AiUsageRow { id: string; user_id: string | null; feature: string; model: string; status: string; error_code: string | null; input_tokens: number; output_tokens: number; cost_usd: number; latency_ms: number | null; created_at: string }
export const listAiUsage = async () => unwrap<AiUsageRow[]>(await db().from('ai_usage').select('*').order('created_at', { ascending: false }).limit(100))

export interface MaterialRow { id: string; title: string; category: string; body: string; is_published: boolean; created_at: string }
export const listMaterials = async () => unwrap<MaterialRow[]>(await db().from('educational_materials').select('*').order('created_at', { ascending: false }))
export async function saveMaterial(m: Partial<MaterialRow> & { id?: string }) {
  const { id, ...rest } = m
  const r = id ? await db().from('educational_materials').update(rest).eq('id', id) : await db().from('educational_materials').insert(rest)
  if (r.error) throw r.error
}
export async function deleteMaterial(id: string) {
  const { error } = await db().from('educational_materials').delete().eq('id', id)
  if (error) throw error
}

export interface AuditRow { id: number; actor_id: string | null; action: string; entity: string; entity_id: string | null; metadata: Record<string, unknown>; created_at: string }
export const listAuditLogs = async (entity?: string) => {
  let q = db().from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100)
  if (entity) q = q.eq('entity', entity)
  return unwrap<AuditRow[]>(await q)
}
