// Persistence for the SafeBite backend.
//
// Tables mirror the spec data model (section 10): users, profiles, products
// (a lookup cache), allergens, allergen_terms (the synonym dictionary), and
// check_results. Local development and tests use SQLite so the backend runs with
// zero external setup; setting AZURE_SQL_SERVER switches to Azure SQL.

import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { MAJOR_ALLERGENS, ALLERGEN_DICTIONARY } from './data/seed.ts'
import { createMssqlDriver } from './db/mssql.ts'
import { createSqliteDriver } from './db/sqlite.ts'
import type { Driver, Queries } from './db/types.ts'

function chooseDriver(): Driver {
  const { AZURE_SQL_SERVER, SAFEBITE_DB, NODE_ENV } = process.env
  if (AZURE_SQL_SERVER) return createMssqlDriver(AZURE_SQL_SERVER)
  // A container's disk is temporary, so falling back silently would lose data.
  if (NODE_ENV === 'production' && !SAFEBITE_DB) {
    throw new Error('Set AZURE_SQL_SERVER (or SAFEBITE_DB for a SQLite file) in production')
  }
  const here = dirname(fileURLToPath(import.meta.url))
  return createSqliteDriver(SAFEBITE_DB || join(here, 'safebite.db'))
}

const driver = chooseDriver()

async function seed(tx: Queries): Promise<void> {
  const now = new Date().toISOString()

  for (const a of MAJOR_ALLERGENS) {
    await tx.run(
      `INSERT INTO allergens (id, name, category)
       SELECT @id, @name, @category
       WHERE NOT EXISTS (SELECT 1 FROM allergens WHERE id = @id)`,
      { id: a.id, name: a.name, category: a.category }
    )
  }

  // Seed the dictionary only when empty so admin edits are not overwritten.
  if ((await countRows(tx, 'allergen_terms')) === 0) {
    for (const r of ALLERGEN_DICTIONARY) {
      await tx.run(
        `INSERT INTO allergen_terms (id, term, allergen_id, match_type, risk_level, created_at)
         VALUES (@id, @term, @allergen_id, 'contains', 'high', @now)`,
        { id: makeId('term'), term: r.term, allergen_id: r.allergen, now }
      )
    }
  }

  // Ensure a default anonymous profile exists for clients with no auth.
  if ((await countRows(tx, 'profiles')) === 0) {
    await tx.run(
      `INSERT INTO profiles (id, user_id, profile_name, allergies, custom_allergies, risk_level, include_traces, created_at)
       VALUES ('profile_default', NULL, 'My profile', @allergies, '[]', 'strict', 1, @now)`,
      { allergies: JSON.stringify(['peanut', 'tree_nut']), now }
    )
  }
}

async function countRows(tx: Queries, table: 'allergen_terms' | 'profiles'): Promise<number> {
  return (await tx.get<{ c: number }>(`SELECT COUNT(*) AS c FROM ${table}`))!.c
}

export function makeId(prefix: string): string {
  return `${prefix}_${randomUUID()}`
}

// Connects and prepares the tables once. A failed attempt is forgotten so the
// next request tries again instead of leaving the server broken until restart.
let setup: Promise<void> | undefined
export function ready(): Promise<void> {
  setup ??= (async () => {
    await driver.connect()
    await driver.exclusive(seed)
  })().catch((e) => {
    setup = undefined
    throw e
  })
  return setup
}

const db = {
  limitClause: driver.limitClause,
  all: (async (sql, params) => (await ready(), driver.all(sql, params))) as Queries['all'],
  get: (async (sql, params) => (await ready(), driver.get(sql, params))) as Queries['get'],
  run: (async (sql, params) => (await ready(), driver.run(sql, params))) as Queries['run'],
  close: () => driver.close()
}

// Allow `node db.ts --seed` to (re)initialize the database from the CLI.
if (process.argv.includes('--seed')) {
  await ready()
  console.log(`SafeBite database ready (${driver.name})`)
  await db.close()
}

export default db
