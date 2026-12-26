// Row shapes for tables whose stored form differs from the API model: arrays are
// JSON-encoded TEXT and booleans are 0/1 integers (see migrate() in db.ts).

import type { ResultType, RiskLevel } from '../shared/api-types.ts'

export interface ProfileRow {
  id: string
  user_id: string | null
  profile_name: string
  allergies: string
  custom_allergies: string
  risk_level: RiskLevel
  include_traces: number
  created_at: string
}

export interface CheckResultRow {
  id: string
  profile_id: string | null
  barcode: string | null
  result: ResultType
  matched_allergens: string
  warnings: string
  created_at: string
}
