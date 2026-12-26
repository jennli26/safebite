// SQLite persistence for the SafeBite backend.
//
// Tables mirror the spec data model (section 10): users, profiles, products
// (a lookup cache), allergens, allergen_terms (the synonym dictionary), and
// check_results. SQLite is used so the backend runs with zero external setup;
// the schema maps cleanly onto the PostgreSQL design recommended in the spec.

import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { MAJOR_ALLERGENS, ALLERGEN_DICTIONARY } from './data/seed.ts'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DB_PATH = process.env.SAFEBITE_DB || join(__dirname, 'safebite.db')

// Uses Node's built-in SQLite (node:sqlite) so the backend runs with no native
// build step. The API mirrors better-sqlite3 closely (prepare/run/get/all).
const db = new DatabaseSync(DB_PATH)
db.exec('PRAGMA journal_mode = WAL')
db.exec('PRAGMA foreign_keys = ON')

function migrate(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id          TEXT PRIMARY KEY,
      email       TEXT UNIQUE,
      created_at  TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id               TEXT PRIMARY KEY,
      user_id          TEXT,
      profile_name     TEXT NOT NULL,
      allergies        TEXT NOT NULL DEFAULT '[]',
      custom_allergies TEXT NOT NULL DEFAULT '[]',
      risk_level       TEXT NOT NULL DEFAULT 'strict',
      include_traces   INTEGER NOT NULL DEFAULT 1,
      created_at       TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS products (
      barcode            TEXT PRIMARY KEY,
      product_name       TEXT,
      brand              TEXT,
      ingredients_text   TEXT,
      allergen_statement TEXT,
      traces_statement   TEXT,
      image_url          TEXT,
      country            TEXT,
      data_source        TEXT,
      last_updated       TEXT,
      cached_at          TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS allergens (
      id        TEXT PRIMARY KEY,
      name      TEXT NOT NULL,
      category  TEXT
    );

    CREATE TABLE IF NOT EXISTS allergen_terms (
      id          TEXT PRIMARY KEY,
      term        TEXT NOT NULL,
      allergen_id TEXT NOT NULL,
      match_type  TEXT NOT NULL DEFAULT 'contains',
      risk_level  TEXT NOT NULL DEFAULT 'high',
      created_at  TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_terms_allergen ON allergen_terms(allergen_id);

    CREATE TABLE IF NOT EXISTS check_results (
      id                TEXT PRIMARY KEY,
      profile_id        TEXT,
      barcode           TEXT,
      result            TEXT NOT NULL,
      matched_allergens TEXT NOT NULL DEFAULT '[]',
      warnings          TEXT NOT NULL DEFAULT '[]',
      created_at        TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_results_profile ON check_results(profile_id);
  `)
}

function seed(): void {
  const now = new Date().toISOString()

  const insertAllergen = db.prepare(
    'INSERT OR IGNORE INTO allergens (id, name, category) VALUES (?, ?, ?)'
  )
  for (const a of MAJOR_ALLERGENS) insertAllergen.run(a.id, a.name, a.category)

  // Seed the dictionary only when empty so admin edits are not overwritten.
  const termCount = countRows('allergen_terms')
  if (termCount === 0) {
    const insertTerm = db.prepare(
      `INSERT INTO allergen_terms (id, term, allergen_id, match_type, risk_level, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    db.exec('BEGIN')
    try {
      for (const r of ALLERGEN_DICTIONARY) {
        insertTerm.run(makeId('term'), r.term, r.allergen, 'contains', 'high', now)
      }
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }

  // Ensure a default anonymous profile exists for clients with no auth.
  const profileCount = countRows('profiles')
  if (profileCount === 0) {
    db.prepare(
      `INSERT INTO profiles (id, user_id, profile_name, allergies, custom_allergies, risk_level, include_traces, created_at)
       VALUES (?, NULL, ?, ?, ?, ?, ?, ?)`
    ).run(
      'profile_default',
      'My profile',
      JSON.stringify(['peanut', 'tree_nut']),
      JSON.stringify([]),
      'strict',
      1,
      now
    )
  }
}

function countRows(table: 'allergen_terms' | 'profiles'): number {
  const row = db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get() as { c: number }
  return row.c
}

export function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`
}

migrate()
seed()

// Allow `node db.ts --seed` to (re)initialize the database from the CLI.
if (process.argv.includes('--seed')) {
  console.log(`SafeBite database ready at ${DB_PATH}`)
}

export default db
