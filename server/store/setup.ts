// `npm run seed`: creates and fills the database, then exits.

import store from './index.ts'

await store.ready()
console.log(`SafeBite database ready (${store.name})`)
await store.close()
