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

function getTerm(id: string): DictionaryTerm | undefined {
  return db.prepare('SELECT * FROM allergen_terms WHERE id = ?').get(id) as
    | DictionaryTerm
    | undefined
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

router.get<{}, TermsResponse>('/terms', (req, res) => {
  const rows = db
    .prepare('SELECT * FROM allergen_terms ORDER BY allergen_id, term')
    .all() as unknown as DictionaryTerm[]
  res.json({ terms: rows.map(rowToTerm) })
})

router.post<{}, TermResponse | ErrorResponse, Partial<CreateTermRequest>>('/terms', (req, res) => {
  const { term, allergen_id, match_type = 'contains', risk_level = 'high' } = req.body || {}
  if (!term || !allergen_id) {
    return res.status(400).json({ error: 'term and allergen_id are required' })
  }
  const id = makeId('term')
  db.prepare(
    `INSERT INTO allergen_terms (id, term, allergen_id, match_type, risk_level, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, term.toLowerCase().trim(), allergen_id, match_type, risk_level, new Date().toISOString())
  res.status(201).json({ term: rowToTerm(getTerm(id)!) })
})

router.put<{ id: string }, TermResponse | ErrorResponse, UpdateTermRequest>('/terms/:id', (req, res) => {
  const existing = getTerm(req.params.id)
  if (!existing) return res.status(404).json({ error: 'term_not_found' })
  const body = req.body || {}
  const merged = {
    term: (body.term ?? existing.term).toLowerCase().trim(),
    allergen_id: body.allergen_id ?? existing.allergen_id,
    match_type: body.match_type ?? existing.match_type,
    risk_level: body.risk_level ?? existing.risk_level
  }
  db.prepare(
    'UPDATE allergen_terms SET term = ?, allergen_id = ?, match_type = ?, risk_level = ? WHERE id = ?'
  ).run(merged.term, merged.allergen_id, merged.match_type, merged.risk_level, req.params.id)
  res.json({ term: rowToTerm(getTerm(req.params.id)!) })
})

router.delete<{ id: string }, DeletedResponse | ErrorResponse>('/terms/:id', (req, res) => {
  const info = db.prepare('DELETE FROM allergen_terms WHERE id = ?').run(req.params.id)
  if (info.changes === 0) return res.status(404).json({ error: 'term_not_found' })
  res.json({ deleted: req.params.id })
})

export default router
