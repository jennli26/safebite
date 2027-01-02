// SQLite store: used for local development and tests, with no external setup.

import { DatabaseSync } from 'node:sqlite'
import { ALLERGEN_DICTIONARY, MAJOR_ALLERGENS } from '../data/seed.ts'
import { inSpecOrder, makeId, once } from './shared.ts'
import type { SeedTerm } from '../data/seed.ts'
import type { SavedCheck, Store } from './types.ts'
import type {
  Allergen,
  CheckHistoryEntry,
  DictionaryTerm,
  Product,
  ResultType,
  RiskLevel,
  StoredProfile
} from '../../shared/api-types.ts'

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

// Rows whose stored form differs from the API model: arrays are JSON-encoded TEXT
// and booleans are 0/1 integers.
interface ProfileRow {
  id: string
  user_id: string | null
  profile_name: string
  allergies: string
  custom_allergies: string
  risk_level: RiskLevel
  include_traces: number
  created_at: string
}

interface CheckResultRow {
  id: string
  profile_id: string | null
  barcode: string | null
  result: ResultType
  matched_allergens: string
  warnings: string
  created_at: string
}

const TERM_COLUMNS = 'id, term, allergen_id, match_type, risk_level, created_at'

const PRODUCT_COLUMNS = [
  'product_name', 'brand', 'ingredients_text', 'allergen_statement', 'traces_statement',
  'image_url', 'country', 'data_source', 'last_updated', 'cached_at'
]

function rowToProfile(row: ProfileRow): StoredProfile {
  return {
    id: row.id,
    user_id: row.user_id,
    profile_name: row.profile_name,
    allergies: JSON.parse(row.allergies || '[]'),
    custom_allergies: JSON.parse(row.custom_allergies || '[]'),
    risk_level: row.risk_level,
    include_traces: !!row.include_traces,
    created_at: row.created_at
  }
}

type Params = Record<string, string | number | null>

