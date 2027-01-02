// Admin allergen-dictionary management (spec section 9.6).
//
// Lets an admin add terms, edit mappings, and add synonyms so product
// databases that miss hidden allergen names are still caught.

import { Router } from 'express'
import { createTerm, deleteTerm, getTerm, listTerms, updateTerm } from '../store.ts'
import type {
  CreateTermRequest,
  DeletedResponse,
  ErrorResponse,
  TermResponse,
  TermsResponse,
  UpdateTermRequest
} from '../../shared/api-types.ts'

const router = Router()

router.get<{}, TermsResponse>('/terms', async (req, res) => {
  res.json({ terms: await listTerms() })
})

router.post<{}, TermResponse | ErrorResponse, Partial<CreateTermRequest>>('/terms', async (req, res) => {
  const { term, allergen_id, match_type = 'contains', risk_level = 'high' } = req.body || {}
  if (!term || !allergen_id) {
    return res.status(400).json({ error: 'term and allergen_id are required' })
  }
  const created = await createTerm({
    term: term.toLowerCase().trim(),
    allergen_id,
    match_type,
    risk_level
  })
  res.status(201).json({ term: created })
})

router.put<{ id: string }, TermResponse | ErrorResponse, UpdateTermRequest>('/terms/:id', async (req, res) => {
  const existing = await getTerm(req.params.id)
  if (!existing) return res.status(404).json({ error: 'term_not_found' })
  const body = req.body || {}
  const updated = {
    ...existing,
    term: (body.term ?? existing.term).toLowerCase().trim(),
    allergen_id: body.allergen_id ?? existing.allergen_id,
    match_type: body.match_type ?? existing.match_type,
    risk_level: body.risk_level ?? existing.risk_level
  }
  await updateTerm(updated)
  res.json({ term: updated })
})

router.delete<{ id: string }, DeletedResponse | ErrorResponse>('/terms/:id', async (req, res) => {
  if (!(await deleteTerm(req.params.id))) return res.status(404).json({ error: 'term_not_found' })
  res.json({ deleted: req.params.id })
})

export default router
