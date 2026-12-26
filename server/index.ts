// SafeBite backend entrypoint (spec sections 12-13).
//
// Express API exposing barcode lookup, allergen matching, profiles, and the
// admin allergen dictionary. Persistence is SQLite (see db.ts).

import express, { type NextFunction, type Request, type Response } from 'express'
import cors from 'cors'

import './db.ts' // run migrations + seed on startup
import checkRoutes from './routes/check.ts'
import profileRoutes from './routes/profiles.ts'
import allergenRoutes from './routes/allergens.ts'
import adminRoutes from './routes/admin.ts'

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
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  console.error('[safebite] unhandled error:', err)
  res.status(500).json({ error: 'internal_error' })
})

app.listen(PORT, () => {
  console.log(`SafeBite backend listening on http://localhost:${PORT}`)
})

export default app