export function createSqliteStore(path: string): Store {
  let file: DatabaseSync | undefined
  const open = () => {
    if (!file) throw new Error('database is not open')
    return file
  }

  // Direct access, for use while setting up.
  const raw = {
    all: <T>(sql: string, params: Params = {}) => open().prepare(sql).all(params) as T[],
    run: (sql: string, params: Params = {}) => Number(open().prepare(sql).run(params).changes)
  }

  function countRows(table: 'allergen_terms' | 'profiles'): number {
    return raw.all<{ c: number }>(`SELECT COUNT(*) AS c FROM ${table}`)[0].c
  }

  function seed(): void {
    const now = new Date().toISOString()

    for (const a of MAJOR_ALLERGENS) {
      raw.run(
        `INSERT INTO allergens (id, name, category)
         VALUES (@id, @name, @category)
         ON CONFLICT (id) DO NOTHING`,
        { id: a.id, name: a.name, category: a.category }
      )
    }

    // Seed the dictionary only when empty so admin edits are not overwritten.
    if (countRows('allergen_terms') === 0) {
      for (const r of ALLERGEN_DICTIONARY) {
        raw.run(
          `INSERT INTO allergen_terms (id, term, allergen_id, match_type, risk_level, created_at)
           VALUES (@id, @term, @allergen_id, 'contains', 'high', @now)`,
          { id: makeId('term'), term: r.term, allergen_id: r.allergen, now }
        )
      }
    }

    // Ensure a default anonymous profile exists for clients with no auth.
    if (countRows('profiles') === 0) {
      raw.run(
        `INSERT INTO profiles (id, user_id, profile_name, allergies, custom_allergies, risk_level, include_traces, created_at)
         VALUES ('profile_default', NULL, 'My profile', @allergies, '[]', 'strict', 1, @now)`,
        { allergies: JSON.stringify(['peanut', 'tree_nut']), now }
      )
    }
  }

  const ready = once(async () => {
    file ??= new DatabaseSync(path)
    file.exec('PRAGMA journal_mode = WAL')
    file.exec('PRAGMA foreign_keys = ON')
    file.exec('BEGIN IMMEDIATE')
    try {
      file.exec(SCHEMA)
      seed()
      file.exec('COMMIT')
    } catch (e) {
      file.exec('ROLLBACK')
      throw e
    }
  })

  const db = {
    all: async <T>(sql: string, params?: Params) => (await ready(), raw.all<T>(sql, params)),
    get: async <T>(sql: string, params?: Params) =>
      (await ready(), raw.all<T>(sql, params)[0] as T | undefined),
    run: async (sql: string, params?: Params) => (await ready(), raw.run(sql, params))
  }

  // --- Allergens and their synonym dictionary --------------------------------

  async function listAllergens(): Promise<Allergen[]> {
    const allergens = await db.all<Allergen>('SELECT id, name, category FROM allergens')
    return inSpecOrder(allergens)
  }

  function listTerms(): Promise<DictionaryTerm[]> {
    return db.all<DictionaryTerm>(`SELECT ${TERM_COLUMNS} FROM allergen_terms ORDER BY allergen_id, term`)
  }

  function listMatchTerms(): Promise<SeedTerm[]> {
    return db.all<SeedTerm>('SELECT term, allergen_id AS allergen FROM allergen_terms')
  }

  function getTerm(id: string): Promise<DictionaryTerm | undefined> {
    return db.get<DictionaryTerm>(`SELECT ${TERM_COLUMNS} FROM allergen_terms WHERE id = @id`, { id })
  }

  async function createTerm(
    fields: Omit<DictionaryTerm, 'id' | 'created_at'>
  ): Promise<DictionaryTerm> {
    const term = { ...fields, id: makeId('term'), created_at: new Date().toISOString() }
    await db.run(
      `INSERT INTO allergen_terms (id, term, allergen_id, match_type, risk_level, created_at)
       VALUES (@id, @term, @allergen_id, @match_type, @risk_level, @created_at)`,
      term
    )
    return term
  }

  async function updateTerm(term: DictionaryTerm): Promise<void> {
    const { id, allergen_id, match_type, risk_level } = term
    await db.run(
      `UPDATE allergen_terms SET term = @term, allergen_id = @allergen_id,
         match_type = @match_type, risk_level = @risk_level WHERE id = @id`,
      { id, term: term.term, allergen_id, match_type, risk_level }
    )
  }

  async function deleteTerm(id: string): Promise<boolean> {
    return (await db.run('DELETE FROM allergen_terms WHERE id = @id', { id })) > 0
  }

  // --- Profiles --------------------------------------------------------------

  async function listProfiles(): Promise<StoredProfile[]> {
    const rows = await db.all<ProfileRow>('SELECT * FROM profiles ORDER BY created_at ASC')
    return rows.map(rowToProfile)
  }

  async function getProfile(id: string): Promise<StoredProfile | null> {
    const row = await db.get<ProfileRow>('SELECT * FROM profiles WHERE id = @id', { id })
    return row ? rowToProfile(row) : null
  }

  async function createProfile(
    fields: Omit<StoredProfile, 'id' | 'created_at'>
  ): Promise<StoredProfile> {
    const profile = { ...fields, id: makeId('profile'), created_at: new Date().toISOString() }
    await db.run(
      `INSERT INTO profiles (id, user_id, profile_name, allergies, custom_allergies, risk_level, include_traces, created_at)
       VALUES (@id, @user_id, @profile_name, @allergies, @custom_allergies, @risk_level, @include_traces, @created_at)`,
      {
        id: profile.id,
        user_id: profile.user_id ?? null,
        profile_name: profile.profile_name,
        allergies: JSON.stringify(profile.allergies),
        custom_allergies: JSON.stringify(profile.custom_allergies),
        risk_level: profile.risk_level,
        include_traces: profile.include_traces ? 1 : 0,
        created_at: profile.created_at
      }
    )
    return profile
  }

  async function updateProfile(profile: StoredProfile): Promise<void> {
    await db.run(
      `UPDATE profiles SET profile_name = @profile_name, allergies = @allergies,
         custom_allergies = @custom_allergies, risk_level = @risk_level,
         include_traces = @include_traces WHERE id = @id`,
      {
        id: profile.id,
        profile_name: profile.profile_name,
        allergies: JSON.stringify(profile.allergies),
        custom_allergies: JSON.stringify(profile.custom_allergies),
        risk_level: profile.risk_level,
        include_traces: profile.include_traces ? 1 : 0
      }
    )
  }

  async function deleteProfile(id: string): Promise<boolean> {
    return (await db.run('DELETE FROM profiles WHERE id = @id', { id })) > 0
  }

  // --- Cached products ---------------------------------------------------------

  async function getCachedProduct(barcode: string): Promise<Product | null> {
    const row = await db.get<Product & { cached_at: string }>(
      'SELECT * FROM products WHERE barcode = @barcode',
      { barcode: String(barcode).trim() }
    )
    if (!row) return null
    const { cached_at, ...product } = row
    return product
  }

  async function cacheProduct(product: Product): Promise<void> {
    const columns = ['barcode', ...PRODUCT_COLUMNS]
    await db.run(
      `INSERT INTO products (${columns.join(', ')}) VALUES (${columns.map((c) => `@${c}`).join(', ')})
       ON CONFLICT (barcode) DO UPDATE SET ${PRODUCT_COLUMNS.map((c) => `${c} = excluded.${c}`).join(', ')}`,
      { ...product, cached_at: new Date().toISOString() }
    )
  }

  // --- Check history -------------------------------------------------------------

  async function saveCheck({ profileId, barcode, result }: SavedCheck): Promise<string> {
    const id = makeId('check')
    await db.run(
      `INSERT INTO check_results (id, profile_id, barcode, result, matched_allergens, warnings, created_at)
       VALUES (@id, @profile_id, @barcode, @result, @matched_allergens, @warnings, @created_at)`,
      {
        id,
        profile_id: profileId || null,
        barcode: barcode ? String(barcode) : null,
        result: result.result,
        matched_allergens: JSON.stringify(result.matchedAllergens),
        warnings: JSON.stringify(result.warnings),
        created_at: new Date().toISOString()
      }
    )
    return id
  }

  async function listChecks(limit: number, profileId?: string): Promise<CheckHistoryEntry[]> {
    const rows = await db.all<CheckResultRow>(
      `SELECT * FROM check_results ${profileId ? 'WHERE profile_id = @profile_id' : ''}
       ORDER BY created_at DESC LIMIT @limit`,
      profileId ? { profile_id: profileId, limit } : { limit }
    )
    return rows.map((r) => ({
      id: r.id,
      profile_id: r.profile_id,
      barcode: r.barcode,
      result: r.result,
      matched_allergens: JSON.parse(r.matched_allergens || '[]'),
      warnings: JSON.parse(r.warnings || '[]'),
      created_at: r.created_at
    }))
  }

  return {
    name: 'SQLite',
    ready,
    async close() {
      file?.close()
      file = undefined
    },
    listAllergens,
    listTerms,
    listMatchTerms,
    getTerm,
    createTerm,
    updateTerm,
    deleteTerm,
    listProfiles,
    getProfile,
    createProfile,
    updateProfile,
    deleteProfile,
    getCachedProduct,
    cacheProduct,
    saveCheck,
    listChecks
  }
}
