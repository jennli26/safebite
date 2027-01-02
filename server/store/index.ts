// Everything SafeBite stores. Local development and tests use SQLite, so the
// backend runs with no external setup; COSMOS_ENDPOINT switches to Azure Cosmos DB.

import { fileURLToPath } from 'node:url'
import { createCosmosStore } from './cosmos.ts'
import { createSqliteStore } from './sqlite.ts'
import type { Store } from './types.ts'

function chooseStore(): Store {
  const { COSMOS_ENDPOINT, COSMOS_DATABASE, COSMOS_KEY, AZURE_CLIENT_ID, SAFEBITE_DB, NODE_ENV } =
    process.env
  if (COSMOS_ENDPOINT) {
    return createCosmosStore({
      endpoint: COSMOS_ENDPOINT,
      database: COSMOS_DATABASE || 'safebite',
      key: COSMOS_KEY,
      clientId: AZURE_CLIENT_ID
    })
  }
  // A container's disk is temporary, so falling back silently would lose data.
  if (NODE_ENV === 'production' && !SAFEBITE_DB) {
    throw new Error('Set COSMOS_ENDPOINT (or SAFEBITE_DB for a SQLite file) in production')
  }
  return createSqliteStore(SAFEBITE_DB || fileURLToPath(new URL('../safebite.db', import.meta.url)))
}

const store = chooseStore()
export default store
