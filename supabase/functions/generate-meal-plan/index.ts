/**
 * Edge Function: generate-meal-plan
 * Gera o cardápio semanal a partir das metas calculadas pelo motor nutricional determinístico.
 * Status: estrutura preparada na Fase 1; lógica na Fase 4.
 */
import { createHandler, notImplemented } from '../_shared/handler.ts'
import { requireUser } from '../_shared/supabase.ts'

Deno.serve(
  createHandler('generate-meal-plan', async (req) => {
    await requireUser(req)
    notImplemented(4)
  }),
)
