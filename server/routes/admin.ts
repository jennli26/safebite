// Admin allergen-dictionary management (spec section 9.6).
//
// Lets an admin add terms, edit mappings, and add synonyms so product
// databases that miss hidden allergen names are still caught.

import { Router } from 'express'
import db from '../db.ts'
import { makeId } from '../db.ts'
import type {
  CreateTermRequest,
  DeletedResponse,
  DictionaryTerm,
  ErrorResponse,
  TermResponse,
  TermsResponse,
  UpdateTermRequest
} from '../../shared/api-types.ts'

const router = Router()

function getTerm(id: string): Promise<DictionaryTerm | undefined> {
  return db.get<DictionaryTerm>('SELECT * FROM allergen_terms WHERE id = @id', { id })
}

function rowToTerm(row: DictionaryTerm): DictionaryTerm {
  return {
    id: row.id,
    term: row.term,
    allergen_id: row.allergen_id,
    match_type: row.match_type,
    risk_level: row.risk_level,
    created_at: row.created_at
  }
}

router.get<{}, TermsResponse>('/terms', async (req, res) => {
  const rows = await db.all<DictionaryTerm>(
    'SELECT * FROM allergen_terms ORDER BY allergen_id, term'
  )
  res.json({ terms: rows.map(rowToTerm) })
})

router.post<{}, TermResponse | ErrorResponse, Partial<CreateTermRequest>>('/terms', async (req, res) => {
  const { term, allergen_id, match_type = 'contains', risk_level = 'high' } = req.body || {}
  if (!term || !allergen_id) {
    return res.status(400).json({ error: 'term and allergen_id are required' })
  }
  const id = makeId('term')
  await db.run(
    `INSERT INTO allergen_terms (id, term, allergen_id, match_type, risk_level, created_at)
     VALUES (@id, @term, @allergen_id, @match_type, @risk_level, @created_at)`,
    {
      id,
      term: term.toLowerCase().trim(),
      allergen_id,
      match_type,
      risk_level,
      created_at: new Date().toISOString()
    }
  )
  res.status(201).json({ term: rowToTerm((await getTerm(id))!) })
})

router.put<{ id: string }, TermResponse | ErrorResponse, UpdateTermRequest>('/terms/:id', async (req, res) => {
  const existing = await getTerm(req.params.id)
  if (!existing) return res.status(404).json({ error: 'term_not_found' })
  const body = req.body || {}
  const merged = {
    term: (body.term ?? existing.term).toLowerCase().trim(),
    allergen_id: body.allergen_id ?? existing.allergen_id,
    match_type: body.match_type ?? existing.match_type,
    risk_level: body.risk_level ?? existing.risk_level
  }
  await db.run(
    `UPDATE allergen_terms SET term = @term, allergen_id = @allergen_id,
       match_type = @match_type, risk_level = @risk_level WHERE id = @id`,
    { ...merged, id: req.params.id }
  )
  res.json({ term: rowToTerm((await getTerm(req.params.id))!) })
})

router.delete<{ id: string }, DeletedResponse | ErrorResponse>('/terms/:id', async (req, res) => {
  const deleted = await db.run('DELETE FROM allergen_terms WHERE id = @id', { id: req.params.id })
  if (deleted === 0) return res.status(404).json({ error: 'term_not_found' })
  res.json({ deleted: req.params.id })
})

export default router
