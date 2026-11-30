import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite, type Transaction } from '@electric-sql/pglite'
import { citext } from '@electric-sql/pglite/contrib/citext'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

const root = join(import.meta.dirname, '..', '..')

/** Sobe um Postgres em memória com as migrations reais do projeto aplicadas. */
export async function createTestDb(): Promise<PGlite> {
  const db = await PGlite.create({ extensions: { citext, pg_trgm, pgcrypto } })
  await db.exec(readFileSync(join(root, 'tests/db/supabase-shim.sql'), 'utf8'))
  const dir = join(root, 'supabase/migrations')
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    try {
      await db.exec(readFileSync(join(dir, file), 'utf8'))
    } catch (err) {
      throw new Error(`Falha ao aplicar ${file}: ${(err as Error).message}`)
    }
  }
  return db
}

export async function createUser(db: PGlite, email: string, fullName = 'Teste'): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
    [email, JSON.stringify({ full_name: fullName })],
  )
  return rows[0]!.id
}

export async function makeAdmin(db: PGlite, uid: string) {
  await db.query(`update public.profiles set role = 'admin' where id = $1`, [uid])
}

type Role = 'authenticated' | 'anon' | 'service_role'

/** Executa como um usuário autenticado (RLS ativa). Sempre faz rollback. */
export async function as<T>(db: PGlite, uid: string | null, fn: (tx: Transaction) => Promise<T>, role: Role = 'authenticated'): Promise<T> {
  let result: T
  await db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? ''])
    await tx.exec(`set local role ${role}`)
    result = await fn(tx)
    await tx.rollback()
  }).catch((err) => {
    if (!(err instanceof Error) || !/rollback/i.test(err.message)) throw err
  })
  return result!
}

/** Executa como usuário e retorna o erro (ou null), sem quebrar o teste. */
export async function attempt(db: PGlite, uid: string | null, sql: string, params: unknown[] = [], role: Role = 'authenticated'): Promise<string | null> {
  try {
    await as(db, uid, (tx) => tx.query(sql, params), role)
    return null
  } catch (err) {
    return (err as Error).message
  }
}
