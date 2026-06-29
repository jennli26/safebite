// Allergen matching engine (spec section 11).
//
// Ported from the frontend matcher.js but sources its synonym dictionary and
// allergen names from the SQLite database (the spec's source of truth, section
// 7.6 / 9.6) instead of localStorage.

import db from '../db.js'

export const RESULT = {
  CONTAINS: 'contains_allergen',
  POSSIBLE: 'possible_risk',
  NONE: 'no_match',
  UNAVAILABLE: 'ingredient_unavailable'
}

export const RESULT_LABELS = {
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
export function normalizeText(text) {
  if (!text) return ''
  return text
    .toLowerCase()
    .replace(/ingredients?:/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function getDictionary() {
  return db.prepare('SELECT term, allergen_id AS allergen FROM allergen_terms').all()
}

function getAllergenNames() {
  const rows = db.prepare('SELECT id, name FROM allergens').all()
  const map = new Map(rows.map((r) => [r.id, r.name]))
  return map
}

export function allergenName(id) {
  const map = getAllergenNames()
  if (map.has(id)) return map.get(id)
  return id.charAt(0).toUpperCase() + id.slice(1).replace(/_/g, ' ')
}

function containsAllergenWord(normalized, allergenId, userAllergens, dictionary) {
  const matches = []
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

function extractCrossContact(statements) {
  const warnings = []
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

function buildHighlights(ingredientsText, allergies, dictionary) {
  if (!ingredientsText) return []
  const parts = ingredientsText.split(/,|;/).map((p) => p.trim()).filter(Boolean)
  return parts.map((part) => {
    const norm = normalizeText(part)
    let matchedAllergen = null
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

function joinNames(names) {
  if (names.length === 0) return ''
  if (names.length === 1) return names[0]
  if (names.length === 2) return `${names[0]} and ${names[1]}`
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`
}

function buildMessage(result, matched, warnings) {
  switch (result) {
    case RESULT.CONTAINS: {
      const names = [...new Set(matched.map((m) => allergenName(m.allergen)))]
      let msg = `This product appears to contain ${joinNames(names)} in your profile.`
      if (warnings.length) {
        const wNames = [...new Set(warnings.map((w) => allergenName(w.allergen)))]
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
 *
 * @param {Object} args
 * @param {string[]} args.allergies   selected allergen ids for the profile
 * @param {string}   args.ingredientsText
 * @param {string}   [args.allergenStatement]  "Contains: ..." statement
 * @param {string}   [args.tracesStatement]    "May contain ..." statement
 * @param {('standard'|'strict'|'custom')} [args.riskLevel]
 * @param {boolean}  [args.includeTraces] honor cross-contact for custom level
 * @returns {Object} check result
 */
export function checkAllergens({
  allergies = [],
  ingredientsText = '',
  allergenStatement = '',
  tracesStatement = '',
  riskLevel = 'strict',
  includeTraces = true
}) {
  const dictionary = getDictionary()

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

  const matchedAllergens = []
  const seen = new Set()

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
  const relevantWarnings = []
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
  let result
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
    message: buildMessage(result, matchedAllergens, relevantWarnings)
  }
}
