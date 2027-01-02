// `npm run seed`: creates and seeds the database, then exits.

import { closeStore, ready, storeName } from '../store.ts'

await ready()
console.log(`SafeBite database ready (${storeName})`)
await closeStore()
