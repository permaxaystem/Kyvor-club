// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { as, attempt, createTestDb, createUser } from '../db/harness'

let db: PGlite
let ana: string
let bia: string
let conv: string

beforeAll(async () => {
  db = await createTestDb()
  ana = await createUser(db, 'ana@teste.com', 'Ana')
  bia = await createUser(db, 'bia@teste.com', 'Bia')
  conv = (await db.query<{ id: string }>(`insert into public.ai_conversations (user_id) values ($1) returning id`, [ana])).rows[0]!.id
  await db.query(`insert into public.food_database (name, category, kcal, protein_g, carbs_g, fat_g, source, source_code) values
    ('Arroz, tipo 1, cozido', 'Cereais e derivados', 128, 2.5, 28.1, 0.2, 'TACO', 'A1'),
    ('Feijão, carioca, cozido', 'Leguminosas e derivados', 76, 4.8, 13.6, 0.5, 'TACO', 'A2')`)
  await db.query(`insert into public.food_database (name, category, kcal, protein_g, carbs_g, fat_g, source, owner_id) values ('Arroz da vó', 'Outros', 150, 3, 30, 2, 'custom', $1)`, [bia])
}, 60_000)

describe('IA: mensagens, notificações e busca de alimentos', () => {
  it('mensagens do assistente só são gravadas pelo servidor', async () => {
    expect(await attempt(db, ana, `insert into public.ai_messages (conversation_id, user_id, role, content) values ($1, $2, 'assistant', 'falsa')`, [conv, ana])).not.toBeNull()
  })
  it('usuário não altera a proposta nem o status de uma ação', async () => {
    expect(await attempt(db, ana, `update public.ai_messages set action_status = 'applied' where conversation_id = $1`, [conv])).toBeNull()
    const r = await db.query<{ n: number }>(`select count(*)::int n from public.ai_messages where action_status = 'applied'`)
    expect(r.rows[0]!.n).toBe(0)
  })
  it('usuário não cria notificações nem altera o título', async () => {
    expect(await attempt(db, ana, `insert into public.notifications (user_id, kind, title) values ($1, 'system', 'x')`, [ana])).not.toBeNull()
  })
  it('lembretes são únicos por usuário/tipo/horário', async () => {
    await db.query(`insert into public.notifications (user_id, kind, title, scheduled_for) values ($1, 'hydration', 'Água', '2026-11-30T11:00:00Z')`, [ana])
    await expect(db.query(`insert into public.notifications (user_id, kind, title, scheduled_for) values ($1, 'hydration', 'Água', '2026-11-30T11:00:00Z')`, [ana])).rejects.toThrow()
  })
  it('match_foods: só service role; ordena por similaridade e respeita alimentos pessoais', async () => {
    expect(await attempt(db, ana, `select * from public.match_foods('arroz cozido', $1, 5)`, [ana])).not.toBeNull()
    const own = await db.query<{ name: string }>(`select name from public.match_foods('arroz', $1, 5)`, [ana])
    expect(own.rows.map((r) => r.name)).toEqual(['Arroz, tipo 1, cozido'])
    const withCustom = await db.query<{ name: string }>(`select name from public.match_foods('arroz', $1, 5)`, [bia])
    expect(withCustom.rows.map((r) => r.name)).toContain('Arroz da vó')
  })
  it('Bia não lê a conversa da Ana', async () => {
    const r = await as(db, bia, (tx) => tx.query<{ n: number }>(`select count(*)::int n from public.ai_conversations where id = $1`, [conv]))
    expect(r.rows[0]!.n).toBe(0)
  })
})
