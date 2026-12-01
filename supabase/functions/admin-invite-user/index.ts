/**
 * Edge Function: admin-invite-user (somente administradores)
 *  - invite: libera acesso cortesia (sem cobrança) para um e-mail.
 *      * Usuário novo: cria a conta pelo convite do Supabase Auth (e-mail "Convite") e concede a cortesia.
 *      * Usuário existente: concede a cortesia; se ele ainda não aceitou um convite anterior, reenvia.
 * A concessão é feita pela função public.admin_grant_courtesy chamada COMO o admin (RLS + is_admin()),
 * que audita a operação. Nenhum valor é cobrado e nada é enviado ao Mercado Pago/Kiwify.
 * Logs: apenas status e flags (nunca o e-mail).
 */
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createHandler } from '../_shared/handler.ts'
import { HttpError, ok, readJson } from '../_shared/http.ts'
import { adminClient, requireAdmin, userClient } from '../_shared/supabase.ts'
import { log } from '../_shared/logger.ts'

const Body = z.object({
  action: z.literal('invite'),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  full_name: z.string().trim().max(120).optional(),
  plan_id: z.uuid(),
  months: z.number().int().min(1).max(36).nullable(),
})

/** Converte os erros da função SQL em respostas HTTP com a mensagem amigável dela. */
function grantError(err: { code?: string; message?: string }): HttpError {
  const msg = err.message ?? 'Não foi possível liberar o acesso.'
  if (err.code === '42501') return new HttpError(403, 'forbidden', 'Acesso negado.')
  if (err.code === '23505') return new HttpError(409, 'already_subscribed', msg)
  if (err.code === 'P0002') return new HttpError(404, 'not_found', msg)
  if (err.code === '22023') return new HttpError(400, 'invalid_duration', msg)
  return new HttpError(500, 'grant_failed', 'Não foi possível liberar o acesso.')
}

async function sendInvite(admin: SupabaseClient, email: string, fullName?: string) {
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: fullName ? { full_name: fullName } : undefined })
  if (error || !data.user) {
    if (/already|registered|exists/i.test(error?.message ?? '')) throw new HttpError(409, 'user_exists', 'Este e-mail já tem conta. Tente novamente para liberar o acesso.')
    if (/rate limit/i.test(error?.message ?? '')) throw new HttpError(429, 'rate_limited', 'Limite de e-mails atingido. Aguarde alguns minutos.')
    throw new HttpError(502, 'invite_failed', 'Não foi possível enviar o convite por e-mail.')
  }
  return data.user.id
}

Deno.serve(
  createHandler('admin-invite-user', async (req) => {
    await requireAdmin(req)
    const body = Body.parse(await readJson(req))
    const admin = adminClient()

    const { data: plan } = await admin.from('subscription_plans').select('id').eq('id', body.plan_id).maybeSingle()
    if (!plan) throw new HttpError(404, 'plan_not_found', 'Plano não encontrado.')

    const { data: existing } = await admin.from('profiles').select('id').eq('email', body.email).maybeSingle()
    let userId = (existing as { id: string } | null)?.id ?? null
    let inviteSent = false

    if (!userId) {
      userId = await sendInvite(admin, body.email, body.full_name)
      inviteSent = true
    }

    const { error } = await userClient(req).rpc('admin_grant_courtesy', { target: userId, plan: body.plan_id, months: body.months })
    if (error) throw grantError(error)

    // Conta criada por convite que ainda não foi aceito: reenvia o convite.
    if (existing) {
      const { data } = await admin.auth.admin.getUserById(userId)
      const u = data?.user
      if (u && u.invited_at && !u.email_confirmed_at) {
        inviteSent = await sendInvite(admin, body.email).then(() => true, () => false)
      }
    }

    log('info', 'admin-invite-user', 'courtesy_granted', { existing: !!existing, invite_sent: inviteSent })
    return ok(req, { user_id: userId, existing: !!existing, invite_sent: inviteSent })
  }),
)
