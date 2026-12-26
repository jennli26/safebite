// Types shared by the SafeBite server, web, and mobile packages.
//
// Types only: import with `import type` so nothing here is needed at runtime.
// Allergen ids are plain strings because users can add custom allergens.

export type ResultType =
  | 'contains_allergen'
  | 'possible_risk'
  | 'no_match'
  | 'ingredient_unavailable'

export type RiskLevel = 'standard' | 'strict' | 'custom'

export type LookupStatus = 'product_found' | 'product_not_found' | 'lookup_error'

// --- Models ---------------------------------------------------------------

export interface Allergen {
  id: string
  name: string
  category: string | null
}

export interface RiskLevelOption {
  id: RiskLevel
  name: string
  description: string
}

export interface DictionaryTerm {
  id: string
  term: string
  allergen_id: string
  match_type: string
  risk_level: string
  created_at: string
}

export interface Profile {
  id: string
  profile_name: string
  allergies: string[]
  custom_allergies: string[]
  risk_level: RiskLevel
  include_traces: boolean
}

/** A profile persisted by the server, as opposed to one kept on the client. */
export interface StoredProfile extends Profile {
  user_id: string | null
  created_at: string
}

export interface Product {
  barcode: string
  product_name: string
  brand: string
  ingredients_text: string
  allergen_statement: string
  traces_statement: string
  image_url: string
  country: string
  data_source: string
  last_updated: string
}

/** The product behind a result; manually entered ones lack most database fields. */
export type CheckedProduct = Partial<Product> &
  Pick<Product, 'barcode' | 'product_name' | 'data_source'>

export interface MatchedAllergen {
  allergen: string
  matchedTerm: string
  source: 'ingredients_text' | 'allergen_statement'
}

export interface CrossContactWarning {
  type: 'cross_contact'
  allergen: string
  text: string
}

export interface HighlightedIngredient {
  text: string
  allergen: string | null
}

export interface CheckResult {
  result: ResultType
  displayResult: string
  matchedAllergens: MatchedAllergen[]
  warnings: CrossContactWarning[]
  highlightedIngredients: HighlightedIngredient[]
  message: string
}

// --- Requests -------------------------------------------------------------

/** Either a stored profile id or the inline allergy fields. */
export interface AllergyContext {
  profile_id?: string
  allergies?: string[]
  risk_level?: RiskLevel
  include_traces?: boolean
}

export interface BarcodeCheckRequest {
  barcode: string
  profile_id?: string
}

export interface ConfirmCheckRequest extends AllergyContext {
  barcode: string
  user_confirmed_product?: boolean
}

export interface IngredientsCheckRequest extends AllergyContext {
  ingredients_text: string
  allergen_statement?: string
  traces_statement?: string
  barcode?: string
}

export type CreateProfileRequest = Partial<Omit<StoredProfile, 'id' | 'created_at'>>

export type UpdateProfileRequest = Partial<Omit<Profile, 'id'>>

export interface CreateTermRequest {
  term: string
  allergen_id: string
  match_type?: string
  risk_level?: string
}

export type UpdateTermRequest = Partial<CreateTermRequest>

// --- Responses ------------------------------------------------------------

export interface ErrorResponse {
  error: string
  message?: string
  status?: string
}

export interface LookupFailedResponse {
  status: Exclude<LookupStatus, 'product_found'>
  message: string
}

export interface ProductFoundResponse {
  status: 'product_found'
  product: Product
  from_cache: boolean
  ingredient_data_missing: boolean
  requires_user_confirmation: true
}

export type BarcodeCheckResponse = ProductFoundResponse | LookupFailedResponse

export interface CheckResponse {
  check_id: string
  result: ResultType
  display_result: string
  matched_allergens: MatchedAllergen[]
  warnings: CrossContactWarning[]
  highlighted_ingredients: HighlightedIngredient[]
  message: string
}

export interface ConfirmCheckResponse extends CheckResponse {
  product: Product
}

export interface CheckHistoryEntry {
  id: string
  profile_id: string | null
  barcode: string | null
  result: ResultType
  matched_allergens: MatchedAllergen[]
  warnings: CrossContactWarning[]
  created_at: string
}

export interface CheckHistoryResponse {
  history: CheckHistoryEntry[]
}

export interface AllergenReferenceResponse {
  allergens: Allergen[]
  suggested_custom: string[]
  risk_levels: RiskLevelOption[]
  dictionary: Omit<DictionaryTerm, 'created_at'>[]
}

export interface ProfilesResponse {
  profiles: StoredProfile[]
}

export interface ProfileResponse {
  profile: StoredProfile
}

export interface TermsResponse {
  terms: DictionaryTerm[]
}

export interface TermResponse {
  term: DictionaryTerm
}

export interface DeletedResponse {
  deleted: string
}
