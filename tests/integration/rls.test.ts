// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { as, attempt, createTestDb, createUser, makeAdmin } from '../db/harness'

let db: PGlite
let ana: string
let bia: string
let admin: string
let planId: string

beforeAll(async () => {
  db = await createTestDb()
  ana = await createUser(db, 'ana@teste.com', 'Ana')
  bia = await createUser(db, 'bia@teste.com', 'Bia')
  admin = await createUser(db, 'admin@teste.com', 'Admin')
  await makeAdmin(db, admin)

  // Dados privados da Ana (inseridos como superusuário)
  await db.query(`insert into public.health_profiles (user_id, sex, height_cm, current_weight_kg, health_conditions) values ($1, 'female', 165, 70, '{hipertensão}')`, [ana])
  await db.query(`insert into public.body_metrics (user_id, weight_kg) values ($1, 70)`, [ana])
  await db.query(`insert into public.hydration_logs (user_id, amount_ml) values ($1, 300)`, [ana])
  await db.query(`insert into public.food_logs (user_id, meal_type, name, quantity_g, kcal) values ($1, 'lunch', 'Arroz', 100, 128)`, [ana])
  const plan = await db.query<{ id: string }>(
    `insert into public.subscription_plans (slug, name, interval, price_cents, is_active) values ('mensal', 'Mensal', 'monthly', 4990, true) returning id`,
  )
  planId = plan.rows[0]!.id
  await db.query(`insert into public.subscription_plans (slug, name, interval, price_cents, is_active) values ('rascunho', 'Rascunho', 'yearly', 39900, false)`)
  await db.query(`insert into public.subscriptions (user_id, plan_id, status, price_cents, current_period_end) values ($1, $2, 'active', 4990, now() + interval '30 days')`, [ana, planId])
  await db.query(`insert into public.payments (user_id, provider_payment_id, status, amount_cents) values ($1, 'mp-1', 'approved', 4990)`, [ana])
  const conv = await db.query<{ id: string }>(`insert into public.ai_conversations (user_id) values ($1) returning id`, [ana])
  await db.query(`insert into public.ai_messages (conversation_id, user_id, role, content) values ($1, $2, 'user', 'segredo')`, [conv.rows[0]!.id, ana])
  await db.query(`insert into public.food_database (name, category, kcal, protein_g, carbs_g, fat_g, source, owner_id) values ('Bolo da vó', 'Doces', 300, 4, 50, 10, 'custom', $1)`, [ana])
  await db.query(`insert into public.food_database (name, category, kcal, protein_g, carbs_g, fat_g, source, source_code) values ('Alimento de catálogo', 'Cereais', 100, 2, 20, 1, 'TACO', 'T1')`)
  await db.query(`insert into storage.objects (bucket_id, name) values ('progress-photos', $1)`, [`${ana}/frente.jpg`])
}, 60_000)

