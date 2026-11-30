/**
 * Edge Function: generate-workout
 * Gera a ficha de treino individualizada.
 * Status: estrutura preparada na Fase 1; lógica na Fase 5.
 */
import { createHandler, notImplemented } from '../_shared/handler.ts'
import { requireUser } from '../_shared/supabase.ts'

Deno.serve(
  createHandler('generate-workout', async (req) => {
    await requireUser(req)
    notImplemented(5)
  }),
)
