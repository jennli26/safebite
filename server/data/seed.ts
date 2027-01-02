// Static seed data for the SafeBite backend.
//
// The 9 major U.S. allergens (spec section 6) and the allergen synonym
// dictionary (spec section 7.6). This mirrors the frontend's allergens.ts so
// the two stay in agreement, but the server treats the database as the source
// of truth once seeded (see db/connection.ts).

import type { Allergen, RiskLevelOption } from '../../shared/api-types.ts'

export interface SeedTerm {
  term: string
  allergen: string
}

export const MAJOR_ALLERGENS: Allergen[] = [
  { id: 'milk', name: 'Milk', category: 'major_us_allergen' },
  { id: 'egg', name: 'Eggs', category: 'major_us_allergen' },
  { id: 'fish', name: 'Fish', category: 'major_us_allergen' },
  { id: 'shellfish', name: 'Crustacean shellfish', category: 'major_us_allergen' },
  { id: 'tree_nut', name: 'Tree nuts', category: 'major_us_allergen' },
  { id: 'peanut', name: 'Peanuts', category: 'major_us_allergen' },
  { id: 'wheat', name: 'Wheat', category: 'major_us_allergen' },
  { id: 'soy', name: 'Soybeans', category: 'major_us_allergen' },
  { id: 'sesame', name: 'Sesame', category: 'major_us_allergen' }
]

export const SUGGESTED_CUSTOM_ALLERGENS = [
  'gluten', 'corn', 'coconut', 'garlic', 'onion', 'mustard', 'red dye'
]

export const RISK_LEVELS: RiskLevelOption[] = [
  { id: 'standard', name: 'Standard', description: 'Flags clear ingredient matches.' },
  {
    id: 'strict',
    name: 'Strict (Recommended)',
    description: 'Flags clear matches plus "may contain" and shared-equipment warnings.'
  },
  { id: 'custom', name: 'Custom', description: 'Choose how cautious the system should be.' }
]

// Synonym dictionary (spec section 7.6). Each row maps an ingredient term to a
// canonical allergen id. match_type/risk_level follow the Allergen Term model
// (spec section 10).
export const ALLERGEN_DICTIONARY: SeedTerm[] = [
  // Milk
  { term: 'milk', allergen: 'milk' },
  { term: 'whey', allergen: 'milk' },
  { term: 'casein', allergen: 'milk' },
  { term: 'caseinate', allergen: 'milk' },
  { term: 'lactose', allergen: 'milk' },
  { term: 'milk powder', allergen: 'milk' },
  { term: 'butter', allergen: 'milk' },
  { term: 'cream', allergen: 'milk' },
  { term: 'cheese', allergen: 'milk' },
  { term: 'ghee', allergen: 'milk' },
  { term: 'yogurt', allergen: 'milk' },
  // Egg
  { term: 'egg', allergen: 'egg' },
  { term: 'albumin', allergen: 'egg' },
  { term: 'albumen', allergen: 'egg' },
  { term: 'egg white', allergen: 'egg' },
  { term: 'egg yolk', allergen: 'egg' },
  { term: 'ovalbumin', allergen: 'egg' },
  { term: 'mayonnaise', allergen: 'egg' },
  // Fish
  { term: 'fish', allergen: 'fish' },
  { term: 'anchovy', allergen: 'fish' },
  { term: 'cod', allergen: 'fish' },
  { term: 'salmon', allergen: 'fish' },
  { term: 'tuna', allergen: 'fish' },
  { term: 'tilapia', allergen: 'fish' },
  { term: 'fish sauce', allergen: 'fish' },
  // Shellfish
  { term: 'shrimp', allergen: 'shellfish' },
  { term: 'prawn', allergen: 'shellfish' },
  { term: 'crab', allergen: 'shellfish' },
  { term: 'lobster', allergen: 'shellfish' },
  { term: 'crawfish', allergen: 'shellfish' },
  { term: 'crayfish', allergen: 'shellfish' },
  { term: 'krill', allergen: 'shellfish' },
  // Tree nuts
  { term: 'almond', allergen: 'tree_nut' },
  { term: 'cashew', allergen: 'tree_nut' },
  { term: 'pecan', allergen: 'tree_nut' },
  { term: 'walnut', allergen: 'tree_nut' },
  { term: 'pistachio', allergen: 'tree_nut' },
  { term: 'hazelnut', allergen: 'tree_nut' },
  { term: 'macadamia', allergen: 'tree_nut' },
  { term: 'brazil nut', allergen: 'tree_nut' },
  { term: 'pine nut', allergen: 'tree_nut' },
  // Peanut
  { term: 'peanut', allergen: 'peanut' },
  { term: 'peanut butter', allergen: 'peanut' },
  { term: 'peanut oil', allergen: 'peanut' },
  { term: 'groundnut', allergen: 'peanut' },
  { term: 'arachis', allergen: 'peanut' },
  // Wheat
  { term: 'wheat', allergen: 'wheat' },
  { term: 'wheat flour', allergen: 'wheat' },
  { term: 'semolina', allergen: 'wheat' },
  { term: 'durum', allergen: 'wheat' },
  { term: 'spelt', allergen: 'wheat' },
  { term: 'farina', allergen: 'wheat' },
  { term: 'couscous', allergen: 'wheat' },
  // Soy
  { term: 'soy', allergen: 'soy' },
  { term: 'soya', allergen: 'soy' },
  { term: 'soybean', allergen: 'soy' },
  { term: 'soy lecithin', allergen: 'soy' },
  { term: 'soy protein', allergen: 'soy' },
  { term: 'edamame', allergen: 'soy' },
  { term: 'tofu', allergen: 'soy' },
  { term: 'miso', allergen: 'soy' },
  // Sesame
  { term: 'sesame', allergen: 'sesame' },
  { term: 'sesame oil', allergen: 'sesame' },
  { term: 'sesame seed', allergen: 'sesame' },
  { term: 'tahini', allergen: 'sesame' },
  { term: 'benne', allergen: 'sesame' },
  // Common custom-allergen synonyms
  { term: 'gluten', allergen: 'gluten' },
  { term: 'barley', allergen: 'gluten' },
  { term: 'rye', allergen: 'gluten' },
  { term: 'malt', allergen: 'gluten' },
  { term: 'corn', allergen: 'corn' },
  { term: 'corn syrup', allergen: 'corn' },
  { term: 'corn starch', allergen: 'corn' },
  { term: 'maize', allergen: 'corn' },
  { term: 'coconut', allergen: 'coconut' },
  { term: 'garlic', allergen: 'garlic' },
  { term: 'onion', allergen: 'onion' },
  { term: 'mustard', allergen: 'mustard' }
]

export function allergenName(id: string, majorList: Allergen[] = MAJOR_ALLERGENS): string {
  const major = majorList.find((a) => a.id === id)
  if (major) return major.name
  return id.charAt(0).toUpperCase() + id.slice(1).replace(/_/g, ' ')
}
