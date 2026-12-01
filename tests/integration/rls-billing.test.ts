// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { as, attempt, createTestDb, createUser } from '../db/harness'

let db: PGlite
let ana: string
let bia: string
let cid: string
let planId: string

const access = (uid: string) => db.query<{ ok: boolean }>(`select public.has_active_subscription($1) ok`, [uid]).then((r) => r.rows[0]!.ok)
const sessionStatus = (uid: string) => as(db, uid, (tx) => tx.query<{ s: string | null }>(`select subscription_status s from public.v_session_profile where id = $1`, [uid])).then((r) => r.rows[0]!.s)

beforeAll(async () => {
  db = await createTestDb()
  ana = await createUser(db, 'ana@teste.com', 'Ana')
  bia = await createUser(db, 'bia@teste.com', 'Bia')
  planId = (await db.query<{ id: string }>(`insert into public.subscription_plans (slug, name, interval, price_cents, is_active) values ('mensal', 'Mensal', 'monthly', 4990, true) returning id`)).rows[0]!.id
  cid = (await db.query<{ id: string }>(`insert into public.coupons (code, discount_percent, max_redemptions) values ('BEMVINDO', 10, 1) returning id`)).rows[0]!.id
}, 60_000)

describe('assinaturas e acesso', () => {
  it('pendente não libera acesso', async () => {
    await db.query(`insert into public.subscriptions (user_id, plan_id, status, price_cents) values ($1, $2, 'pending', 4990)`, [ana, planId])
    expect(await access(ana)).toBe(false)
  })
  it('ativa dentro do período libera; período vencido há mais de 1 dia expira', async () => {
    await db.query(`update public.subscriptions set status = 'active', current_period_end = now() + interval '20 days' where user_id = $1`, [ana])
    expect(await access(ana)).toBe(true)
    expect(await sessionStatus(ana)).toBe('active')
    await db.query(`update public.subscriptions set current_period_end = now() - interval '3 days' where user_id = $1`, [ana])
    expect(await access(ana)).toBe(false)
    expect(await sessionStatus(ana)).toBe('expired')
  })
  it('carência mantém acesso até grace_until', async () => {
    await db.query(`update public.subscriptions set status = 'past_due', grace_until = now() + interval '2 days' where user_id = $1`, [ana])
    expect(await access(ana)).toBe(true)
    expect(await sessionStatus(ana)).toBe('grace_period')
    await db.query(`update public.subscriptions set grace_until = now() - interval '1 hour' where user_id = $1`, [ana])
    expect(await access(ana)).toBe(false)
  })
  it('cancelada mantém acesso até o fim do período pago', async () => {
    await db.query(`update public.subscriptions set status = 'canceled', grace_until = null, current_period_end = now() + interval '5 days' where user_id = $1`, [ana])
    expect(await access(ana)).toBe(true)
    expect(await sessionStatus(ana)).toBe('active')
  })
  it('usuário não cria nem altera assinatura/pagamento pelo cliente', async () => {
    expect(await attempt(db, bia, `insert into public.subscriptions (user_id, plan_id, status, price_cents) values ($1, $2, 'active', 1)`, [bia, planId])).not.toBeNull()
    expect(await attempt(db, bia, `insert into public.payments (user_id, provider_payment_id, status, amount_cents) values ($1, 'fake', 'approved', 1)`, [bia])).not.toBeNull()
    await attempt(db, ana, `update public.subscriptions set status = 'active', current_period_end = now() + interval '1 year' where user_id = $1`, [ana])
    const r = await db.query<{ s: string }>(`select status s from public.subscriptions where user_id = $1`, [ana])
    expect(r.rows[0]!.s).toBe('canceled')
  })
  it('cupom: resgate atômico só pelo servidor e respeita o limite', async () => {
    expect(await attempt(db, ana, `select public.redeem_coupon($1)`, [cid])).not.toBeNull()
    expect((await db.query<{ ok: boolean }>(`select public.redeem_coupon($1) ok`, [cid])).rows[0]!.ok).toBe(true)
    expect((await db.query<{ ok: boolean }>(`select public.redeem_coupon($1) ok`, [cid])).rows[0]!.ok).toBe(false)
  })
  it('cupons não são visíveis para membros; webhooks idempotentes', async () => {
    const r = await as(db, bia, (tx) => tx.query<{ n: number }>(`select count(*)::int n from public.coupons`))
    expect(r.rows[0]!.n).toBe(0)
    await db.query(`insert into public.webhook_events (provider, event_key) values ('mercado_pago', 'notification:1')`)
    await expect(db.query(`insert into public.webhook_events (provider, event_key) values ('mercado_pago', 'notification:1')`)).rejects.toThrow()
  })
})

describe('Kiwify', () => {
  it('link do checkout aceita só pay.kiwify.com.br', async () => {
    await db.query(`update public.subscription_plans set kiwify_checkout_url = 'https://pay.kiwify.com.br/AbC123' where id = $1`, [planId])
    await expect(db.query(`update public.subscription_plans set kiwify_checkout_url = 'https://evil.com/x' where id = $1`, [planId])).rejects.toThrow()
    await db.query(`update public.subscription_plans set kiwify_checkout_url = null where id = $1`, [planId])
  })
  it('provedor só pode ser mercado_pago ou kiwify', async () => {
    await expect(db.query(`insert into public.subscriptions (user_id, plan_id, status, price_cents, provider) values ($1, $2, 'pending', 4990, 'outro')`, [bia, planId])).rejects.toThrow()
    const r = await db.query<{ id: string }>(`insert into public.subscriptions (user_id, plan_id, status, price_cents, provider) values ($1, $2, 'pending', 4990, 'kiwify') returning id`, [bia, planId])
    await db.query(`delete from public.subscriptions where id = $1`, [r.rows[0]!.id])
  })
  it('busca de usuário por e-mail é exclusiva do servidor', async () => {
    expect(await attempt(db, ana, `select public.user_id_by_email('bia@teste.com')`)).not.toBeNull()
    expect(await attempt(db, null, `select public.user_id_by_email('bia@teste.com')`, [], 'anon')).not.toBeNull()
    const r = await as(db, null, (tx) => tx.query<{ id: string | null }>(`select public.user_id_by_email(' BIA@teste.com ') id`), 'service_role')
    expect(r.rows[0]!.id).toBe(bia)
  })
})
