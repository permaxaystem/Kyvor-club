/**
 * Edge Function: analyze-progress
 * Analisa evolução (peso, medidas, consistência) e gera relatório.
 * Status: estrutura preparada na Fase 1; lógica na Fase 7.
 */
import { createHandler, notImplemented } from '../_shared/handler.ts'
import { requireUser } from '../_shared/supabase.ts'

Deno.serve(
  createHandler('analyze-progress', async (req) => {
    await requireUser(req)
    notImplemented(7)
  }),
)
