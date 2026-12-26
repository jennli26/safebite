// Core allergy-check endpoints (spec section 12).
//
//   POST /api/check/barcode      lookup product, ask for confirmation
//   POST /api/check/confirm      run the allergen match and persist the result
//   POST /api/check/ingredients  manual / OCR ingredient check
//   GET  /api/check/history      recent check results (spec section 14, v1.1)

import { Router } from 'express'
import db from '../db.ts'
import { makeId } from '../db.ts'
import { lookupProduct, getCachedProduct, LOOKUP_STATUS } from '../services/productService.ts'
import { checkAllergens, normalizeText } from '../services/matcher.ts'
import { getProfile, allProfileAllergies } from './profiles.ts'
import type { CheckResultRow } from '../db-types.ts'
import type {
  AllergyContext,
  BarcodeCheckRequest,
  BarcodeCheckResponse,
  CheckHistoryResponse,
  CheckResponse,
  CheckResult,
  ConfirmCheckRequest,
  ConfirmCheckResponse,
  ErrorResponse,
  IngredientsCheckRequest,
  LookupFailedResponse,
  RiskLevel,
  StoredProfile
} from '../../shared/api-types.ts'

interface ResolvedContext {
  allergies: string[]
  riskLevel: RiskLevel
  includeTraces: boolean
  profile: StoredProfile | null
}

const router = Router()

// Spec section 16 messages for non-found lookups.
const NOT_FOUND_MSG =
  'Product not found in our database. Please scan the ingredient label or enter ingredients manually.'
const LOOKUP_ERROR_MSG =
  'Product lookup is temporarily unavailable. Please try again or enter ingredients manually.'

// Resolve the allergy context from a profile_id, falling back to inline fields
// so anonymous clients can still run checks (spec section 7.4).
function resolveAllergyContext(body: AllergyContext): ResolvedContext {
  if (body.profile_id) {
    const profile = getProfile(body.profile_id)
    if (profile) {
      return {
        allergies: allProfileAllergies(profile),
        riskLevel: profile.risk_level,
        includeTraces: profile.include_traces,
        profile
      }
    }
  }
  return {
    allergies: Array.isArray(body.allergies) ? body.allergies : [],
    riskLevel: body.risk_level || 'strict',
    includeTraces: body.include_traces === undefined ? true : !!body.include_traces,
    profile: null
  }
}

