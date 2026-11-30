import { requireSupabase } from '@/lib/supabase'
import type { BodyMetricRow, ProgressPhotoRow } from '@/types/domain'

export type MetricInput = Partial<Omit<BodyMetricRow, 'id' | 'user_id'>> & { measured_on: string }

export async function listBodyMetrics(userId: string, limit = 120): Promise<BodyMetricRow[]> {
  const { data, error } = await requireSupabase().from('body_metrics').select('*').eq('user_id', userId).order('measured_on', { ascending: true }).order('created_at').limit(limit)
  if (error) throw error
  return ((data ?? []) as BodyMetricRow[]).map((m) => ({
    ...m,
    ...Object.fromEntries((['weight_kg', 'waist_cm', 'abdomen_cm', 'hip_cm', 'chest_cm', 'arm_cm', 'thigh_cm', 'calf_cm'] as const).map((k) => [k, m[k] != null ? Number(m[k]) : null])),
  }))
}

export async function addBodyMetric(userId: string, input: MetricInput) {
  const db = requireSupabase()
  const { error } = await db.from('body_metrics').insert({ ...input, user_id: userId })
  if (error) throw error
  // Mantém o peso atual da anamnese sincronizado com a última pesagem.
  if (input.weight_kg != null) await db.from('health_profiles').update({ current_weight_kg: input.weight_kg }).eq('user_id', userId)
}

export async function deleteBodyMetric(id: string) {
  const { error } = await requireSupabase().from('body_metrics').delete().eq('id', id)
  if (error) throw error
}

/* ------------------------------ Fotos (bucket privado) ------------------------------ */

const BUCKET = 'progress-photos'
const MAX_BYTES = 8 * 1024 * 1024
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp']

export async function givePhotoConsent(userId: string) {
  const { error } = await requireSupabase().from('profiles').update({ photo_consent_at: new Date().toISOString() }).eq('id', userId)
  if (error) throw error
}

export async function revokePhotoConsent(userId: string) {
  const { error } = await requireSupabase().from('profiles').update({ photo_consent_at: null }).eq('id', userId)
  if (error) throw error
}

export async function getPhotoConsent(userId: string): Promise<string | null> {
  const { data, error } = await requireSupabase().from('profiles').select('photo_consent_at').eq('id', userId).single()
  if (error) throw error
  return (data as { photo_consent_at: string | null }).photo_consent_at
}

export async function listProgressPhotos(userId: string): Promise<(ProgressPhotoRow & { url: string | null })[]> {
  const db = requireSupabase()
  const { data, error } = await db.from('progress_photos').select('*').eq('user_id', userId).order('taken_on', { ascending: false }).limit(60)
  if (error) throw error
  const rows = (data ?? []) as ProgressPhotoRow[]
  if (rows.length === 0) return []
  const signed = await db.storage.from(BUCKET).createSignedUrls(rows.map((r) => r.storage_path), 600)
  const urls = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]))
  return rows.map((r) => ({ ...r, url: urls.get(r.storage_path) ?? null }))
}

export async function uploadProgressPhoto(userId: string, file: File, pose: ProgressPhotoRow['pose'], takenOn: string) {
  if (!ALLOWED.includes(file.type)) throw new Error('Use uma imagem JPG, PNG ou WEBP.')
  if (file.size > MAX_BYTES) throw new Error('A imagem deve ter no máximo 8 MB.')
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${userId}/${takenOn}-${pose}-${crypto.randomUUID()}.${ext}`
  const db = requireSupabase()
  const up = await db.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false, cacheControl: 'private, max-age=0' })
  if (up.error) throw up.error
  const { error } = await db.from('progress_photos').insert({ user_id: userId, storage_path: path, pose, taken_on: takenOn })
  if (error) {
    await db.storage.from(BUCKET).remove([path])
    throw error
  }
}

export async function deleteProgressPhoto(photo: ProgressPhotoRow) {
  const db = requireSupabase()
  const { error } = await db.from('progress_photos').delete().eq('id', photo.id)
  if (error) throw error
  await db.storage.from(BUCKET).remove([photo.storage_path])
}
