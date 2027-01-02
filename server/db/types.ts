// The small async interface both SQL drivers implement.
//
// Queries use named parameters (`@name`) and SQL that both SQLite and PostgreSQL
// accept.

export type Params = Record<string, string | number | null>

export interface Queries {
  all<T>(sql: string, params?: Params): Promise<T[]>
  get<T>(sql: string, params?: Params): Promise<T | undefined>
  /** Runs a write and returns the number of affected rows. */
  run(sql: string, params?: Params): Promise<number>
}

export interface Driver extends Queries {
  name: 'sqlite' | 'postgres'
  connect(): Promise<void>
  /**
   * Creates missing tables, then runs setup work, in one transaction that no
   * other instance can interleave with.
   */
  exclusive(work: (tx: Queries) => Promise<void>): Promise<void>
  close(): Promise<void>
}
