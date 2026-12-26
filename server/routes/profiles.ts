// Allergy profile CRUD (spec sections 7.4 and 9.5, data model section 10).

import { Router } from 'express'
import db from '../db.ts'
import { makeId } from '../db.ts'
import type { ProfileRow } from '../db-types.ts'
import type {
  CreateProfileRequest,
  DeletedResponse,
  ErrorResponse,
  Profile,
  ProfileResponse,
  ProfilesResponse,
  StoredProfile,
  UpdateProfileRequest
} from '../../shared/api-types.ts'

const router = Router()

function rowToProfile(row: ProfileRow): StoredProfile {
  return {
    id: row.id,
    user_id: row.user_id,
    profile_name: row.profile_name,
    allergies: JSON.parse(row.allergies || '[]'),
    custom_allergies: JSON.parse(row.custom_allergies || '[]'),
    risk_level: row.risk_level,
    include_traces: !!row.include_traces,
    created_at: row.created_at
  }
}

// Combined allergen ids for a profile (major + custom).
export function allProfileAllergies(profile: Profile | null | undefined): string[] {
  if (!profile) return []
  return [...new Set([...(profile.allergies || []), ...(profile.custom_allergies || [])])]
}

export function getProfile(id: string): StoredProfile | null {
  const row = db.prepare('SELECT * FROM profiles WHERE id = ?').get(id) as ProfileRow | undefined
  return row ? rowToProfile(row) : null
}

router.get<{}, ProfilesResponse>('/', (req, res) => {
  const rows = db
    .prepare('SELECT * FROM profiles ORDER BY created_at ASC')
    .all() as unknown as ProfileRow[]
  res.json({ profiles: rows.map(rowToProfile) })
})

router.get<{ id: string }, ProfileResponse | ErrorResponse>('/:id', (req, res) => {
  const profile = getProfile(req.params.id)
  if (!profile) return res.status(404).json({ error: 'profile_not_found' })
  res.json({ profile })
})

router.post<{}, ProfileResponse, CreateProfileRequest>('/', (req, res) => {
  const {
    profile_name = 'New profile',
    allergies = [],
    custom_allergies = [],
    risk_level = 'strict',
    include_traces = true,
    user_id = null
  } = req.body || {}

  const id = makeId('profile')
  db.prepare(
    `INSERT INTO profiles (id, user_id, profile_name, allergies, custom_allergies, risk_level, include_traces, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    user_id,
    profile_name,
    JSON.stringify(allergies),
    JSON.stringify(custom_allergies),
    risk_level,
    include_traces ? 1 : 0,
    new Date().toISOString()
  )
  res.status(201).json({ profile: getProfile(id)! })
})

router.put<{ id: string }, ProfileResponse | ErrorResponse, UpdateProfileRequest>('/:id', (req, res) => {
  const existing = getProfile(req.params.id)
  if (!existing) return res.status(404).json({ error: 'profile_not_found' })

  const body = req.body || {}
  const merged = {
    profile_name: body.profile_name ?? existing.profile_name,
    allergies: body.allergies ?? existing.allergies,
    custom_allergies: body.custom_allergies ?? existing.custom_allergies,
    risk_level: body.risk_level ?? existing.risk_level,
    include_traces:
      body.include_traces === undefined ? existing.include_traces : !!body.include_traces
  }

  db.prepare(
    `UPDATE profiles SET profile_name = ?, allergies = ?, custom_allergies = ?,
       risk_level = ?, include_traces = ? WHERE id = ?`
  ).run(
    merged.profile_name,
    JSON.stringify(merged.allergies),
    JSON.stringify(merged.custom_allergies),
    merged.risk_level,
    merged.include_traces ? 1 : 0,
    req.params.id
  )
  res.json({ profile: getProfile(req.params.id)! })
})

router.delete<{ id: string }, DeletedResponse | ErrorResponse>('/:id', (req, res) => {
  const info = db.prepare('DELETE FROM profiles WHERE id = ?').run(req.params.id)
  if (info.changes === 0) return res.status(404).json({ error: 'profile_not_found' })
  res.json({ deleted: req.params.id })
})

export default router
