// What the backend needs from a database. Routes and services use only this, so
// they work the same with either store.

import type { SeedTerm } from '../data/seed.ts'
import type {
  Allergen,
  CheckHistoryEntry,
  CheckResult,
  DictionaryTerm,
  Product,
  StoredProfile
} from '../../shared/api-types.ts'

export interface SavedCheck {
  profileId?: string
  barcode?: string | null
  result: CheckResult
}

export interface Store {
  name: string
  /** Connects and adds the starting data. Safe to call more than once. */
  ready(): Promise<void>
  close(): Promise<void>

  /** In the spec's order, with any others last. */
  listAllergens(): Promise<Allergen[]>

  listTerms(): Promise<DictionaryTerm[]>
  /** The dictionary in the form the matcher uses. */
  listMatchTerms(): Promise<SeedTerm[]>
  getTerm(id: string): Promise<DictionaryTerm | undefined>
  createTerm(fields: Omit<DictionaryTerm, 'id' | 'created_at'>): Promise<DictionaryTerm>
  updateTerm(term: DictionaryTerm): Promise<void>
  /** Returns false when there is no such term. */
  deleteTerm(id: string): Promise<boolean>

  listProfiles(): Promise<StoredProfile[]>
  getProfile(id: string): Promise<StoredProfile | null>
  createProfile(fields: Omit<StoredProfile, 'id' | 'created_at'>): Promise<StoredProfile>
  updateProfile(profile: StoredProfile): Promise<void>
  /** Returns false when there is no such profile. */
  deleteProfile(id: string): Promise<boolean>

  getCachedProduct(barcode: string): Promise<Product | null>
  /** Adds the product, or replaces the copy already cached. */
  cacheProduct(product: Product): Promise<void>

  /** Saves a check and returns its id. */
  saveCheck(check: SavedCheck): Promise<string>
  /** Most recent checks first. */
  listChecks(limit: number, profileId?: string): Promise<CheckHistoryEntry[]>
}
