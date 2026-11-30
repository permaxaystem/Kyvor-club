/**
 * Edge Function: estimate-food
 * Estima alimentos e porções a partir de foto, cruzando com a biblioteca nutricional. Exige confirmação do usuário.
 * Status: estrutura preparada na Fase 1; lógica na Fase 7.
 */
import { createHandler, notImplemented } from '../_shared/handler.ts'
import { requireUser } from '../_shared/supabase.ts'

Deno.serve(
  createHandler('estimate-food', async (req) => {
    await requireUser(req)
    notImplemented(7)
  }),
)
