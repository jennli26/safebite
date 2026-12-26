// The 9 major U.S. allergens (spec section 6) plus common custom allergens.

import type { Allergen, RiskLevelOption } from '../../shared/api-types.ts'

export const MAJOR_ALLERGENS: Pick<Allergen, 'id' | 'name'>[] = [
  { id: 'milk', name: 'Milk' },
  { id: 'egg', name: 'Eggs' },
  { id: 'fish', name: 'Fish' },
  { id: 'shellfish', name: 'Crustacean shellfish' },
  { id: 'tree_nut', name: 'Tree nuts' },
  { id: 'peanut', name: 'Peanuts' },
  { id: 'wheat', name: 'Wheat' },
  { id: 'soy', name: 'Soybeans' },
  { id: 'sesame', name: 'Sesame' }
]

export const SUGGESTED_CUSTOM_ALLERGENS = [
  'gluten', 'corn', 'coconut', 'garlic', 'onion', 'mustard', 'red dye'
]

export const RISK_LEVELS: RiskLevelOption[] = [
  {
    id: 'standard',
    name: 'Standard',
    description: 'Flags clear ingredient matches.'
  },
  {
    id: 'strict',
    name: 'Strict (Recommended)',
    description: 'Flags clear matches plus “may contain” and shared-equipment warnings.'
  },
  {
    id: 'custom',
    name: 'Custom',
    description: 'Choose how cautious the system should be.'
  }
]

export function allergenName(id: string): string {
  const major = MAJOR_ALLERGENS.find((a) => a.id === id)
  if (major) return major.name
  return id.charAt(0).toUpperCase() + id.slice(1).replace(/_/g, ' ')
}
