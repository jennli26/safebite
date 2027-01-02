// Everything SafeBite stores, as plain functions.
//
// The rest of the backend only uses these, never SQL, so moving to another kind
// of database means rewriting this file (and db/) and nothing else.
// test/api.test.ts checks the behavior any replacement has to keep.

import { db, ready } from './db/connection.ts'
import { makeId } from './db/ids.ts'
import { MAJOR_ALLERGENS } from './data/seed.ts'
import type { SeedTerm } from './data/seed.ts'
import type { CheckResultRow, ProfileRow } from './db-types.ts'
import type {
  Allergen,
  CheckHistoryEntry,
  CheckResult,
  DictionaryTerm,
  Product,
  StoredProfile
} from '../shared/api-types.ts'

export { ready }
export const storeName = db.name
export const closeStore = () => db.close()

// --- Allergens and their synonym dictionary --------------------------------

// List allergens in the spec's order, with any others last.
const SEED_ORDER = MAJOR_ALLERGENS.map((a) => a.id)
function seedPosition(id: string): number {
  const i = SEED_ORDER.indexOf(id)
  return i === -1 ? SEED_ORDER.length : i
}

export async function listAllergens(): Promise<Allergen[]> {
  const allergens = await db.all<Allergen>('SELECT id, name, category FROM allergens')
  return allergens.sort((a, b) => seedPosition(a.id) - seedPosition(b.id))
}

const TERM_COLUMNS = 'id, term, allergen_id, match_type, risk_level, created_at'

export function listTerms(): Promise<DictionaryTerm[]> {
  return db.all<DictionaryTerm>(`SELECT ${TERM_COLUMNS} FROM allergen_terms ORDER BY allergen_id, term`)
}

/** The dictionary in the form the matcher uses. */
export function listMatchTerms(): Promise<SeedTerm[]> {
  return db.all<SeedTerm>('SELECT term, allergen_id AS allergen FROM allergen_terms')
}

export function getTerm(id: string): Promise<DictionaryTerm | undefined> {
  return db.get<DictionaryTerm>(`SELECT ${TERM_COLUMNS} FROM allergen_terms WHERE id = @id`, { id })
}

export async function createTerm(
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

export async function updateTerm(term: DictionaryTerm): Promise<void> {
  const { id, allergen_id, match_type, risk_level } = term
  await db.run(
    `UPDATE allergen_terms SET term = @term, allergen_id = @allergen_id,
       match_type = @match_type, risk_level = @risk_level WHERE id = @id`,
    { id, term: term.term, allergen_id, match_type, risk_level }
  )
}

/** Returns false when there is no such term. */
export async function deleteTerm(id: string): Promise<boolean> {
  return (await db.run('DELETE FROM allergen_terms WHERE id = @id', { id })) > 0
}

// --- Profiles --------------------------------------------------------------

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

export async function listProfiles(): Promise<StoredProfile[]> {
  const rows = await db.all<ProfileRow>('SELECT * FROM profiles ORDER BY created_at ASC')
  return rows.map(rowToProfile)
}

export async function getProfile(id: string): Promise<StoredProfile | null> {
  const row = await db.get<ProfileRow>('SELECT * FROM profiles WHERE id = @id', { id })
  return row ? rowToProfile(row) : null
}

export async function createProfile(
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

export async function updateProfile(profile: StoredProfile): Promise<void> {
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

/** Returns false when there is no such profile. */
export async function deleteProfile(id: string): Promise<boolean> {
  return (await db.run('DELETE FROM profiles WHERE id = @id', { id })) > 0
}

// --- Cached products ---------------------------------------------------------

const PRODUCT_COLUMNS = [
  'product_name', 'brand', 'ingredients_text', 'allergen_statement', 'traces_statement',
  'image_url', 'country', 'data_source', 'last_updated', 'cached_at'
]

export async function getCachedProduct(barcode: string): Promise<Product | null> {
  const row = await db.get<Product & { cached_at: string }>(
    'SELECT * FROM products WHERE barcode = @barcode',
    { barcode: String(barcode).trim() }
  )
  if (!row) return null
  const { cached_at, ...product } = row
  return product
}

/** Adds the product, or replaces the copy already cached. */
export async function cacheProduct(product: Product): Promise<void> {
  const columns = ['barcode', ...PRODUCT_COLUMNS]
  await db.run(
    `INSERT INTO products (${columns.join(', ')}) VALUES (${columns.map((c) => `@${c}`).join(', ')})
     ON CONFLICT (barcode) DO UPDATE SET ${PRODUCT_COLUMNS.map((c) => `${c} = excluded.${c}`).join(', ')}`,
    { ...product, cached_at: new Date().toISOString() }
  )
}

// --- Check history -------------------------------------------------------------

/** Saves a check and returns its id. */
export async function saveCheck({
  profileId,
  barcode,
  result
}: {
  profileId?: string
  barcode?: string | null
  result: CheckResult
}): Promise<string> {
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

/** Most recent checks first. */
export async function listChecks(limit: number, profileId?: string): Promise<CheckHistoryEntry[]> {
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
