// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { as, attempt, createTestDb, createUser, makeAdmin } from '../db/harness'

let db: PGlite
let ana: string
let bia: string
let admin: string
let plan: string

beforeAll(async () => {
  db = await createTestDb()
  ana = await createUser(db, 'ana@teste.com', 'Ana Lima')
  bia = await createUser(db, 'bia@teste.com', 'Bia Paga')
  admin = await createUser(db, 'admin@teste.com', 'Admin')
  await makeAdmin(db, admin)
  plan = (await db.query<{ id: string }>(`insert into public.subscription_plans (slug, name, interval, price_cents, is_active) values ('mensal', 'Mensal', 'monthly', 3990, true) returning id`)).rows[0]!.id
  await db.query(`insert into public.subscriptions (user_id, plan_id, status, price_cents, current_period_end) values ($1, $2, 'active', 3990, now() + interval '20 days')`, [bia, plan])
}, 60_000)

const access = (tx: { query: PGlite['query'] }, uid: string) => tx.query<{ ok: boolean }>(`select public.has_active_subscription($1) ok`, [uid]).then((r) => r.rows[0]!.ok)

describe('acesso cortesia', () => {
  it('somente admin concede ou revoga', async () => {
    expect(await attempt(db, ana, `select public.admin_grant_courtesy($1, $2, 1)`, [ana, plan])).toMatch(/forbidden/)
    expect(await attempt(db, ana, `select public.admin_revoke_courtesy($1)`, [ana])).toMatch(/forbidden/)
    expect(await attempt(db, null, `select public.admin_grant_courtesy($1, $2, 1)`, [ana, plan], 'anon')).not.toBeNull()
  })

  it('usuário comum não cria cortesia direto na tabela', async () => {
    expect(await attempt(db, ana, `insert into public.subscriptions (user_id, plan_id, status, provider, price_cents) values ($1, $2, 'active', 'courtesy', 0)`, [ana, plan])).not.toBeNull()
  })

  it('preço zero só é aceito para cortesia; provedor desconhecido é recusado', async () => {
    await expect(db.query(`insert into public.subscriptions (user_id, plan_id, status, price_cents) values ($1, $2, 'pending', 0)`, [ana, plan])).rejects.toThrow()
    await expect(db.query(`insert into public.subscriptions (user_id, plan_id, status, provider, price_cents) values ($1, $2, 'pending', 'outro', 100)`, [ana, plan])).rejects.toThrow()
  })

  it('concede acesso sem cobrança, auditado, e aparece na lista do admin', async () => {
    const r = await as(db, admin, async (tx) => {
      const before = await access(tx, ana)
      const sub = (await tx.query<{ id: string }>(`select public.admin_grant_courtesy($1, $2, 3) id`, [ana, plan])).rows[0]!.id
      const row = (await tx.query<{ provider: string; price_cents: number; status: string; months: number }>(
        `select provider, price_cents, status, round(extract(epoch from current_period_end - current_period_start) / 86400 / 30)::int months from public.subscriptions where id = $1`, [sub])).rows[0]!
      const audit = (await tx.query<{ n: number }>(`select count(*)::int n from public.audit_logs where action = 'courtesy_granted' and entity_id = $1 and actor_id = $2`, [sub, admin])).rows[0]!.n
      const list = (await tx.query<{ courtesy_active: boolean; subscription_status: string }>(`select courtesy_active, subscription_status from public.admin_users('ana')`)).rows[0]!
      const metrics = (await tx.query<{ m: { mrr_cents: number } }>(`select public.admin_metrics() m`)).rows[0]!.m
      return { before, after: await access(tx, ana), row, audit, list, metrics }
    })
    expect(r.before).toBe(false)
    expect(r.after).toBe(true)
    expect(r.row).toMatchObject({ provider: 'courtesy', price_cents: 0, status: 'active', months: 3 })
    expect(r.audit).toBe(1)
    expect(r.list).toEqual({ courtesy_active: true, subscription_status: 'active' })
    expect(r.metrics.mrr_cents).toBe(3990)
  })

  it('sem prazo, substituição e revogação', async () => {
    const r = await as(db, admin, async (tx) => {
      await tx.query(`select public.admin_grant_courtesy($1, $2, 1)`, [ana, plan])
      await tx.query(`select public.admin_grant_courtesy($1, $2, null)`, [ana, plan])
      const active = (await tx.query<{ n: number; open: number }>(
        `select count(*)::int n, count(*) filter (where current_period_end is null)::int open from public.subscriptions where user_id = $1 and provider = 'courtesy' and status = 'active'`, [ana])).rows[0]!
      await tx.query(`select public.admin_revoke_courtesy($1)`, [ana])
      const after = await access(tx, ana)
      const revoked = (await tx.query<{ n: number }>(`select count(*)::int n from public.audit_logs where action = 'courtesy_revoked' and entity_id = $1`, [ana])).rows[0]!.n
      return { active, after, revoked }
    })
    expect(r.active).toEqual({ n: 1, open: 1 })
    expect(r.after).toBe(false)
    expect(r.revoked).toBe(1)
    expect(await attempt(db, admin, `select public.admin_revoke_courtesy($1)`, [ana])).toMatch(/não tem cortesia/)
  })

  it('recusa quem já paga e durações inválidas', async () => {
    expect(await attempt(db, admin, `select public.admin_grant_courtesy($1, $2, 1)`, [bia, plan])).toMatch(/assinatura paga ativa/)
    expect(await attempt(db, admin, `select public.admin_grant_courtesy($1, $2, 0)`, [ana, plan])).toMatch(/1 a 36/)
    expect(await attempt(db, admin, `select public.admin_grant_courtesy($1, gen_random_uuid(), 1)`, [ana])).toMatch(/Plano não encontrado/)
  })
})
