// SafeBite backend app (spec sections 12-13).
//
// Express API exposing barcode lookup, allergen matching, profiles, and the
// admin allergen dictionary. See store.ts for persistence and auth.ts for
// admin access.

import express, { type NextFunction, type Request, type Response } from 'express'
import cors from 'cors'

import { requireAdmin } from './auth.ts'
import checkRoutes from './routes/check.ts'
import profileRoutes from './routes/profiles.ts'
import allergenRoutes from './routes/allergens.ts'
import adminRoutes from './routes/admin.ts'

const app = express()

// In production only the deployed web app may call the API from a browser. The
// mobile app is not a browser, so CORS does not affect it.
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',').map((o) => o.trim()).filter(Boolean)
app.use(cors(allowedOrigins?.length ? { origin: allowedOrigins } : undefined))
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
// The web and mobile apps keep profiles on the device, so nothing public needs
// the stored ones.
app.use('/api/profiles', requireAdmin, profileRoutes)
app.use('/api/allergens', allergenRoutes)
app.use('/api/admin', requireAdmin, adminRoutes)

app.use((req, res) => {
  res.status(404).json({ error: 'not_found', path: req.path })
})

// eslint-disable-next-line no-unused-vars
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  console.error('[safebite] unhandled error:', err)
  res.status(500).json({ error: 'internal_error' })
})

export default app
