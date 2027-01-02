import { randomUUID } from 'node:crypto'
import { MAJOR_ALLERGENS } from '../data/seed.ts'
import type { Allergen } from '../../shared/api-types.ts'

export function makeId(prefix: string): string {
  return `${prefix}_${randomUUID()}`
}

const SPEC_ORDER = MAJOR_ALLERGENS.map((a) => a.id)
function specPosition(id: string): number {
  const i = SPEC_ORDER.indexOf(id)
  return i === -1 ? SPEC_ORDER.length : i
}

export function inSpecOrder(allergens: Allergen[]): Allergen[] {
  return allergens.sort((a, b) => specPosition(a.id) - specPosition(b.id))
}

/**
 * Runs setup work once. A failed attempt is forgotten, so the next request tries
 * again instead of leaving the server broken until it restarts.
 */
export function once(work: () => Promise<void>): () => Promise<void> {
  let attempt: Promise<void> | undefined
  return () => {
    attempt ??= work().catch((e) => {
      attempt = undefined
      throw e
    })
    return attempt
  }
}
