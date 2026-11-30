/**
 * Edge Function: payment-webhook
 * Recebe notificações do Mercado Pago: valida x-signature, consulta o pagamento na API do provedor e aplica idempotência.
 * Status: estrutura preparada na Fase 1; lógica na Fase 8.
 */
import { createHandler, notImplemented } from '../_shared/handler.ts'

Deno.serve(
  createHandler('payment-webhook', async (_req) => {
    // Sem JWT: autenticação por assinatura do Mercado Pago (Fase 8).
    notImplemented(8)
  }),
)
