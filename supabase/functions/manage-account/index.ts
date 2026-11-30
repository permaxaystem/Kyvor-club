/**
 * Edge Function: manage-account
 *  - delete_account: exclusão definitiva (LGPD). Cancela assinatura no Mercado Pago,
 *    remove arquivos privados e apaga o usuário (cascata em todas as tabelas).
 */
import { z } from 'zod'
import { createHandler } from '../_shared/handler.ts'
import { HttpError, ok, readJson } from '../_shared/http.ts'
import { adminClient, requireUser } from '../_shared/supabase.ts'
import { updatePreapprovalStatus } from '../_shared/mercadopago.ts'
import { log } from '../_shared/logger.ts'

const Body = z.object({ action: z.literal('delete_account'), confirmation: z.literal('EXCLUIR') })

Deno.serve(
  createHandler('manage-account', async (req) => {
    const user = await requireUser(req)
    if (!Body.safeParse(await readJson(req)).success) throw new HttpError(400, 'invalid_body', 'Confirmação inválida.')
    const admin = adminClient()

    const { data: isAdmin } = await admin.rpc('is_admin', { uid: user.id })
    if (isAdmin) {
      const { count } = await admin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin')
      if ((count ?? 0) <= 1) throw new HttpError(409, 'last_admin', 'Não é possível excluir o único administrador.')
    }

    // 1) Cancela assinaturas recorrentes no provedor (não pode continuar cobrando).
    const { data: subs } = await admin.from('subscriptions').select('id, provider_subscription_id, status').eq('user_id', user.id).in('status', ['pending', 'trialing', 'active', 'past_due', 'grace_period'])
    for (const s of (subs ?? []) as { id: string; provider_subscription_id: string | null }[]) {
      if (!s.provider_subscription_id) continue
      try {
        await updatePreapprovalStatus(s.provider_subscription_id, 'cancelled')
      } catch {
        // Falha no cancelamento impede a exclusão para não deixar cobrança ativa sem titular.
        throw new HttpError(502, 'cancel_failed', 'Não foi possível cancelar sua assinatura no Mercado Pago. Tente novamente.')
      }
    }

    // 2) Remove arquivos privados.
    for (const bucket of ['progress-photos', 'meal-photos', 'avatars']) {
      const { data: files } = await admin.storage.from(bucket).list(user.id, { limit: 1000 })
      const paths = (files ?? []).map((f: { name: string }) => `${user.id}/${f.name}`)
      if (paths.length) await admin.storage.from(bucket).remove(paths)
    }

    // 3) Registro mínimo de auditoria (sem dados pessoais) e exclusão do usuário.
    await admin.from('audit_logs').insert({ actor_id: null, action: 'account_deleted', entity: 'auth.users', entity_id: null, metadata: {} })
    const { error } = await admin.auth.admin.deleteUser(user.id)
    if (error) throw new HttpError(500, 'delete_failed', 'Não foi possível excluir a conta.')
    log('info', 'manage-account', 'account_deleted', {})
    return ok(req, { deleted: true })
  }),
)
