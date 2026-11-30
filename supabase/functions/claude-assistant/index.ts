/**
 * Edge Function: claude-assistant
 * Assistente pessoal: conversa com a Claude API usando o contexto autorizado do usuário.
 * Status: estrutura preparada na Fase 1; lógica na Fase 7.
 */
import { createHandler, notImplemented } from '../_shared/handler.ts'
import { requireUser } from '../_shared/supabase.ts'

Deno.serve(
  createHandler('claude-assistant', async (req) => {
    await requireUser(req)
    notImplemented(7)
  }),
)
