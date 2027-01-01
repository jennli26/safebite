// Product lookup via Open Food Facts (spec sections 7.2 and 11 step 2).
//
// Returns a normalized Product plus a status describing the outcome. Successful
// lookups are cached in the products table so repeat scans avoid a round trip.

import db from '../db.ts'
import type { LookupStatus, Product } from '../../shared/api-types.ts'

const OFF_BASE = 'https://world.openfoodfacts.org/api/v2/product'

export const LOOKUP_STATUS = {
  FOUND: 'product_found',
  NOT_FOUND: 'product_not_found',
  ERROR: 'lookup_error'
} as const satisfies Record<string, LookupStatus>

export type LookupResult =
  | { status: typeof LOOKUP_STATUS.FOUND; product: Product; from_cache?: boolean }
  | { status: typeof LOOKUP_STATUS.NOT_FOUND }
  | { status: typeof LOOKUP_STATUS.ERROR }

// The subset of the Open Food Facts product we request via FIELDS.
interface OffProduct {
  product_name?: string
  product_name_en?: string
  brands?: string
  ingredients_text?: string
  ingredients_text_en?: string
  allergens_tags?: string[]
  allergens?: string
  traces_tags?: string[]
  traces?: string
  image_front_url?: string
  image_url?: string
  countries?: string
  last_modified_t?: number
}

interface OffResponse {
  status?: number
  product?: OffProduct
}

const FIELDS = [
  'product_name', 'product_name_en', 'brands', 'ingredients_text',
  'ingredients_text_en', 'allergens_tags', 'allergens', 'traces_tags',
  'traces', 'image_front_url', 'image_url', 'countries', 'last_modified_t'
].join(',')

function formatTagList(tags: string[] | undefined, fallback: string | undefined): string {
  if (Array.isArray(tags) && tags.length) {
    const names = tags.map((t) => t.replace(/^[a-z]{2}:/, '').replace(/-/g, ' '))
    return names.join(', ')
  }
  return fallback || ''
}

function mapProduct(barcode: string, p: OffProduct): Product {
  const ingredients = p.ingredients_text_en || p.ingredients_text || ''
  return {
    barcode,
    product_name: p.product_name_en || p.product_name || 'Unknown product',
    brand: p.brands || 'Unknown brand',
    ingredients_text: ingredients,
    allergen_statement: formatTagList(p.allergens_tags, p.allergens),
    traces_statement: formatTagList(p.traces_tags, p.traces),
    image_url: p.image_front_url || p.image_url || '',
    country: p.countries || '',
    data_source: 'Open Food Facts',
    last_updated: p.last_modified_t
      ? new Date(p.last_modified_t * 1000).toISOString().slice(0, 10)
      : ''
  }
}

const PRODUCT_COLUMNS = [
  'product_name', 'brand', 'ingredients_text', 'allergen_statement', 'traces_statement',
  'image_url', 'country', 'data_source', 'last_updated', 'cached_at'
]

// Update, then insert if the product is new: both databases accept this form.
async function cacheProduct(product: Product): Promise<void> {
  const row = { ...product, cached_at: new Date().toISOString() }
  const updated = await db.run(
    `UPDATE products SET ${PRODUCT_COLUMNS.map((c) => `${c} = @${c}`).join(', ')}
     WHERE barcode = @barcode`,
    row
  )
  if (updated > 0) return
  const columns = ['barcode', ...PRODUCT_COLUMNS]
  await db.run(
    `INSERT INTO products (${columns.join(', ')}) VALUES (${columns.map((c) => `@${c}`).join(', ')})`,
    row
  )
}

export async function getCachedProduct(barcode: string): Promise<Product | null> {
  const row = await db.get<Product & { cached_at: string }>(
    'SELECT * FROM products WHERE barcode = @barcode',
    { barcode: String(barcode).trim() }
  )
  if (!row) return null
  const { cached_at, ...product } = row
  return product
}

export async function lookupProduct(barcode: string): Promise<LookupResult> {
  const clean = String(barcode || '').trim()
  if (!clean) return { status: LOOKUP_STATUS.NOT_FOUND }

  try {
    const res = await fetch(`${OFF_BASE}/${encodeURIComponent(clean)}?fields=${FIELDS}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'SafeBite/0.1 (allergy checker MVP)' }
    })
    if (!res.ok) {
      if (res.status === 404) return { status: LOOKUP_STATUS.NOT_FOUND }
      return { status: LOOKUP_STATUS.ERROR }
    }
    const data = (await res.json()) as OffResponse
    if (data.status === 0 || !data.product) {
      return { status: LOOKUP_STATUS.NOT_FOUND }
    }
    const product = mapProduct(clean, data.product)
    // The cache only saves a round trip, so failing to write it (for example when
    // two people scan a new product at once) must not fail the lookup.
    await cacheProduct(product).catch((e) => console.error('[safebite] product cache write failed:', e))
    return { status: LOOKUP_STATUS.FOUND, product }
  } catch (e) {
    // Network failure: fall back to a cached copy if we have one.
    const cached = await getCachedProduct(clean)
    if (cached) return { status: LOOKUP_STATUS.FOUND, product: cached, from_cache: true }
    return { status: LOOKUP_STATUS.ERROR }
  }
}
