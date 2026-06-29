// Allergen reference data (spec sections 6 and 7.6).

import { Router } from 'express'
import db from '../db.js'
import { SUGGESTED_CUSTOM_ALLERGENS, RISK_LEVELS } from '../data/seed.js'

const router = Router()

router.get('/', (req, res) => {
  const allergens = db.prepare('SELECT id, name, category FROM allergens ORDER BY rowid').all()
  const dictionary = db
    .prepare('SELECT id, term, allergen_id, match_type, risk_level FROM allergen_terms ORDER BY term')
    .all()
  res.json({
    allergens,
    suggested_custom: SUGGESTED_CUSTOM_ALLERGENS,
    risk_levels: RISK_LEVELS,
    dictionary
  })
})

export default router
