// Admin access control.
//
// Admin routes need a Microsoft Entra ID access token from one of the accounts in
// ADMIN_OBJECT_IDS. Until Entra is configured the routes stay closed. For local
// work, DEV_ADMIN=true opens them; it is ignored when NODE_ENV is "production".

import type { RequestHandler } from 'express'
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose'

const ADMIN_SCOPE = 'Admin.Access'

export interface AdminAuthConfig {
  tenantId?: string
  clientId?: string
  /** Entra object ids of the accounts allowed in. */
  adminIds: string[]
  devAdmin: boolean
}

export function readAdminAuthConfig(env: NodeJS.ProcessEnv = process.env): AdminAuthConfig {
  return {
    tenantId: env.ENTRA_TENANT_ID,
    clientId: env.ENTRA_CLIENT_ID,
    adminIds: (env.ADMIN_OBJECT_IDS || '').split(',').map((id) => id.trim()).filter(Boolean),
    devAdmin: env.DEV_ADMIN === 'true' && env.NODE_ENV !== 'production'
  }
}

export function createRequireAdmin(config: AdminAuthConfig, keys?: JWTVerifyGetKey): RequestHandler {
  const { tenantId, clientId, adminIds, devAdmin } = config
  if (devAdmin) return (req, res, next) => next()
  if (!tenantId || !clientId || adminIds.length === 0) {
    return (req, res) => {
      res.status(503).json({ error: 'admin_not_configured' })
    }
  }

  const authority = `https://login.microsoftonline.com/${tenantId}`
  const signingKeys = keys ?? createRemoteJWKSet(new URL(`${authority}/discovery/v2.0/keys`))

  return async (req, res, next) => {
    const token = /^Bearer (\S+)$/i.exec(req.headers.authorization || '')?.[1]
    if (!token) {
      res.status(401).json({ error: 'sign_in_required' })
      return
    }
    let claims
    try {
      const verified = await jwtVerify(token, signingKeys, {
        issuer: `${authority}/v2.0`,
        audience: clientId,
        algorithms: ['RS256'],
        requiredClaims: ['exp', 'oid']
      })
      claims = verified.payload
    } catch (e) {
      // Not being able to fetch Microsoft's keys is our problem, not a bad token.
      const badToken = e instanceof errors.JOSEError && !(e instanceof errors.JWKSTimeout)
      if (!badToken) return next(e)
      res.status(401).json({ error: 'sign_in_required' })
      return
    }
    const scopes = String(claims.scp || '').split(' ')
    if (!scopes.includes(ADMIN_SCOPE) || !adminIds.includes(String(claims.oid))) {
      res.status(403).json({ error: 'not_an_admin' })
      return
    }
    next()
  }
}

export const requireAdmin = createRequireAdmin(readAdminAuthConfig())
