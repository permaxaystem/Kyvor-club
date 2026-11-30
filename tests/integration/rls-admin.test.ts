// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { as, attempt, createTestDb, createUser, makeAdmin } from '../db/harness'

let db: PGlite
let ana: string
let admin: string

beforeAll(async () => {
  db = await createTestDb()
  ana = await createUser(db, 'ana@teste.com', 'Ana Lima')
  admin = await createUser(db, 'admin@teste.com', 'Admin')
  await makeAdmin(db, admin)
  const plan = (await db.query<{ id: string }>(`insert into public.subscription_plans (slug, name, interval, price_cents, is_active) values ('anual', 'Anual', 'yearly', 48000, true) returning id`)).rows[0]!.id
  await db.query(`insert into public.subscriptions (user_id, plan_id, status, price_cents, current_period_end) values ($1, $2, 'active', 48000, now() + interval '200 days')`, [ana, plan])
  await db.query(`insert into public.payments (user_id, provider_payment_id, status, amount_cents, paid_at) values ($1, 'mp-9', 'approved', 48000, now())`, [ana])
  await db.query(`insert into public.ai_usage (user_id, feature, model, status, cost_usd) values ($1, 'assistant', 'claude-opus-5-5', 'success', 0.0123)`, [ana])
}, 60_000)

describe('painel administrativo', () => {
  it('métricas: somente admin', async () => {
    expect(await attempt(db, ana, `select public.admin_metrics()`)).not.toBeNull()
    const r = await as(db, admin, (tx) => tx.query<{ m: Record<string, unknown> }>(`select public.admin_metrics() m`))
    const m = r.rows[0]!.m
    expect(m.users_total).toBe(2)
    expect(m.subscribers_active).toBe(1)
    expect(m.mrr_cents).toBe(4000)
    expect(m.revenue_30d_cents).toBe(48000)
    expect(Number(m.ai_cost_30d_usd)).toBeCloseTo(0.0123)
    expect((m.signups_by_day as unknown[]).length).toBe(30)
  })
  it('busca de usuários: somente admin, com status da assinatura e custo de IA', async () => {
    expect(await attempt(db, ana, `select * from public.admin_users('ana')`)).not.toBeNull()
    const r = await as(db, admin, (tx) => tx.query<{ email: string; subscription_status: string; plan_name: string; total: number }>(`select * from public.admin_users('lima')`))
    expect(r.rows).toHaveLength(1)
    expect(r.rows[0]).toMatchObject({ email: 'ana@teste.com', subscription_status: 'active', plan_name: 'Anual' })
    expect(Number(r.rows[0]!.total)).toBe(1)
  })
  it('bloqueio pelo admin é auditado e membro não altera o próprio papel', async () => {
    const n = await as(db, admin, async (tx) => {
      await tx.query(`select public.admin_set_user_access($1, 'member', 'blocked')`, [ana])
      const r = await tx.query<{ n: number }>(`select count(*)::int n from public.audit_logs where action = 'privilege_change' and entity_id = $1 and actor_id = $2`, [ana, admin])
      return r.rows[0]!.n
    })
    expect(n).toBe(1)
    expect(await attempt(db, ana, `select public.admin_set_user_access($1, 'admin', 'active')`, [ana])).not.toBeNull()
  })
  it('admin não remove o próprio acesso', async () => {
    expect(await attempt(db, admin, `select public.admin_set_user_access($1, 'member', 'active')`, [admin])).toMatch(/próprio acesso/)
  })
})
