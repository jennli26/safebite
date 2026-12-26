// API client for the SafeBite backend (mirrors web src/lib/api.ts).
//
// Phones can't reach the dev server via "localhost". Set the API base in app.json
// via EXPO_PUBLIC_API_BASE, or edit DEFAULT_API_BASE below to your computer's LAN
// IP, e.g. http://192.168.1.3:4000/api

import type {
  AllergenReferenceResponse,
  AllergyContext,
  BarcodeCheckRequest,
  BarcodeCheckResponse,
  CheckResponse,
  CheckResult,
  ConfirmCheckRequest,
  ConfirmCheckResponse,
  ErrorResponse,
  IngredientsCheckRequest,
  LookupStatus,
  Product,
  Profile
} from '../../../shared/api-types'

const DEFAULT_API_BASE = 'http://192.168.1.3:4000/api'
const API_BASE = process.env.EXPO_PUBLIC_API_BASE || DEFAULT_API_BASE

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
  { method = 'GET', body }: { method?: string; body?: Body } = {}
): Promise<ApiResult<T>> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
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

export function allProfileAllergies(profile: Profile | null | undefined): string[] {
  if (!profile) return []
  return [...new Set([...(profile.allergies || []), ...(profile.custom_allergies || [])])]
}

function profileContext(profile: Profile | null | undefined): AllergyContext {
  return {
    allergies: allProfileAllergies(profile),
    risk_level: profile?.risk_level || 'strict',
    include_traces: profile?.include_traces ?? true
  }
}

export interface ClientCheckResult extends CheckResult {
  checkId: string
}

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

export async function getAllergenReference(): Promise<AllergenReferenceResponse> {
  const { ok, data } = await request<AllergenReferenceResponse>('/allergens')
  if (!ok) throw new Error('allergen_reference_failed')
  return data
}
