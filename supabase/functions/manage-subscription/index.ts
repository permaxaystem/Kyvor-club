/**
 * Edge Function: manage-subscription
 * Cria checkout, cancela, reativa e consulta assinaturas no Mercado Pago.
 * Status: estrutura preparada na Fase 1; lógica na Fase 8.
 */
import { createHandler, notImplemented } from '../_shared/handler.ts'
import { requireUser } from '../_shared/supabase.ts'

Deno.serve(
  createHandler('manage-subscription', async (req) => {
    await requireUser(req)
    notImplemented(8)
  }),
)
