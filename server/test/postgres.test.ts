import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readConfig, toNumbered } from '../db/postgres.ts'

test('numbers named parameters, reusing repeats', () => {
  assert.deepEqual(toNumbered('SELECT @b, @a, @b', { a: 1, b: null }), {
    text: 'SELECT $1, $2, $1',
    values: [null, 1]
  })
  assert.throws(() => toNumbered('SELECT @missing', {}), /missing/)
})

test('reads the connection URL, encrypting unless told not to', () => {
  const config = readConfig('postgres://me:p%40ss@db.example:6543/app')
  assert.equal(config.host, 'db.example')
  assert.equal(config.port, 6543)
  assert.equal(config.password, 'p@ss')
  assert.equal(config.database, 'app')
  assert.equal(config.ssl, true)
  assert.equal(readConfig('postgres://me:x@localhost/app?sslmode=disable').ssl, false)
})

test('uses an Azure token when the URL has no password', () => {
  assert.equal(typeof readConfig('postgres://safebite-app@db.example/safebite').password, 'function')
})
