// SQLite driver: used for local development and tests, with no external setup.

import { DatabaseSync } from 'node:sqlite'
import type { Driver, Params, Queries } from './types.ts'

const SCHEMA = `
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
`

export function createSqliteDriver(path: string): Driver {
  let db: DatabaseSync | undefined
  const open = () => {
    if (!db) throw new Error('database is not open')
    return db
  }

  const queries: Queries = {
    async all<T>(sql: string, params: Params = {}) {
      return open().prepare(sql).all(params) as T[]
    },
    async get<T>(sql: string, params: Params = {}) {
      return open().prepare(sql).get(params) as T | undefined
    },
    async run(sql, params = {}) {
      return Number(open().prepare(sql).run(params).changes)
    }
  }

  return {
    ...queries,
    name: 'sqlite',
    limitClause: 'LIMIT @limit',
    async connect() {
      if (db) return
      db = new DatabaseSync(path)
      db.exec('PRAGMA journal_mode = WAL')
      db.exec('PRAGMA foreign_keys = ON')
    },
    async exclusive(work) {
      open().exec('BEGIN IMMEDIATE')
      try {
        open().exec(SCHEMA)
        await work(queries)
        open().exec('COMMIT')
      } catch (e) {
        open().exec('ROLLBACK')
        throw e
      }
    },
    async close() {
      db?.close()
      db = undefined
    }
  }
}
