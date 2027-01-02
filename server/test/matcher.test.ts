import { after, test } from 'node:test'
import assert from 'node:assert/strict'

process.env.SAFEBITE_DB = ':memory:'

const { checkAllergens, normalizeText, RESULT } = await import('../services/matcher.ts')
const { default: store } = await import('../store/index.ts')
after(() => store.close())

test('normalizeText lowercases and strips punctuation', () => {
  assert.equal(normalizeText('Ingredients: Milk, EGGS (powder).'), 'milk eggs powder')
  assert.equal(normalizeText(''), '')
  assert.equal(normalizeText(null), '')
})

test('returns unavailable when no ingredient data', async () => {
  const r = await checkAllergens({ allergies: ['peanut'], ingredientsText: '' })
  assert.equal(r.result, RESULT.UNAVAILABLE)
})

test('flags a direct ingredient match', async () => {
  const r = await checkAllergens({ allergies: ['peanut'], ingredientsText: 'Sugar, peanut butter, salt' })
  assert.equal(r.result, RESULT.CONTAINS)
  assert.equal(r.matchedAllergens[0].allergen, 'peanut')
})

test('returns no_match when ingredients are clean', async () => {
  const r = await checkAllergens({ allergies: ['peanut'], ingredientsText: 'Water, sugar, salt' })
  assert.equal(r.result, RESULT.NONE)
})

test('ignores allergens not in the profile', async () => {
  const r = await checkAllergens({ allergies: ['fish'], ingredientsText: 'Peanut butter' })
  assert.equal(r.result, RESULT.NONE)
})

test('cross-contact warning is possible_risk under strict, ignored under standard', async () => {
  const args = {
    allergies: ['peanut'],
    ingredientsText: 'Water, sugar',
    tracesStatement: 'May contain peanuts.'
  }
  assert.equal((await checkAllergens({ ...args, riskLevel: 'strict' })).result, RESULT.POSSIBLE)
  assert.equal((await checkAllergens({ ...args, riskLevel: 'standard' })).result, RESULT.NONE)
})

test('direct match takes priority over cross-contact warning', async () => {
  const r = await checkAllergens({
    allergies: ['peanut'],
    ingredientsText: 'Peanut oil',
    tracesStatement: 'May contain peanuts.'
  })
  assert.equal(r.result, RESULT.CONTAINS)
})
