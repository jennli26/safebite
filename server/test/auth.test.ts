import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import express from 'express'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { createRequireAdmin, readAdminAuthConfig } from '../auth.ts'

const TENANT = 'tenant-1'
const CLIENT = 'client-1'
const ADMIN = 'admin-oid'
const { publicKey, privateKey } = await generateKeyPair('RS256')
const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'k', alg: 'RS256' }] })

const servers: Server[] = []
async function serve(config: Parameters<typeof createRequireAdmin>[0]) {
  const app = express()
  app.get('/', createRequireAdmin(config, keys), (req, res) => {
    res.json({ ok: true })
  })
  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  servers.push(server)
  return `http://localhost:${(server.address() as AddressInfo).port}/`
}

let url = ''
before(async () => {
  url = await serve({ tenantId: TENANT, clientId: CLIENT, adminIds: [ADMIN], devAdmin: false })
})
after(() => servers.forEach((s) => s.close()))

interface TokenParts {
  oid?: string
  scp?: string
  issuer?: string
  audience?: string
  expires?: string
  key?: typeof privateKey
}
function token({
  oid = ADMIN,
  scp = 'Admin.Access',
  issuer = `https://login.microsoftonline.com/${TENANT}/v2.0`,
  audience = CLIENT,
  expires = '5m',
  key = privateKey
}: TokenParts = {}) {
  return new SignJWT({ oid, scp })
    .setProtectedHeader({ alg: 'RS256', kid: 'k' })
    .setIssuer(issuer)
    .setAudience(audience)
    .setExpirationTime(expires)
    .sign(key)
}
const status = async (bearer?: string) =>
  (await fetch(url, { headers: bearer ? { Authorization: `Bearer ${bearer}` } : {} })).status

test('lets a listed admin in', async () => {
  assert.equal(await status(await token()), 200)
})

test('rejects missing and invalid tokens', async () => {
  const stranger = await generateKeyPair('RS256')
  assert.equal(await status(), 401)
  assert.equal(await status('not-a-token'), 401)
  assert.equal(await status(await token({ key: stranger.privateKey })), 401)
  assert.equal(await status(await token({ issuer: 'https://login.microsoftonline.com/other/v2.0' })), 401)
  assert.equal(await status(await token({ audience: 'another-app' })), 401)
  assert.equal(await status(await token({ expires: '-5m' })), 401)
})

test('rejects valid accounts that are not admins, and tokens without the scope', async () => {
  assert.equal(await status(await token({ oid: 'someone-else' })), 403)
  assert.equal(await status(await token({ scp: 'User.Read' })), 403)
})

test('stays closed until sign-in is configured', async () => {
  const closed = await serve(readAdminAuthConfig({}))
  assert.equal((await fetch(closed)).status, 503)
  const noAdmins = await serve(readAdminAuthConfig({ ENTRA_TENANT_ID: TENANT, ENTRA_CLIENT_ID: CLIENT }))
  assert.equal((await fetch(noAdmins)).status, 503)
})

test('DEV_ADMIN is ignored in production', () => {
  assert.equal(readAdminAuthConfig({ DEV_ADMIN: 'true' }).devAdmin, true)
  assert.equal(readAdminAuthConfig({ DEV_ADMIN: 'true', NODE_ENV: 'production' }).devAdmin, false)
})
