// API client for the SafeBite backend (server/, spec sections 7.2, 9.6, 12).
//
// All allergen matching and product lookup now happen on the server; this module
// is the single place the frontend talks to it. In dev, requests go to the
// relative `/api` path which Vite proxies to the backend (see vite.config.ts).
// Override with VITE_API_BASE for other deployments.

import { allProfileAllergies } from './profileStore.tsx'
import { getAdminToken, signInEnabled } from './adminAuth.ts'
import type {
  AllergenReferenceResponse,
  AllergyContext,
  BarcodeCheckRequest,
  BarcodeCheckResponse,
  CheckResponse,
  CheckResult,
  ConfirmCheckRequest,
  ConfirmCheckResponse,
  CreateTermRequest,
  DeletedResponse,
  DictionaryTerm,
  ErrorResponse,
  IngredientsCheckRequest,
  LookupStatus,
  Product,
  Profile,
  TermResponse,
  TermsResponse
} from '../../shared/api-types.ts'

const API_BASE = import.meta.env.VITE_API_BASE || '/api'

// The server could not be reached at all.
export class NetworkError extends Error {
  constructor() {
    super('network_error')
    this.name = 'NetworkError'
  }
}

type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; data: Partial<ErrorResponse> }

async function request<T, Body = never>(
  path: string,
  { method = 'GET', body, admin = false }: { method?: string; body?: Body; admin?: boolean } = {}
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {}
  if (body) headers['Content-Type'] = 'application/json'
  if (admin && signInEnabled) {
    const token = await getAdminToken()
    if (!token) return { ok: false, status: 401, data: { error: 'sign_in_required' } }
    headers.Authorization = `Bearer ${token}`
  }
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined
    })
  } catch {
    throw new NetworkError()
  }
  let data: unknown
  try {
    data = await res.json()
  } catch {
    data = {}
  }
  return { ok: res.ok, status: res.status, data } as ApiResult<T>
}

// The hosted backend sleeps when idle. Waking it as the app opens means it is
// usually ready by the time a product has been scanned.
export function wakeBackend(): void {
  fetch(`${API_BASE}/health`).catch(() => {})
}

// Map an allergy profile (stored client-side) to the inline context the check
// endpoints accept (spec section 7.4). No profile_id is sent because profiles
// are not persisted server-side in the MVP (no auth).
export function profileContext(profile: Profile | null | undefined): AllergyContext {
  return {
    allergies: allProfileAllergies(profile),
    risk_level: profile?.risk_level || 'strict',
    include_traces: profile?.include_traces ?? true
  }
}

export interface ClientCheckResult extends CheckResult {
  checkId: string
}

// Normalize a check response into the shape the result UI expects.
function normalizeResult(data: CheckResponse): ClientCheckResult {
  return {
    result: data.result,
    displayResult: data.display_result,
    matchedAllergens: data.matched_allergens || [],
    warnings: data.warnings || [],
    highlightedIngredients: data.highlighted_ingredients || [],
    message: data.message || '',
    checkId: data.check_id
  }
}

export const BARCODE_STATUS = {
  FOUND: 'product_found',
  NOT_FOUND: 'product_not_found',
  ERROR: 'lookup_error'
} as const satisfies Record<string, LookupStatus>

export type BarcodeLookup =
  | { status: 'product_found'; product: Product; ingredientDataMissing: boolean }
  | { status: 'product_not_found' | 'lookup_error'; message?: string }

// POST /api/check/barcode — look up a product for confirmation.
export async function lookupBarcode(barcode: string): Promise<BarcodeLookup> {
  try {
    const { ok, data } = await request<BarcodeCheckResponse, BarcodeCheckRequest>('/check/barcode', {
      method: 'POST',
      body: { barcode }
    })
    if (ok && data.status === 'product_found') {
      return {
        status: BARCODE_STATUS.FOUND,
        product: data.product,
        ingredientDataMissing: !!data.ingredient_data_missing
      }
    }
    if (data.status === 'product_not_found') {
      return { status: BARCODE_STATUS.NOT_FOUND, message: data.message }
    }
    return {
      status: BARCODE_STATUS.ERROR,
      message: 'message' in data ? data.message : undefined
    }
  } catch {
    return { status: BARCODE_STATUS.ERROR }
  }
}

// POST /api/check/confirm — run the allergen match for a confirmed product.
export async function confirmCheck({
  barcode,
  profile
}: {
  barcode: string
  profile: Profile
}): Promise<ClientCheckResult> {
  const { ok, data } = await request<ConfirmCheckResponse, ConfirmCheckRequest>('/check/confirm', {
    method: 'POST',
    body: { barcode, user_confirmed_product: true, ...profileContext(profile) }
  })
  if (!ok) throw new Error(data.error || 'check_failed')
  return normalizeResult(data)
}

// POST /api/check/ingredients — manual / OCR ingredient check.
export async function checkIngredients({
  ingredientsText,
  tracesStatement,
  barcode,
  profile
}: {
  ingredientsText: string
  tracesStatement?: string
  barcode?: string
  profile: Profile
}): Promise<ClientCheckResult> {
  const { ok, data } = await request<CheckResponse, IngredientsCheckRequest>('/check/ingredients', {
    method: 'POST',
    body: {
      ingredients_text: ingredientsText,
      traces_statement: tracesStatement,
      barcode,
      ...profileContext(profile)
    }
  })
  if (!ok) throw new Error(data.error || 'check_failed')
  return normalizeResult(data)
}

// GET /api/allergens — major allergens, suggested custom, risk levels, dictionary.
export async function getAllergenReference(): Promise<AllergenReferenceResponse> {
  const { ok, data } = await request<AllergenReferenceResponse>('/allergens')
  if (!ok) throw new Error('allergen_reference_failed')
  return data
}

// --- Admin dictionary (spec section 9.6) ---------------------------------

export async function getDictionary(): Promise<DictionaryTerm[]> {
  const { ok, data } = await request<TermsResponse>('/admin/terms', { admin: true })
  if (!ok) throw new Error(data.error || 'dictionary_failed')
  return data.terms || []
}

export async function addDictionaryTerm({
  term,
  allergenId
}: {
  term: string
  allergenId: string
}): Promise<DictionaryTerm> {
  const { ok, data } = await request<TermResponse, CreateTermRequest>('/admin/terms', {
    method: 'POST',
    body: { term, allergen_id: allergenId },
    admin: true
  })
  if (!ok) throw new Error(data.error || 'add_term_failed')
  return data.term
}

export async function deleteDictionaryTerm(id: string): Promise<string> {
  const { ok, data } = await request<DeletedResponse>(`/admin/terms/${id}`, {
    method: 'DELETE',
    admin: true
  })
  if (!ok) throw new Error(data.error || 'delete_term_failed')
  return data.deleted
}
