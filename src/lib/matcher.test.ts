import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeText, RESULT, RESULT_LABELS } from './matcher.ts'

test('normalizeText strips labels and punctuation', () => {
  assert.equal(normalizeText('Ingredients: Milk, EGGS (powder).'), 'milk eggs powder')
  assert.equal(normalizeText(undefined), '')
})

test('every result type has a label', () => {
  for (const value of Object.values(RESULT)) {
    assert.ok(RESULT_LABELS[value])
  }
})
