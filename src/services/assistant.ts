import { requireSupabase } from '@/lib/supabase'
import { invokeEdgeFunction } from '@/services/edgeFunctions'
import type { AiConversationRow, AiMessageRow } from '@/types/domain'

export const MAX_MESSAGE_LENGTH = 2000

export async function listConversations(userId: string): Promise<AiConversationRow[]> {
  const { data, error } = await requireSupabase().from('ai_conversations').select('*').eq('user_id', userId).eq('archived', false).order('updated_at', { ascending: false }).limit(30)
  if (error) throw error
  return (data ?? []) as AiConversationRow[]
}

export async function listMessages(conversationId: string): Promise<AiMessageRow[]> {
  const { data, error } = await requireSupabase().from('ai_messages').select('*').eq('conversation_id', conversationId).order('created_at').limit(200)
  if (error) throw error
  return (data ?? []) as AiMessageRow[]
}

export async function deleteConversation(id: string) {
  const { error } = await requireSupabase().from('ai_conversations').delete().eq('id', id)
  if (error) throw error
}

export const sendMessage = (message: string, conversationId?: string) =>
  invokeEdgeFunction<{ conversation_id: string; message: AiMessageRow }>('claude-assistant', { action: 'send', message, ...(conversationId ? { conversation_id: conversationId } : {}) })
export const applyProposedAction = (messageId: string) => invokeEdgeFunction<{ applied: string }>('claude-assistant', { action: 'apply_action', message_id: messageId })
export const dismissProposedAction = (messageId: string) => invokeEdgeFunction<{ dismissed: boolean }>('claude-assistant', { action: 'dismiss_action', message_id: messageId })

/* ------------------------------ Foto de refeição ------------------------------ */

export interface PhotoEstimateItem {
  name: string
  estimated_grams: number
  confidence: 'baixa' | 'media' | 'alta'
  candidates: { id: string; name: string; kcal: number; protein_g: number; carbs_g: number; fat_g: number; grams_per_unit: number | null; household_measure: string | null }[]
  selected_food_id: string | null
  restriction_warning: string | null
}

export async function analyzeMealPhoto(userId: string, file: File): Promise<{ items: PhotoEstimateItem[]; notes: string; disclaimer: string }> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Use uma imagem JPG, PNG ou WEBP.')
  if (file.size > 8 * 1024 * 1024) throw new Error('A imagem deve ter no máximo 8 MB.')
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${userId}/${crypto.randomUUID()}.${ext}`
  const up = await requireSupabase().storage.from('meal-photos').upload(path, file, { contentType: file.type, upsert: false })
  if (up.error) throw up.error
  // A função apaga a foto após a análise.
  return invokeEdgeFunction('estimate-food', { storage_path: path })
}

/* ------------------------------ Progresso ------------------------------ */

export interface ProgressReport {
  summary: string
  highlights: string[]
  attention_points: string[]
  suggestions: string[]
}
export const analyzeProgress = (period: 7 | 30) => invokeEdgeFunction<{ report: ProgressReport }>('analyze-progress', { period })
