// Product lookup via Open Food Facts (spec sections 7.2 and 11 step 2).
//
// Returns a normalized Product plus a status describing the outcome. Successful
// lookups are cached in the products table so repeat scans avoid a round trip.

import db from '../db.js'

const OFF_BASE = 'https://world.openfoodfacts.org/api/v2/product'

export const LOOKUP_STATUS = {
  FOUND: 'product_found',
  NOT_FOUND: 'product_not_found',
  ERROR: 'lookup_error'
}

const FIELDS = [
  'product_name', 'product_name_en', 'brands', 'ingredients_text',
  'ingredients_text_en', 'allergens_tags', 'allergens', 'traces_tags',
  'traces', 'image_front_url', 'image_url', 'countries', 'last_modified_t'
].join(',')

function formatTagList(tags, fallback) {
  if (Array.isArray(tags) && tags.length) {
    const names = tags.map((t) => t.replace(/^[a-z]{2}:/, '').replace(/-/g, ' '))
    return names.join(', ')
  }
  return fallback || ''
}

function mapProduct(barcode, p) {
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

function cacheProduct(product) {
  db.prepare(
    `INSERT INTO products
       (barcode, product_name, brand, ingredients_text, allergen_statement,
        traces_statement, image_url, country, data_source, last_updated, cached_at)
     VALUES (@barcode, @product_name, @brand, @ingredients_text, @allergen_statement,
        @traces_statement, @image_url, @country, @data_source, @last_updated, @cached_at)
     ON CONFLICT(barcode) DO UPDATE SET
        product_name=excluded.product_name,
        brand=excluded.brand,
        ingredients_text=excluded.ingredients_text,
        allergen_statement=excluded.allergen_statement,
        traces_statement=excluded.traces_statement,
        image_url=excluded.image_url,
        country=excluded.country,
        data_source=excluded.data_source,
        last_updated=excluded.last_updated,
        cached_at=excluded.cached_at`
  ).run({ ...product, cached_at: new Date().toISOString() })
}

export function getCachedProduct(barcode) {
  const row = db.prepare('SELECT * FROM products WHERE barcode = ?').get(String(barcode).trim())
  if (!row) return null
  const { cached_at, ...product } = row
  return product
}

export async function lookupProduct(barcode) {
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
    const data = await res.json()
    if (data.status === 0 || !data.product) {
      return { status: LOOKUP_STATUS.NOT_FOUND }
    }
    const product = mapProduct(clean, data.product)
    cacheProduct(product)
    return { status: LOOKUP_STATUS.FOUND, product }
  } catch (e) {
    // Network failure: fall back to a cached copy if we have one.
    const cached = getCachedProduct(clean)
    if (cached) return { status: LOOKUP_STATUS.FOUND, product: cached, from_cache: true }
    return { status: LOOKUP_STATUS.ERROR }
  }
}
