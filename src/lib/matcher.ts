// Result type constants and the text-normalization helper used by the UI.
//
// The allergen matching engine itself now runs on the backend (server/
// services/matcher.ts); the frontend only needs these shared constants and a
// small normalizer for display-time checks (e.g. detecting empty ingredient
// data on the confirmation screen).

import type { ResultType } from '../../shared/api-types.ts'

export const RESULT = {
  CONTAINS: 'contains_allergen',
  POSSIBLE: 'possible_risk',
  NONE: 'no_match',
  UNAVAILABLE: 'ingredient_unavailable'
} as const satisfies Record<string, ResultType>

export const RESULT_LABELS: Record<ResultType, string> = {
  [RESULT.CONTAINS]: 'Contains Allergen',
  [RESULT.POSSIBLE]: 'Possible Risk',
  [RESULT.NONE]: 'No Matched Allergen Found',
  [RESULT.UNAVAILABLE]: 'Ingredient Data Unavailable'
}

// Normalize ingredient text into a searchable lowercase form (spec section 11,
// step 3). Kept on the client only for lightweight display logic.
export function normalizeText(text: string | null | undefined): string {
  if (!text) return ''
  return text
    .toLowerCase()
    .replace(/ingredients?:/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