function persistResult({
  profileId,
  barcode,
  result
}: {
  profileId?: string
  barcode?: string | null
  result: CheckResult
}): string {
  const id = makeId('check')
  db.prepare(
    `INSERT INTO check_results (id, profile_id, barcode, result, matched_allergens, warnings, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    profileId || null,
    barcode || null,
    result.result,
    JSON.stringify(result.matchedAllergens),
    JSON.stringify(result.warnings),
    new Date().toISOString()
  )
  return id
}

// --- POST /api/check/barcode ---------------------------------------------
router.post<{}, BarcodeCheckResponse | ErrorResponse, Partial<BarcodeCheckRequest>>('/barcode', async (req, res) => {
  const { barcode } = req.body || {}
  if (!barcode || !String(barcode).trim()) {
    return res.status(400).json({ status: 'invalid_request', error: 'barcode is required' })
  }

  const lookup = await lookupProduct(barcode)

  if (lookup.status === LOOKUP_STATUS.NOT_FOUND) {
    return res.json({ status: 'product_not_found', message: NOT_FOUND_MSG })
  }
  if (lookup.status === LOOKUP_STATUS.ERROR) {
    return res.status(502).json({ status: 'lookup_error', message: LOOKUP_ERROR_MSG })
  }

  const product = lookup.product
  const hasIngredients = normalizeText(product.ingredients_text).length > 0
  const hasStatement = normalizeText(product.allergen_statement).length > 0
  const ingredientDataMissing = !hasIngredients && !hasStatement

  res.json({
    status: 'product_found',
    product,
    from_cache: !!lookup.from_cache,
    ingredient_data_missing: ingredientDataMissing,
    requires_user_confirmation: true
  })
})

// --- POST /api/check/confirm ---------------------------------------------
router.post<
  {},
  ConfirmCheckResponse | LookupFailedResponse | ErrorResponse,
  Partial<ConfirmCheckRequest>
>('/confirm', async (req, res) => {
  const { barcode, user_confirmed_product } = req.body || {}
  if (!barcode || !String(barcode).trim()) {
    return res.status(400).json({ error: 'barcode is required' })
  }
  if (user_confirmed_product === false) {
    return res.status(400).json({
      error: 'product_not_confirmed',
      message: 'User indicated the product does not match. Scan the label or enter ingredients manually.'
    })
  }

  // Prefer the cached product from the prior lookup; re-fetch if needed.
  let product = getCachedProduct(barcode)
  if (!product) {
    const lookup = await lookupProduct(barcode)
    if (lookup.status === LOOKUP_STATUS.NOT_FOUND) {
      return res.status(404).json({ status: 'product_not_found', message: NOT_FOUND_MSG })
    }
    if (lookup.status === LOOKUP_STATUS.ERROR) {
      return res.status(502).json({ status: 'lookup_error', message: LOOKUP_ERROR_MSG })
    }
    product = lookup.product
  }

  const ctx = resolveAllergyContext(req.body || {})
  const result = checkAllergens({
    allergies: ctx.allergies,
    ingredientsText: product.ingredients_text,
    allergenStatement: product.allergen_statement,
    tracesStatement: product.traces_statement,
    riskLevel: ctx.riskLevel,
    includeTraces: ctx.includeTraces
  })

  const checkId = persistResult({
    profileId: ctx.profile?.id,
    barcode: product.barcode,
    result
  })

  res.json({
    check_id: checkId,
    result: result.result,
    display_result: result.displayResult,
    matched_allergens: result.matchedAllergens,
    warnings: result.warnings,
    highlighted_ingredients: result.highlightedIngredients,
    message: result.message,
    product
  })
})

// --- POST /api/check/ingredients -----------------------------------------
router.post<{}, CheckResponse | ErrorResponse, Partial<IngredientsCheckRequest>>('/ingredients', (req, res) => {
  const body = req.body || {}
  const ingredientsText = body.ingredients_text || ''
  if (!normalizeText(ingredientsText)) {
    return res.status(400).json({ error: 'ingredients_text is required' })
  }

  const ctx = resolveAllergyContext(body)
  const result = checkAllergens({
    allergies: ctx.allergies,
    ingredientsText,
    allergenStatement: body.allergen_statement || '',
    tracesStatement: body.traces_statement || '',
    riskLevel: ctx.riskLevel,
    includeTraces: ctx.includeTraces
  })

  const checkId = persistResult({
    profileId: ctx.profile?.id,
    barcode: body.barcode || null,
    result
  })

  res.json({
    check_id: checkId,
    result: result.result,
    display_result: result.displayResult,
    matched_allergens: result.matchedAllergens,
    warnings: result.warnings,
    highlighted_ingredients: result.highlightedIngredients,
    message: result.message
  })
})

// --- GET /api/check/history ----------------------------------------------
router.get<{}, CheckHistoryResponse | ErrorResponse>('/history', (req, res) => {
  const { profile_id } = req.query
  // Repeated query params arrive as arrays; reject rather than ignore the filter.
  if (profile_id !== undefined && typeof profile_id !== 'string') {
    return res.status(400).json({ error: 'profile_id must be a single value' })
  }
  const limit = Math.min(parseInt(String(req.query.limit), 10) || 25, 100)
  const rows = (profile_id
    ? db
        .prepare('SELECT * FROM check_results WHERE profile_id = ? ORDER BY created_at DESC LIMIT ?')
        .all(profile_id, limit)
    : db.prepare('SELECT * FROM check_results ORDER BY created_at DESC LIMIT ?').all(limit)) as unknown as CheckResultRow[]

  res.json({
    history: rows.map((r) => ({
      id: r.id,
      profile_id: r.profile_id,
      barcode: r.barcode,
      result: r.result,
      matched_allergens: JSON.parse(r.matched_allergens || '[]'),
      warnings: JSON.parse(r.warnings || '[]'),
      created_at: r.created_at
    }))
  })
})

export default router
