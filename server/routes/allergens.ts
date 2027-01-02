// Allergen reference data (spec sections 6 and 7.6).

import { Router } from 'express'
import { listAllergens, listTerms } from '../store.ts'
import { SUGGESTED_CUSTOM_ALLERGENS, RISK_LEVELS } from '../data/seed.ts'
import type { AllergenReferenceResponse } from '../../shared/api-types.ts'

const router = Router()

router.get<{}, AllergenReferenceResponse>('/', async (req, res) => {
  const [allergens, terms] = await Promise.all([listAllergens(), listTerms()])
  const dictionary = terms
    .map(({ created_at, ...term }) => term)
    .sort((a, b) => a.term.localeCompare(b.term))
  res.json({
    allergens,
    suggested_custom: SUGGESTED_CUSTOM_ALLERGENS,
    risk_levels: RISK_LEVELS,
    dictionary
  })
})

export default router
