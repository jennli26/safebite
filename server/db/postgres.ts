// PostgreSQL driver: used when DATABASE_URL is set.
//
// Works with any PostgreSQL host. When the URL has no password, the app signs in
// to Azure with its managed identity instead, so there is none to store.

import { DefaultAzureCredential } from '@azure/identity'
import pg from 'pg'
import { SCHEMA } from './schema.ts'
import type { Driver, Params, Queries } from './types.ts'

const AZURE_TOKEN_SCOPE = 'https://ossrdbms-aad.database.windows.net/.default'
// Any fixed number works; it only has to be the same for every instance.
const SETUP_LOCK = 7233423

export function readConfig(databaseUrl: string): pg.PoolConfig {
  const url = new URL(databaseUrl)
  return {
    host: url.hostname,
    port: Number(url.port) || 5432,
    user: decodeURIComponent(url.username),
    password: url.password ? decodeURIComponent(url.password) : azurePassword(),
    database: decodeURIComponent(url.pathname.slice(1)) || 'safebite',
    // Encrypted, with the server's certificate checked, unless explicitly off.
    ssl: url.searchParams.get('sslmode') !== 'disable',
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000
  }
}

// Azure accepts a short-lived token in place of a password. It is requested for
// each new connection; the library reuses it until it is close to expiring.
function azurePassword(): () => Promise<string> {
  const credential = new DefaultAzureCredential({
    managedIdentityClientId: process.env.AZURE_CLIENT_ID
  })
  return async () => (await credential.getToken(AZURE_TOKEN_SCOPE)).token
}

/** Turns `@name` parameters into the numbered ones PostgreSQL expects. */
export function toNumbered(sql: string, params: Params): { text: string; values: Params[string][] } {
  const names: string[] = []
  const text = sql.replace(/@(\w+)/g, (_, name: string) => {
    if (!(name in params)) throw new Error(`missing SQL parameter: ${name}`)
    if (!names.includes(name)) names.push(name)
    return `$${names.indexOf(name) + 1}`
  })
  return { text, values: names.map((name) => params[name]) }
}

function queriesOn(client: pg.Pool | pg.PoolClient): Queries {
  return {
    async all<T>(sql: string, params: Params = {}) {
      return (await client.query(toNumbered(sql, params))).rows as T[]
    },
    async get<T>(sql: string, params: Params = {}) {
      return (await client.query(toNumbered(sql, params))).rows[0] as T | undefined
    },
    async run(sql, params = {}) {
      return (await client.query(toNumbered(sql, params))).rowCount ?? 0
    }
  }
}

export function createPostgresDriver(databaseUrl: string): Driver {
  const pool = new pg.Pool(readConfig(databaseUrl))
  // Without a listener, a dropped idle connection would crash the process.
  pool.on('error', (e) => console.error('[safebite] database connection lost:', e.message))

  return {
    ...queriesOn(pool),
    name: 'postgres',
    async connect() {
      // The pool connects when first used.
    },
    async exclusive(work) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        // Two instances can overlap during a deployment; the second waits here,
        // then finds everything already in place.
        await client.query('SELECT pg_advisory_xact_lock($1)', [SETUP_LOCK])
        await client.query(SCHEMA)
        await work(queriesOn(client))
        await client.query('COMMIT')
        client.release()
      } catch (e) {
        // Closing the connection also undoes the transaction.
        client.release(true)
        throw e
      }
    },
    close: () => pool.end()
  }
}
