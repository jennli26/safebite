// SafeBite backend entrypoint: starts the server.

import app from './app.ts'
import store from './store/index.ts'

const PORT = process.env.PORT || 4000

app.listen(PORT, (error) => {
  if (error) throw error
  console.log(`SafeBite backend listening on http://localhost:${PORT}`)
})

// Prepare the database now rather than on the first request. Requests that arrive
// meanwhile wait for it, and retry it if this attempt fails.
store.ready().catch((e) => console.error('[safebite] database setup failed:', e))
