// Allergy profile CRUD (spec sections 7.4 and 9.5, data model section 10).

import { Router } from 'express'
import { createProfile, deleteProfile, getProfile, listProfiles, updateProfile } from '../store.ts'
import type {
  CreateProfileRequest,
  DeletedResponse,
  ErrorResponse,
  Profile,
  ProfileResponse,
  ProfilesResponse,
  UpdateProfileRequest
} from '../../shared/api-types.ts'

const router = Router()

// Combined allergen ids for a profile (major + custom).
export function allProfileAllergies(profile: Profile | null | undefined): string[] {
  if (!profile) return []
  return [...new Set([...(profile.allergies || []), ...(profile.custom_allergies || [])])]
}

router.get<{}, ProfilesResponse>('/', async (req, res) => {
  res.json({ profiles: await listProfiles() })
})

router.get<{ id: string }, ProfileResponse | ErrorResponse>('/:id', async (req, res) => {
  const profile = await getProfile(req.params.id)
  if (!profile) return res.status(404).json({ error: 'profile_not_found' })
  res.json({ profile })
})

router.post<{}, ProfileResponse, CreateProfileRequest>('/', async (req, res) => {
  const {
    profile_name = 'New profile',
    allergies = [],
    custom_allergies = [],
    risk_level = 'strict',
    include_traces = true,
    user_id = null
  } = req.body || {}

  const profile = await createProfile({
    user_id,
    profile_name,
    allergies,
    custom_allergies,
    risk_level,
    include_traces: !!include_traces
  })
  res.status(201).json({ profile })
})

router.put<{ id: string }, ProfileResponse | ErrorResponse, UpdateProfileRequest>('/:id', async (req, res) => {
  const existing = await getProfile(req.params.id)
  if (!existing) return res.status(404).json({ error: 'profile_not_found' })

  const body = req.body || {}
  const profile = {
    ...existing,
    profile_name: body.profile_name ?? existing.profile_name,
    allergies: body.allergies ?? existing.allergies,
    custom_allergies: body.custom_allergies ?? existing.custom_allergies,
    risk_level: body.risk_level ?? existing.risk_level,
    include_traces:
      body.include_traces === undefined ? existing.include_traces : !!body.include_traces
  }

  await updateProfile(profile)
  res.json({ profile })
})

router.delete<{ id: string }, DeletedResponse | ErrorResponse>('/:id', async (req, res) => {
  if (!(await deleteProfile(req.params.id))) return res.status(404).json({ error: 'profile_not_found' })
  res.json({ deleted: req.params.id })
})

export default router
