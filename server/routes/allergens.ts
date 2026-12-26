// Allergen reference data (spec sections 6 and 7.6).

import { Router } from 'express'
import db from '../db.ts'
import { SUGGESTED_CUSTOM_ALLERGENS, RISK_LEVELS } from '../data/seed.ts'
import type { Allergen, AllergenReferenceResponse } from '../../shared/api-types.ts'

const router = Router()

router.get<{}, AllergenReferenceResponse>('/', (req, res) => {
  const allergens = db
    .prepare('SELECT id, name, category FROM allergens ORDER BY rowid')
    .all() as unknown as Allergen[]
  const dictionary = db
    .prepare('SELECT id, term, allergen_id, match_type, risk_level FROM allergen_terms ORDER BY term')
    .all() as unknown as AllergenReferenceResponse['dictionary']
  res.json({
    allergens,
    suggested_custom: SUGGESTED_CUSTOM_ALLERGENS,
    risk_levels: RISK_LEVELS,
    dictionary
  })
})

export default router
