// Allergen matching engine (spec section 11).
//
// Ported from the frontend matcher.ts but sources its synonym dictionary and
// allergen names from the database (the spec's source of truth, section
// 7.6 / 9.6) instead of localStorage.

import db from '../db.ts'
import type { SeedTerm } from '../data/seed.ts'
import type {
  CheckResult,
  CrossContactWarning,
  HighlightedIngredient,
  MatchedAllergen,
  ResultType,
  RiskLevel
} from '../../shared/api-types.ts'

type Text = string | null | undefined

export interface CheckAllergensArgs {
  /** Selected allergen ids for the profile. */
  allergies?: string[]
  ingredientsText?: Text
  /** "Contains: ..." statement. */
  allergenStatement?: Text
  /** "May contain ..." statement. */
  tracesStatement?: Text
  riskLevel?: RiskLevel
  /** Honor cross-contact warnings when riskLevel is "custom". */
  includeTraces?: boolean
}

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

// Cross-contact phrases (spec section 7.7).
const CROSS_CONTACT_PATTERNS = [
  /may contain/,
  /made in a facility/,
  /shared equipment/,
  /processed (?:on|in)/,
  /traces? of/,
  /manufactured (?:in|on)/
]

// Step 3: normalize ingredient text into a searchable lowercase form.
export function normalizeText(text: Text): string {
  if (!text) return ''
  return text
    .toLowerCase()
    .replace(/ingredients?:/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// An empty dictionary would report every product as clear, so treat it as a fault.
async function getDictionary(): Promise<SeedTerm[]> {
  const terms = await db.all<SeedTerm>('SELECT term, allergen_id AS allergen FROM allergen_terms')
  if (terms.length === 0) throw new Error('allergen dictionary is empty')
  return terms
}

async function getAllergenNames(): Promise<Map<string, string>> {
  const rows = await db.all<{ id: string; name: string }>('SELECT id, name FROM allergens')
  return new Map(rows.map((r) => [r.id, r.name]))
}

function allergenName(names: Map<string, string>, id: string): string {
  const name = names.get(id)
  if (name !== undefined) return name
  return id.charAt(0).toUpperCase() + id.slice(1).replace(/_/g, ' ')
}

function containsAllergenWord(
  normalized: string,
  allergenId: string,
  userAllergens: string[],
  dictionary: SeedTerm[]
): string[] {
  const matches: string[] = []
  for (const entry of dictionary) {
    if (entry.allergen !== allergenId) continue
    if (!userAllergens.includes(allergenId)) continue
    const padded = ` ${normalized} `
    if (padded.includes(` ${entry.term} `) || normalized.includes(entry.term)) {
      matches.push(entry.term)
    }
  }
  // Drop shorter terms that are substrings of a longer match (keep "peanut
  // butter", drop redundant "peanut").
  return matches.filter(
    (term) => !matches.some((other) => other !== term && other.includes(term))
  )
}

function extractCrossContact(statements: Text[]): string[] {
  const warnings: string[] = []
  for (const raw of statements) {
    if (!raw) continue
    const sentences = raw.split(/[.;\n]/)
    for (const sentence of sentences) {
      const norm = sentence.toLowerCase()
      if (CROSS_CONTACT_PATTERNS.some((p) => p.test(norm))) {
        const text = sentence.trim()
        if (text) warnings.push(text)
      }
    }
  }
  return warnings
}

function buildHighlights(
  ingredientsText: Text,
  allergies: string[],
  dictionary: SeedTerm[]
): HighlightedIngredient[] {
  if (!ingredientsText) return []
  const parts = ingredientsText.split(/,|;/).map((p) => p.trim()).filter(Boolean)
  return parts.map((part) => {
    const norm = normalizeText(part)
    let matchedAllergen: string | null = null
    for (const entry of dictionary) {
      if (!allergies.includes(entry.allergen)) continue
      if (norm.includes(entry.term)) {
        matchedAllergen = entry.allergen
        break
      }
    }
    return { text: part, allergen: matchedAllergen }
  })
}

function joinNames(names: string[]): string {
  if (names.length === 0) return ''
  if (names.length === 1) return names[0]
  if (names.length === 2) return `${names[0]} and ${names[1]}`
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`
}

function buildMessage(
  result: ResultType,
  allergenNames: Map<string, string> = new Map(),
  matched: MatchedAllergen[] = [],
  warnings: CrossContactWarning[] = []
): string {
  switch (result) {
    case RESULT.CONTAINS: {
      const names = [...new Set(matched.map((m) => allergenName(allergenNames, m.allergen)))]
      let msg = `This product appears to contain ${joinNames(names)} in your profile.`
      if (warnings.length) {
        const wNames = [...new Set(warnings.map((w) => allergenName(allergenNames, w.allergen)))]
        msg += ` It may also have ${joinNames(wNames)} cross-contact risk.`
      }
      return `${msg} Please verify the physical package label before eating.`
    }
    case RESULT.POSSIBLE:
      return 'No direct allergen ingredient was found, but this product has a warning that may matter for your allergy profile. Please verify the physical package label before eating.'
    case RESULT.NONE:
      return 'No matched allergen found in the available ingredient information. Please verify against the physical product label before eating.'
    case RESULT.UNAVAILABLE:
      return 'We found the product, but the database does not include a reliable ingredient list. Please scan the ingredient label or enter the ingredients manually.'
    default:
      return ''
  }
}

/**
 * Core matching engine (spec section 11).
 */
export async function checkAllergens({
  allergies = [],
  ingredientsText = '',
  allergenStatement = '',
  tracesStatement = '',
  riskLevel = 'strict',
  includeTraces = true
}: CheckAllergensArgs): Promise<CheckResult> {
  const [dictionary, allergenNames] = await Promise.all([getDictionary(), getAllergenNames()])

  const hasIngredients = normalizeText(ingredientsText).length > 0
  const hasStatement = normalizeText(allergenStatement).length > 0

  if (!hasIngredients && !hasStatement) {
    return {
      result: RESULT.UNAVAILABLE,
      displayResult: RESULT_LABELS[RESULT.UNAVAILABLE],
      matchedAllergens: [],
      warnings: [],
      highlightedIngredients: [],
      message: buildMessage(RESULT.UNAVAILABLE)
    }
  }

  const normalizedIngredients = normalizeText(ingredientsText)
  const normalizedStatement = normalizeText(allergenStatement)

  const matchedAllergens: MatchedAllergen[] = []
  const seen = new Set<string>()

  // Step 4 + 5: match ingredients and the high-confidence "Contains" statement.
  for (const allergenId of allergies) {
    for (const term of containsAllergenWord(normalizedIngredients, allergenId, allergies, dictionary)) {
      const key = `${allergenId}:${term}:ingredients`
      if (seen.has(key)) continue
      seen.add(key)
      matchedAllergens.push({ allergen: allergenId, matchedTerm: term, source: 'ingredients_text' })
    }
    for (const term of containsAllergenWord(normalizedStatement, allergenId, allergies, dictionary)) {
      const key = `${allergenId}:${term}:statement`
      if (seen.has(key)) continue
      seen.add(key)
      matchedAllergens.push({ allergen: allergenId, matchedTerm: term, source: 'allergen_statement' })
    }
  }

  // Step 6: cross-contact warnings, filtered to the user's allergens.
  const allCrossContact = extractCrossContact([tracesStatement, allergenStatement, ingredientsText])
  const relevantWarnings: CrossContactWarning[] = []
  for (const text of allCrossContact) {
    const norm = normalizeText(text)
    for (const allergenId of allergies) {
      if (containsAllergenWord(norm, allergenId, allergies, dictionary).length) {
        relevantWarnings.push({ type: 'cross_contact', allergen: allergenId, text: text.trim() })
        break
      }
    }
  }

  const honorTraces = riskLevel === 'strict' || (riskLevel === 'custom' && includeTraces)

  // Step 7: decide result using the spec priority order.
  let result: ResultType
  if (matchedAllergens.length > 0) {
    result = RESULT.CONTAINS
  } else if (relevantWarnings.length > 0 && honorTraces) {
    result = RESULT.POSSIBLE
  } else {
    result = RESULT.NONE
  }

  return {
    result,
    displayResult: RESULT_LABELS[result],
    matchedAllergens,
    warnings: relevantWarnings,
    highlightedIngredients: buildHighlights(ingredientsText, allergies, dictionary),
    message: buildMessage(result, allergenNames, matchedAllergens, relevantWarnings)
  }
}
