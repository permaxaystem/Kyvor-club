// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { as, attempt, createTestDb, createUser } from '../db/harness'

let db: PGlite
let ana: string
let bia: string
let exerciseId: string
let anaSession: string

beforeAll(async () => {
  db = await createTestDb()
  ana = await createUser(db, 'ana@teste.com', 'Ana')
  bia = await createUser(db, 'bia@teste.com', 'Bia')
  exerciseId = (await db.query<{ id: string }>(`select id from public.exercises where name = 'Agachamento goblet'`)).rows[0]!.id
  const plan = await db.query<{ id: string }>(`insert into public.workout_plans (user_id, name, days_per_week) values ($1, 'A', 3) returning id`, [ana])
  anaSession = (await db.query<{ id: string }>(`insert into public.workout_sessions (plan_id, user_id, name) values ($1, $2, 'Treino A') returning id`, [plan.rows[0]!.id, ana])).rows[0]!.id
  await db.query(`insert into public.workout_logs (user_id, exercise_id, set_number, reps, load_kg) values ($1, $2, 1, 10, 20)`, [ana, exerciseId])
}, 60_000)

describe('biblioteca de exercícios e treinos', () => {
  it('migração carrega a biblioteca inicial e usuários autenticados a leem', async () => {
    const n = await as(db, bia, (tx) => tx.query<{ n: number }>(`select count(*)::int n from public.exercises where is_active`))
    expect(n.rows[0]!.n).toBeGreaterThanOrEqual(60)
  })

  it('membro não altera a biblioteca', async () => {
    expect(await attempt(db, bia, `insert into public.exercises (name, muscle_group) values ('Inventado', 'chest')`)).not.toBeNull()
  })

  it('registros de treino são privados', async () => {
    const r = await as(db, bia, (tx) => tx.query<{ n: number }>(`select count(*)::int n from public.workout_logs where user_id = $1`, [ana]))
    expect(r.rows[0]!.n).toBe(0)
    expect(await attempt(db, bia, `insert into public.workout_logs (user_id, exercise_id, set_number) values ($1, $2, 1)`, [ana, exerciseId])).not.toBeNull()
  })

  it('membro registra as próprias séries', async () => {
    expect(await attempt(db, ana, `insert into public.workout_logs (user_id, exercise_id, set_number, reps, load_kg) values ($1, $2, 2, 10, 20)`, [ana, exerciseId])).toBeNull()
  })

  it('não insere exercício em sessão de outro usuário', async () => {
    expect(await attempt(db, bia, `insert into public.workout_exercises (session_id, user_id, exercise_id, sets, reps, rest_s) values ($1, $2, $3, 3, '10', 60)`, [anaSession, bia, exerciseId])).not.toBeNull()
  })
})