const count = (tx: { query: PGlite['query'] }, sql: string, p: unknown[] = []) =>
  tx.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`, p).then((r) => r.rows[0]!.n)

describe('criação automática de perfil', () => {
  it('cria perfil, configurações e checklist padrão no cadastro', async () => {
    const { rows } = await db.query<{ full_name: string; role: string }>(`select full_name, role from public.profiles where id = $1`, [ana])
    expect(rows[0]).toEqual({ full_name: 'Ana', role: 'member' })
    const tasks = await db.query<{ n: number }>(`select count(*)::int n from public.daily_tasks where user_id = $1`, [ana])
    expect(tasks.rows[0]!.n).toBe(9)
  })
})

describe('isolamento entre usuários (RLS)', () => {
  const privateTables = [
    'health_profiles', 'body_metrics', 'hydration_logs', 'food_logs', 'subscriptions', 'payments',
    'ai_conversations', 'ai_messages', 'daily_tasks', 'hydration_settings', 'notification_settings',
  ]

  it.each(privateTables)('Bia não enxerga registros da Ana em %s', async (table) => {
    const n = await as(db, bia, (tx) => count(tx, `select 1 from public.${table} where user_id = $1`, [ana]))
    expect(n).toBe(0)
  })

  it.each(['health_profiles', 'body_metrics', 'food_logs', 'subscriptions'])('Ana enxerga os próprios registros em %s', async (table) => {
    const n = await as(db, ana, (tx) => count(tx, `select 1 from public.${table} where user_id = $1`, [ana]))
    expect(n).toBeGreaterThan(0)
  })

  it('Bia não enxerga perfis de outros', async () => {
    const n = await as(db, bia, (tx) => count(tx, `select 1 from public.profiles`))
    expect(n).toBe(1)
  })

  it('Bia não consegue inserir dados em nome da Ana', async () => {
    const err = await attempt(db, bia, `insert into public.body_metrics (user_id, weight_kg) values ($1, 50)`, [ana])
    expect(err).toMatch(/row-level security/)
  })

  it('Bia não consegue alterar nem apagar dados da Ana', async () => {
    const changed = await as(db, bia, async (tx) => {
      const u = await tx.query(`update public.body_metrics set weight_kg = 10 where user_id = $1`, [ana])
      const d = await tx.query(`delete from public.food_logs where user_id = $1`, [ana])
      return (u.affectedRows ?? 0) + (d.affectedRows ?? 0)
    })
    expect(changed).toBe(0)
  })

  it('Ana não pode transferir um registro para outro usuário', async () => {
    const err = await attempt(db, ana, `update public.body_metrics set user_id = $1 where user_id = $2`, [bia, ana])
    expect(err).toMatch(/row-level security/)
  })

  it('visitante anônimo não lê dados privados', async () => {
    const err = await attempt(db, null, `select * from public.health_profiles`, [], 'anon')
    expect(err).toMatch(/permission denied/)
  })

  it('alimento personalizado é visível só para o dono; catálogo para todos', async () => {
    const bianames = await as(db, bia, (tx) => tx.query<{ name: string }>(`select name from public.food_database`).then((r) => r.rows.map((x) => x.name)))
    expect(bianames).toEqual(['Alimento de catálogo'])
    const ananames = await as(db, ana, (tx) => count(tx, `select 1 from public.food_database`))
    expect(ananames).toBe(2)
  })

  it('usuário não pode criar alimento de catálogo oficial (TACO)', async () => {
    const err = await attempt(db, bia, `insert into public.food_database (name, category, kcal, protein_g, carbs_g, fat_g, source) values ('Falso', 'X', 1, 1, 1, 1, 'TACO')`)
    expect(err).toMatch(/row-level security/)
  })
})

describe('privilégios e escalonamento', () => {
  it('usuário não consegue se promover a admin', async () => {
    const err = await attempt(db, bia, `update public.profiles set role = 'admin' where id = $1`, [bia])
    expect(err).toMatch(/permission denied/)
  })

  it('usuário pode atualizar o próprio nome', async () => {
    const n = await as(db, bia, (tx) => tx.query(`update public.profiles set full_name = 'Beatriz' where id = $1`, [bia]).then((r) => r.affectedRows))
    expect(n).toBe(1)
  })

  it('usuário não ativa a própria assinatura', async () => {
    const err = await attempt(db, bia, `insert into public.subscriptions (user_id, plan_id, status, price_cents) values ($1, $2, 'active', 1)`, [bia, planId])
    expect(err).toMatch(/row-level security/)
  })

  it('usuário não registra pagamento', async () => {
    const err = await attempt(db, bia, `insert into public.payments (user_id, provider_payment_id, status, amount_cents) values ($1, 'x', 'approved', 1)`, [bia])
    expect(err).toMatch(/row-level security/)
  })

  it('usuário não escreve mensagens de IA diretamente (só o backend)', async () => {
    const err = await attempt(db, ana, `insert into public.ai_messages (conversation_id, user_id, role, content) select id, user_id, 'assistant', 'fake' from public.ai_conversations limit 1`)
    expect(err).toMatch(/row-level security/)
  })

  it('usuário não lê auditoria nem configurações administrativas', async () => {
    const n = await as(db, ana, async (tx) => (await count(tx, `select 1 from public.audit_logs`)) + (await count(tx, `select 1 from public.admin_settings`)))
    expect(n).toBe(0)
  })

  it('usuário comum não chama a função administrativa de acesso', async () => {
    const err = await attempt(db, bia, `select public.admin_set_user_access($1, 'admin', 'active')`, [bia])
    expect(err).toMatch(/forbidden/)
  })

  it('admin bloqueia usuário e a ação fica auditada', async () => {
    await as(db, admin, (tx) => tx.query(`select public.admin_set_user_access($1, 'member', 'blocked')`, [bia]))
    // as() faz rollback; executa de verdade para checar auditoria
    await db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [admin])
      await tx.exec('set local role authenticated')
      await tx.query(`select public.admin_set_user_access($1, 'member', 'blocked')`, [bia])
    })
    const { rows } = await db.query<{ status: string }>(`select status from public.profiles where id = $1`, [bia])
    expect(rows[0]!.status).toBe('blocked')
    const audit = await db.query<{ n: number }>(`select count(*)::int n from public.audit_logs where action = 'privilege_change' and entity_id = $1`, [bia])
    expect(audit.rows[0]!.n).toBe(1)
    await db.query(`update public.profiles set status = 'active' where id = $1`, [bia])
  })

  it('admin não remove o próprio acesso', async () => {
    const err = await attempt(db, admin, `select public.admin_set_user_access($1, 'member', 'active')`, [admin])
    expect(err).toMatch(/próprio acesso/)
  })

  it('admin lê dados de todos os usuários para suporte', async () => {
    const n = await as(db, admin, (tx) => count(tx, `select 1 from public.profiles`))
    expect(n).toBe(3)
  })
})

describe('planos e visitantes', () => {
  it('visitante vê apenas planos ativos', async () => {
    const slugs = await as(db, null, (tx) => tx.query<{ slug: string }>(`select slug from public.subscription_plans`).then((r) => r.rows.map((x) => x.slug)), 'anon')
    expect(slugs).toEqual(['mensal'])
  })

  it('usuário comum não edita planos', async () => {
    const n = await as(db, ana, (tx) => tx.query(`update public.subscription_plans set price_cents = 1`).then((r) => r.affectedRows))
    expect(n).toBe(0)
  })
})

describe('view de sessão e assinatura', () => {
  it('reporta assinatura ativa da Ana e nenhuma da Bia', async () => {
    const a = await as(db, ana, (tx) => tx.query<{ subscription_status: string }>(`select subscription_status from public.v_session_profile`).then((r) => r.rows))
    expect(a).toEqual([{ subscription_status: 'active' }])
    const b = await as(db, bia, (tx) => tx.query<{ subscription_status: string | null }>(`select subscription_status from public.v_session_profile`).then((r) => r.rows))
    expect(b).toEqual([{ subscription_status: null }])
  })

  it('has_active_subscription respeita o período de carência', async () => {
    await db.query(`insert into public.subscriptions (user_id, plan_id, status, price_cents, grace_until) values ($1, $2, 'past_due', 4990, now() + interval '2 days')`, [bia, planId])
    const r = await db.query<{ ok: boolean }>(`select public.has_active_subscription($1) ok`, [bia])
    expect(r.rows[0]!.ok).toBe(true)
    await db.query(`update public.subscriptions set grace_until = now() - interval '1 day' where user_id = $1`, [bia])
    const r2 = await db.query<{ ok: boolean }>(`select public.has_active_subscription($1) ok`, [bia])
    expect(r2.rows[0]!.ok).toBe(false)
  })
})

describe('storage', () => {
  it('Bia não lista fotos de progresso da Ana', async () => {
    const n = await as(db, bia, (tx) => count(tx, `select 1 from storage.objects`))
    expect(n).toBe(0)
  })

  it('Ana lê a própria foto', async () => {
    const n = await as(db, ana, (tx) => count(tx, `select 1 from storage.objects`))
    expect(n).toBe(1)
  })

  it('Bia não envia arquivo para a pasta da Ana', async () => {
    const err = await attempt(db, bia, `insert into storage.objects (bucket_id, name) values ('progress-photos', $1)`, [`${ana}/invasao.jpg`])
    expect(err).toMatch(/row-level security/)
  })

  it('membro não envia vídeos de exercícios', async () => {
    const err = await attempt(db, ana, `insert into storage.objects (bucket_id, name) values ('exercise-videos', 'peito/supino.mp4')`)
    expect(err).toMatch(/row-level security/)
  })
})

describe('LGPD', () => {
  it('exportação contém só os dados do próprio usuário', async () => {
    const data = await as(db, ana, (tx) => tx.query<{ d: Record<string, unknown> }>(`select public.export_my_data() d`).then((r) => r.rows[0]!.d))
    expect((data.profile as { id: string }).id).toBe(ana)
    expect((data.food_logs as unknown[]).length).toBe(1)
    expect((data.custom_foods as unknown[]).length).toBe(1)
  })

  it('exclusão da conta remove os dados em cascata', async () => {
    const tmp = await createUser(db, 'tmp@teste.com')
    await db.query(`insert into public.body_metrics (user_id, weight_kg) values ($1, 80)`, [tmp])
    await db.query(`delete from auth.users where id = $1`, [tmp])
    const { rows } = await db.query<{ n: number }>(
      `select (select count(*) from public.profiles where id = $1) + (select count(*) from public.body_metrics where user_id = $1) + (select count(*) from public.daily_tasks where user_id = $1) as n`,
      [tmp],
    )
    expect(Number(rows[0]!.n)).toBe(0)
  })
})
