// API client for the SafeBite backend (mirrors web src/lib/api.ts).
//
// Phones can't reach the dev server via "localhost". Set the API base in app.json
// via EXPO_PUBLIC_API_BASE, or edit DEFAULT_API_BASE below to your computer's LAN
// IP, e.g. http://192.168.1.3:4000/api

const DEFAULT_API_BASE = 'http://192.168.1.3:4000/api'
const API_BASE = process.env.EXPO_PUBLIC_API_BASE || DEFAULT_API_BASE

async function request(path, { method = 'GET', body } = {}) {
  let res
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    })
  } catch (e) {
    const err = new Error('network_error')
    err.networkError = true
    throw err
  }
  let data = {}
  try {
    data = await res.json()
  } catch {
    data = {}
  }
  return { ok: res.ok, status: res.status, data }
}

export function allProfileAllergies(profile) {
  if (!profile) return []
  return [...new Set([...(profile.allergies || []), ...(profile.custom_allergies || [])])]
}

function profileContext(profile) {
  return {
    allergies: allProfileAllergies(profile),
    risk_level: profile?.risk_level || 'strict',
    include_traces: profile?.include_traces ?? true
  }
}

function normalizeResult(data) {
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
}

export async function lookupBarcode(barcode) {
  try {
    const { ok, data } = await request('/check/barcode', {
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
    return { status: BARCODE_STATUS.ERROR, message: data.message }
  } catch {
    return { status: BARCODE_STATUS.ERROR }
  }
}

export async function confirmCheck({ barcode, profile }) {
  const { ok, data } = await request('/check/confirm', {
    method: 'POST',
    body: { barcode, user_confirmed_product: true, ...profileContext(profile) }
  })
  if (!ok) throw new Error(data.error || 'check_failed')
  return normalizeResult(data)
}

export async function checkIngredients({ ingredientsText, tracesStatement, barcode, profile }) {
  const { ok, data } = await request('/check/ingredients', {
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

export async function getAllergenReference() {
  const { ok, data } = await request('/allergens')
  if (!ok) throw new Error('allergen_reference_failed')
  return data
}
