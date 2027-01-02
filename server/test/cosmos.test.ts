// Needs the Cosmos DB emulator, so it only runs when COSMOS_ENDPOINT is set (CI).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ALLERGEN_DICTIONARY } from '../data/seed.ts'
import { createCosmosStore } from '../store/cosmos.ts'

const { COSMOS_ENDPOINT: endpoint = '', COSMOS_KEY: key } = process.env

test('setup runs once across servers, and deleted terms stay deleted', { skip: !endpoint }, async () => {
  const settings = { endpoint, key, database: `setup-${Date.now()}` }
  const [first, second] = [createCosmosStore(settings), createCosmosStore(settings)]
  // Create the containers first; in Azure they exist before the servers start.
  await first.ready()
  await second.ready()
  const terms = await first.listTerms()
  assert.equal(terms.length, ALLERGEN_DICTIONARY.length)
  assert.equal(await first.deleteTerm(terms[0].id), true)

  const restarted = createCosmosStore(settings)
  await restarted.ready()
  assert.equal((await restarted.listTerms()).length, ALLERGEN_DICTIONARY.length - 1)
  await Promise.all([first, second, restarted].map((s) => s.close()))
})
