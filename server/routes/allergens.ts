// Allergen reference data (spec sections 6 and 7.6).

import { Router } from 'express'
import db from '../db.ts'
import { MAJOR_ALLERGENS, SUGGESTED_CUSTOM_ALLERGENS, RISK_LEVELS } from '../data/seed.ts'
import type { Allergen, AllergenReferenceResponse } from '../../shared/api-types.ts'

const router = Router()

// List allergens in the spec's order, with any others last.
const SEED_ORDER = MAJOR_ALLERGENS.map((a) => a.id)
function seedPosition(id: string): number {
  const i = SEED_ORDER.indexOf(id)
  return i === -1 ? SEED_ORDER.length : i
}

router.get<{}, AllergenReferenceResponse>('/', async (req, res) => {
  const allergens = await db.all<Allergen>('SELECT id, name, category FROM allergens')
  allergens.sort((a, b) => seedPosition(a.id) - seedPosition(b.id))
  const dictionary = await db.all<AllergenReferenceResponse['dictionary'][number]>(
    'SELECT id, term, allergen_id, match_type, risk_level FROM allergen_terms ORDER BY term'
  )
  res.json({
    allergens,
    suggested_custom: SUGGESTED_CUSTOM_ALLERGENS,
    risk_levels: RISK_LEVELS,
    dictionary
  })
})

export default router
