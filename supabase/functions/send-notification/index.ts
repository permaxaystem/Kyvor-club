/**
 * Edge Function: send-notification
 * Envia notificações push (Web Push/VAPID) respeitando consentimento e horário de silêncio.
 * Status: estrutura preparada na Fase 1; lógica na Fase 6.
 */
import { createHandler, notImplemented } from '../_shared/handler.ts'
import { requireUser } from '../_shared/supabase.ts'

Deno.serve(
  createHandler('send-notification', async (req) => {
    await requireUser(req)
    notImplemented(6)
  }),
)
