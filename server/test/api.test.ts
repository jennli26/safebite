// End-to-end API tests. They use in-memory SQLite by default; CI also runs them
// against PostgreSQL by setting DATABASE_URL.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'

process.env.SAFEBITE_DB = ':memory:'
process.env.DEV_ADMIN = 'true'

const { default: app } = await import('../app.ts')
const { closeStore, ready } = await import('../store.ts')

const realFetch = globalThis.fetch
let server: Server
let base = ''

before(async () => {
  server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  base = `http://localhost:${(server.address() as AddressInfo).port}/api`
})
after(async () => {
  globalThis.fetch = realFetch
  server.close()
  await closeStore()
})

async function call(method: string, path: string, body?: unknown) {
  const res = await realFetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  return { status: res.status, data: (await res.json()) as any }
}

// Stand in for Open Food Facts so the tests need no network.
function stubProduct(product: Record<string, unknown> | Error) {
  globalThis.fetch = (async () => {
    if (product instanceof Error) throw product
    return Response.json({ status: 1, product })
  }) as typeof fetch
}

test('setup can run again without duplicating data', async () => {
  await ready()
  const { data } = await call('GET', '/allergens')
  assert.deepEqual(
    data.allergens.slice(0, 9).map((a: { id: string }) => a.id),
    ['milk', 'egg', 'fish', 'shellfish', 'tree_nut', 'peanut', 'wheat', 'soy', 'sesame']
  )
  assert.equal(data.allergens.length, 9)
  assert.ok(data.dictionary.length > 50)
})

test('manual check finds an allergen and is saved to history', async () => {
  const check = await call('POST', '/check/ingredients', {
    ingredients_text: 'sugar, whey, salt',
    allergies: ['milk']
  })
  assert.equal(check.data.result, 'contains_allergen')
  assert.match(check.data.message, /Milk/)
  const history = await call('GET', '/check/history?limit=100')
  assert.ok(history.data.history.some((h: { id: string }) => h.id === check.data.check_id))
})

test('history honours its limit and profile filter', async () => {
  await call('POST', '/check/ingredients', { ingredients_text: 'peanut', profile_id: 'profile_default' })
  await call('POST', '/check/ingredients', { ingredients_text: 'peanut', allergies: ['peanut'] })
  assert.equal((await call('GET', '/check/history?limit=1')).data.history.length, 1)
  assert.equal((await call('GET', '/check/history?limit=-5')).data.history.length, 1)
  const { data } = await call('GET', '/check/history?profile_id=profile_default')
  assert.ok(data.history.length >= 1)
  assert.ok(data.history.every((h: { profile_id: string }) => h.profile_id === 'profile_default'))
})

test('a scanned product is cached, refreshed, and used when the lookup is down', async () => {
  const barcode = `test-${Date.now()}`
  stubProduct({ product_name: 'Bar', brands: 'Crème & Co', ingredients_text: 'oats' })
  assert.equal((await call('POST', '/check/barcode', { barcode })).data.product.brand, 'Crème & Co')
  stubProduct({ product_name: 'Bar', ingredients_text: 'oats, peanuts' })
  await call('POST', '/check/barcode', { barcode })
  stubProduct(new Error('offline'))
  const cached = await call('POST', '/check/barcode', { barcode })
  assert.equal(cached.data.from_cache, true)
  assert.equal(cached.data.product.ingredients_text, 'oats, peanuts')
  const confirmed = await call('POST', '/check/confirm', { barcode, allergies: ['peanut'] })
  assert.equal(confirmed.data.result, 'contains_allergen')
})

test('admin can add, edit and remove a term', async () => {
  const added = await call('POST', '/admin/terms', { term: ' Zyxmilk ', allergen_id: 'milk' })
  assert.equal(added.status, 201)
  assert.equal(added.data.term.term, 'zyxmilk')
  const path = `/admin/terms/${added.data.term.id}`
  assert.equal((await call('PUT', path, { term: 'zyxwhey' })).data.term.term, 'zyxwhey')
  assert.equal((await call('DELETE', path)).status, 200)
  assert.equal((await call('DELETE', path)).status, 404)
})

test('profiles can be created, edited and removed', async () => {
  const { data } = await call('POST', '/profiles', { profile_name: 'Kid', allergies: ['egg'] })
  assert.deepEqual(data.profile.allergies, ['egg'])
  const path = `/profiles/${data.profile.id}`
  const edited = await call('PUT', path, { include_traces: false })
  assert.equal(edited.data.profile.include_traces, false)
  assert.equal(edited.data.profile.profile_name, 'Kid')
  assert.equal((await call('DELETE', path)).status, 200)
  assert.equal((await call('GET', path)).status, 404)
})
