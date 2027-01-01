// The small async interface every database driver implements.
//
// Queries use named parameters (`@name`) and SQL that both SQLite and SQL Server
// accept. The few things that differ live in the driver files.

export type Params = Record<string, string | number | null>

export interface Queries {
  all<T>(sql: string, params?: Params): Promise<T[]>
  get<T>(sql: string, params?: Params): Promise<T | undefined>
  /** Runs a write and returns the number of affected rows. */
  run(sql: string, params?: Params): Promise<number>
}

export interface Driver extends Queries {
  name: 'sqlite' | 'mssql'
  /** Appended after ORDER BY to cap the row count at `@limit`. */
  limitClause: string
  connect(): Promise<void>
  /** Creates missing tables, then runs setup work, in one transaction that no other instance can interleave with. */
  exclusive(work: (tx: Queries) => Promise<void>): Promise<void>
  close(): Promise<void>
}
