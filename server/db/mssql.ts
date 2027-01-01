// Azure SQL / SQL Server driver: used when AZURE_SQL_SERVER is set.
//
// In Azure the app signs in with its managed identity, so there is no database
// password to store. AZURE_SQL_USER / AZURE_SQL_PASSWORD exist for the SQL Server
// container that CI tests against.

import sql from 'mssql'
import type { Driver, Params, Queries } from './types.ts'

// Short NVARCHAR lengths are only used where a column is a key or is indexed.
const SCHEMA = `
IF OBJECT_ID(N'users', N'U') IS NULL
CREATE TABLE users (
  id          NVARCHAR(64) NOT NULL PRIMARY KEY,
  email       NVARCHAR(320) NULL,
  created_at  NVARCHAR(40) NOT NULL
);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_users_email')
CREATE UNIQUE INDEX idx_users_email ON users(email) WHERE email IS NOT NULL;

IF OBJECT_ID(N'profiles', N'U') IS NULL
CREATE TABLE profiles (
  id               NVARCHAR(64) NOT NULL PRIMARY KEY,
  user_id          NVARCHAR(64) NULL REFERENCES users(id) ON DELETE CASCADE,
  profile_name     NVARCHAR(MAX) NOT NULL,
  allergies        NVARCHAR(MAX) NOT NULL DEFAULT N'[]',
  custom_allergies NVARCHAR(MAX) NOT NULL DEFAULT N'[]',
  risk_level       NVARCHAR(40) NOT NULL DEFAULT N'strict',
  include_traces   INT NOT NULL DEFAULT 1,
  created_at       NVARCHAR(40) NOT NULL
);

IF OBJECT_ID(N'products', N'U') IS NULL
CREATE TABLE products (
  barcode            NVARCHAR(128) NOT NULL PRIMARY KEY,
  product_name       NVARCHAR(MAX) NULL,
  brand              NVARCHAR(MAX) NULL,
  ingredients_text   NVARCHAR(MAX) NULL,
  allergen_statement NVARCHAR(MAX) NULL,
  traces_statement   NVARCHAR(MAX) NULL,
  image_url          NVARCHAR(MAX) NULL,
  country            NVARCHAR(MAX) NULL,
  data_source        NVARCHAR(MAX) NULL,
  last_updated       NVARCHAR(40) NULL,
  cached_at          NVARCHAR(40) NOT NULL
);

IF OBJECT_ID(N'allergens', N'U') IS NULL
CREATE TABLE allergens (
  id        NVARCHAR(128) NOT NULL PRIMARY KEY,
  name      NVARCHAR(MAX) NOT NULL,
  category  NVARCHAR(MAX) NULL
);

IF OBJECT_ID(N'allergen_terms', N'U') IS NULL
CREATE TABLE allergen_terms (
  id          NVARCHAR(64) NOT NULL PRIMARY KEY,
  term        NVARCHAR(400) NOT NULL,
  allergen_id NVARCHAR(128) NOT NULL,
  match_type  NVARCHAR(40) NOT NULL DEFAULT N'contains',
  risk_level  NVARCHAR(40) NOT NULL DEFAULT N'high',
  created_at  NVARCHAR(40) NOT NULL
);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_terms_allergen')
CREATE INDEX idx_terms_allergen ON allergen_terms(allergen_id);

IF OBJECT_ID(N'check_results', N'U') IS NULL
CREATE TABLE check_results (
  id                NVARCHAR(64) NOT NULL PRIMARY KEY,
  profile_id        NVARCHAR(64) NULL,
  barcode           NVARCHAR(MAX) NULL,
  result            NVARCHAR(40) NOT NULL,
  matched_allergens NVARCHAR(MAX) NOT NULL DEFAULT N'[]',
  warnings          NVARCHAR(MAX) NOT NULL DEFAULT N'[]',
  created_at        NVARCHAR(40) NOT NULL
);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_results_profile')
CREATE INDEX idx_results_profile ON check_results(profile_id);
`

const RETRY_FOR_MS = 90_000
const RETRY_EVERY_MS = 3_000

