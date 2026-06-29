// API client for the SafeBite backend (server/, spec sections 7.2, 9.6, 12).
//
// All allergen matching and product lookup now happen on the server; this module
// is the single place the frontend talks to it. In dev, requests go to the
// relative `/api` path which Vite proxies to the backend (see vite.config.js).
// Override with VITE_API_BASE for other deployments.

import { allProfileAllergies } from './profileStore.jsx'

const API_BASE = import.meta.env.VITE_API_BASE || '/api'

async function request(path, { method = 'GET', body } = {}) {
  let res
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    })
  } catch (e) {
    // Network / server-down failure.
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

// Map an allergy profile (stored client-side) to the inline context the check
// endpoints accept (spec section 7.4). No profile_id is sent because profiles
// are not persisted server-side in the MVP (no auth).
export function profileContext(profile) {
  return {
    allergies: allProfileAllergies(profile),
    risk_level: profile?.risk_level || 'strict',
    include_traces: profile?.include_traces ?? true
  }
}

// Normalize a check response into the shape the result UI expects.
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

// POST /api/check/barcode — look up a product for confirmation.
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

// POST /api/check/confirm — run the allergen match for a confirmed product.
export async function confirmCheck({ barcode, profile }) {
  const { ok, data } = await request('/check/confirm', {
    method: 'POST',
    body: { barcode, user_confirmed_product: true, ...profileContext(profile) }
  })
  if (!ok) throw new Error(data.error || 'check_failed')
  return normalizeResult(data)
}

// POST /api/check/ingredients — manual / OCR ingredient check.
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

// GET /api/allergens — major allergens, suggested custom, risk levels, dictionary.
export async function getAllergenReference() {
  const { ok, data } = await request('/allergens')
  if (!ok) throw new Error('allergen_reference_failed')
  return data
}

// --- Admin dictionary (spec section 9.6) ---------------------------------

export async function getDictionary() {
  const { ok, data } = await request('/admin/terms')
  if (!ok) throw new Error('dictionary_failed')
  return data.terms || []
}

export async function addDictionaryTerm({ term, allergenId }) {
  const { ok, data } = await request('/admin/terms', {
    method: 'POST',
    body: { term, allergen_id: allergenId }
  })
  if (!ok) throw new Error(data.error || 'add_term_failed')
  return data.term
}

export async function deleteDictionaryTerm(id) {
  const { ok, data } = await request(`/admin/terms/${id}`, { method: 'DELETE' })
  if (!ok) throw new Error(data.error || 'delete_term_failed')
  return data.deleted
}
