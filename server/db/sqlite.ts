// SQLite driver: used for local development and tests, with no external setup.

import { DatabaseSync } from 'node:sqlite'
import { SCHEMA } from './schema.ts'
import type { Driver, Params, Queries } from './types.ts'

export function createSqliteDriver(path: string): Driver {
  let db: DatabaseSync | undefined
  const open = () => {
    if (!db) throw new Error('database is not open')
    return db
  }

  const queries: Queries = {
    async all<T>(sql: string, params: Params = {}) {
      return open().prepare(sql).all(params) as T[]
    },
    async get<T>(sql: string, params: Params = {}) {
      return open().prepare(sql).get(params) as T | undefined
    },
    async run(sql, params = {}) {
      return Number(open().prepare(sql).run(params).changes)
    }
  }

  return {
    ...queries,
    name: 'sqlite',
    async connect() {
      if (db) return
      db = new DatabaseSync(path)
      db.exec('PRAGMA journal_mode = WAL')
      db.exec('PRAGMA foreign_keys = ON')
    },
    async exclusive(work) {
      open().exec('BEGIN IMMEDIATE')
      try {
        open().exec(SCHEMA)
        await work(queries)
        open().exec('COMMIT')
      } catch (e) {
        open().exec('ROLLBACK')
        throw e
      }
    },
    async close() {
      db?.close()
      db = undefined
    }
  }
}