function buildConfig(server: string): sql.config {
  const env = process.env
  const config: sql.config = {
    server,
    database: env.AZURE_SQL_DATABASE || 'safebite',
    connectionTimeout: 30_000,
    requestTimeout: 30_000,
    // No idle connections are kept: an open session stops a serverless
    // database from auto-pausing, which would use up the free allowance.
    pool: { min: 0, max: 5, idleTimeoutMillis: 30_000 },
    options: {
      encrypt: true,
      trustServerCertificate: env.AZURE_SQL_TRUST_SERVER_CERTIFICATE === 'true'
    }
  }
  if (env.AZURE_SQL_USER) {
    config.user = env.AZURE_SQL_USER
    config.password = env.AZURE_SQL_PASSWORD
  } else {
    config.authentication = {
      type: 'azure-active-directory-default',
      options: { clientId: env.AZURE_CLIENT_ID }
    }
  }
  return config
}

// A paused database refuses connections for up to a minute while it wakes up.
// Only failures to connect are retried, so no statement can run twice.
// Permanent failures (bad login, free limit used up) are not worth waiting for.
function isWakingUp(e: unknown): boolean {
  if (!(e instanceof sql.ConnectionError)) return false
  const original = (e as { originalError?: { number?: number } }).originalError
  const number = (e as { number?: number }).number ?? original?.number
  return e.code === 'ETIMEOUT' || e.code === 'ESOCKET' || number === 40613 ||
    /\b40613\b|is not currently available/i.test(e.message)
}

export async function retryWhileWaking<T>(
  work: () => Promise<T>,
  { forMs = RETRY_FOR_MS, everyMs = RETRY_EVERY_MS } = {}
): Promise<T> {
  const deadline = Date.now() + forMs
  for (;;) {
    try {
      return await work()
    } catch (e) {
      if (!isWakingUp(e) || Date.now() + everyMs > deadline) throw e
      await new Promise((resolve) => setTimeout(resolve, everyMs))
    }
  }
}

function bind(request: sql.Request, params: Params): sql.Request {
  for (const [name, value] of Object.entries(params)) request.input(name, value)
  return request
}

function queriesOn(query: (text: string, params: Params) => Promise<sql.IResult<unknown>>): Queries {
  return {
    async all<T>(text: string, params: Params = {}) {
      return (await query(text, params)).recordset as T[]
    },
    async get<T>(text: string, params: Params = {}) {
      return (await query(text, params)).recordset[0] as T | undefined
    },
    async run(text, params = {}) {
      return (await query(text, params)).rowsAffected[0] ?? 0
    }
  }
}

export function createMssqlDriver(server: string): Driver {
  let pool: sql.ConnectionPool | undefined
  const open = () => {
    if (!pool) throw new Error('database is not connected')
    return pool
  }

  return {
    ...queriesOn((text, params) => retryWhileWaking(() => bind(open().request(), params).query(text))),
    name: 'mssql',
    limitClause: 'OFFSET 0 ROWS FETCH NEXT @limit ROWS ONLY',
    async connect() {
      if (pool) return
      pool = await retryWhileWaking(async () => {
        const candidate = new sql.ConnectionPool(buildConfig(server))
        // Without a listener, a dropped idle connection would crash the process.
        candidate.on('error', (e) => console.error('[safebite] database pool error:', e))
        return candidate.connect()
      })
    },
    async exclusive(work) {
      const tx = open().transaction()
      await tx.begin()
      try {
        // Two instances can overlap during a deployment; the lock makes the
        // second wait, then find everything already in place.
        await tx.request().query(
          `DECLARE @lock INT;
           EXEC @lock = sp_getapplock @Resource = N'safebite_setup', @LockMode = N'Exclusive',
             @LockOwner = N'Transaction', @LockTimeout = 25000;
           IF @lock < 0 BEGIN; THROW 50001, N'Could not get the setup lock', 1; END;`
        )
        await tx.request().batch(SCHEMA)
        await work(queriesOn((text, params) => bind(tx.request(), params).query(text)))
        await tx.commit()
      } catch (e) {
        // SQL Server may already have rolled back; keep the original error.
        await tx.rollback().catch(() => {})
        throw e
      }
    },
    async close() {
      await pool?.close()
      pool = undefined
    }
  }
}
