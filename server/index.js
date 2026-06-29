// SafeBite backend entrypoint (spec sections 12-13).
//
// Express API exposing barcode lookup, allergen matching, profiles, and the
// admin allergen dictionary. Persistence is SQLite (see db.js).

import express from 'express'
import cors from 'cors'

import './db.js' // run migrations + seed on startup
import checkRoutes from './routes/check.js'
import profileRoutes from './routes/profiles.js'
import allergenRoutes from './routes/allergens.js'
import adminRoutes from './routes/admin.js'

const app = express()
const PORT = process.env.PORT || 4000

app.use(cors())
app.use(express.json({ limit: '1mb' }))

// Spec section 17: surface the safety disclaimer from the API too.
export const DISCLAIMER =
  'SafeBite helps identify possible allergens based on available product and ingredient data. ' +
  'Product information may be incomplete, outdated, or different from your physical package. ' +
  'Always read the package label before eating. This tool does not provide medical advice and ' +
  'cannot guarantee that a product is safe.'

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'safebite-backend', disclaimer: DISCLAIMER })
})

app.use('/api/check', checkRoutes)
app.use('/api/profiles', profileRoutes)
app.use('/api/allergens', allergenRoutes)
app.use('/api/admin', adminRoutes)

app.use((req, res) => {
  res.status(404).json({ error: 'not_found', path: req.path })
})

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[safebite] unhandled error:', err)
  res.status(500).json({ error: 'internal_error' })
})

app.listen(PORT, () => {
  console.log(`SafeBite backend listening on http://localhost:${PORT}`)
})

export default app
