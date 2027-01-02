// Azure Cosmos DB store: used when COSMOS_ENDPOINT is set.
//
// Containers, and the partition key each one uses:
//   reference  /kind  allergens and dictionary terms, each read as one partition
//   profiles   /id
//   products   /id    the barcode
//   checks     /id
//
// In Azure, infra/main.bicep creates the containers and the app signs in with its
// managed identity, which can only read and write items. COSMOS_KEY is for the
// emulator: with it, the store creates the containers itself.

import { createHash } from 'node:crypto'
import { CosmosClient, type Container, type ItemDefinition, type SqlParameter } from '@azure/cosmos'
import { DefaultAzureCredential } from '@azure/identity'
import { ALLERGEN_DICTIONARY, MAJOR_ALLERGENS } from '../data/seed.ts'
import { inSpecOrder, makeId, once } from './shared.ts'
import type { SeedTerm } from '../data/seed.ts'
import type { Store } from './types.ts'
import type {
  Allergen,
  CheckHistoryEntry,
  DictionaryTerm,
  Product,
  StoredProfile
} from '../../shared/api-types.ts'

export const CONTAINERS = {
  reference: '/kind',
  profiles: '/id',
  products: '/id',
  checks: '/id'
} as const
type ContainerName = keyof typeof CONTAINERS

export interface CosmosSettings {
  endpoint: string
  database: string
  key?: string
  /** Client ID of the managed identity to sign in with. */
  clientId?: string
}

// Cosmos DB adds fields such as _etag to every item, and "kind" is our own.
function clean<T>(item: T & ItemDefinition): T {
  return Object.fromEntries(
    Object.entries(item).filter(([name]) => !name.startsWith('_') && name !== 'kind')
  ) as T
}

function hash(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

// IDs can't contain some characters. Ours never do, so one from a URL that does
// can't exist, and a barcode that does is stored under a hash of itself.
const SAFE_ID = /^[\w.:-]{1,200}$/
export function productId(barcode: string): string {
  return SAFE_ID.test(barcode) ? barcode : `sha256-${hash(barcode)}`
}

function hasCode(e: unknown, code: number): boolean {
  return (e as { code?: unknown } | null)?.code === code
}

/** Runs a write, returning false instead of failing when Cosmos DB answers `code`. */
async function unless(code: number, write: Promise<unknown>): Promise<boolean> {
  try {
    await write
    return true
  } catch (e) {
    if (hasCode(e, code)) return false
    throw e
  }
}

export function createCosmosStore({ endpoint, database, key, clientId }: CosmosSettings): Store {
  const client = new CosmosClient(
    key
      ? { endpoint, key, connectionPolicy: { enableEndpointDiscovery: false } }
      : {
          endpoint,
          aadCredentials: new DefaultAzureCredential({ managedIdentityClientId: clientId })
        }
  )
  const raw = (name: ContainerName): Container => client.database(database).container(name)

  const ready = once(async () => {
    if (key) {
      await client.databases.createIfNotExists({ id: database })
      for (const [id, path] of Object.entries(CONTAINERS)) {
        await client.database(database).containers.createIfNotExists({ id, partitionKey: path })
      }
    }
    await seed()
  })

  // Adds the starting data once. The marker is written last, so an interrupted
  // attempt is finished next time, while terms an admin deletes stay deleted.
  // Fixed ids mean two servers starting together can't add anything twice.
  async function seed(): Promise<void> {
    const reference = raw('reference')
    const marker = { id: 'seeded', kind: 'setup' }
    if ((await reference.item(marker.id, marker.kind).read()).resource) return

    const now = new Date().toISOString()
    const add = (container: Container, item: ItemDefinition) =>
      unless(409, container.items.create(item))

    for (const a of MAJOR_ALLERGENS) await add(reference, { ...a, kind: 'allergen' })
    for (const { term, allergen } of ALLERGEN_DICTIONARY) {
      await add(reference, {
        id: `term_${hash(`${allergen}|${term}`)}`,
        kind: 'term',
        term,
        allergen_id: allergen,
        match_type: 'contains',
        risk_level: 'high',
        created_at: now
      })
    }
    // A default anonymous profile for clients with no auth.
    await add(raw('profiles'), {
      id: 'profile_default',
      user_id: null,
      profile_name: 'My profile',
      allergies: ['peanut', 'tree_nut'],
      custom_allergies: [],
      risk_level: 'strict',
      include_traces: true,
      created_at: now
    })
    await add(reference, marker)
  }

  async function container(name: ContainerName): Promise<Container> {
    await ready()
    return raw(name)
  }

  async function read<T>(name: ContainerName, id: string, partition = id): Promise<T | undefined> {
    if (!SAFE_ID.test(id)) return undefined
    const { resource } = await (await container(name)).item(id, partition).read<T & ItemDefinition>()
    return resource && clean<T>(resource)
  }

  async function query<T>(
    name: ContainerName,
    text: string,
    parameters: SqlParameter[] = [],
    partitionKey?: string
  ): Promise<T[]> {
    const { resources } = await (await container(name)).items
      .query<T & ItemDefinition>({ query: text, parameters }, { partitionKey })
      .fetchAll()
    return resources.map((item) => clean<T>(item))
  }

  async function remove(name: ContainerName, id: string, partition = id): Promise<boolean> {
    if (!SAFE_ID.test(id)) return false
    return unless(404, (await container(name)).item(id, partition).delete())
  }

  const listTerms = async () => {
    const terms = await query<DictionaryTerm>('reference', 'SELECT * FROM c', [], 'term')
    return terms.sort(
      (a, b) => a.allergen_id.localeCompare(b.allergen_id) || a.term.localeCompare(b.term)
    )
  }

  return {
    name: 'Cosmos DB',
    ready,
    async close() {
      client.dispose()
    },

    async listAllergens() {
      return inSpecOrder(await query<Allergen>('reference', 'SELECT * FROM c', [], 'allergen'))
    },

    listTerms,
    async listMatchTerms() {
      return (await listTerms()).map(({ term, allergen_id }): SeedTerm => ({ term, allergen: allergen_id }))
    },
    getTerm: (id) => read<DictionaryTerm>('reference', id, 'term'),
    async createTerm(fields) {
      const term = { ...fields, id: makeId('term'), created_at: new Date().toISOString() }
      await (await container('reference')).items.create({ ...term, kind: 'term' })
      return term
    },
    async updateTerm(term) {
      // Replacing, not upserting, so a term deleted meanwhile does not come back.
      const item = (await container('reference')).item(term.id, 'term')
      await unless(404, item.replace({ ...term, kind: 'term' }))
    },
    deleteTerm: (id) => remove('reference', id, 'term'),

    listProfiles: () => query<StoredProfile>('profiles', 'SELECT * FROM c ORDER BY c.created_at'),
    getProfile: async (id) => (await read<StoredProfile>('profiles', id)) ?? null,
    async createProfile(fields) {
      const profile = { ...fields, id: makeId('profile'), created_at: new Date().toISOString() }
      await (await container('profiles')).items.create(profile)
      return profile
    },
    async updateProfile(profile) {
      await unless(404, (await container('profiles')).item(profile.id, profile.id).replace(profile))
    },
    deleteProfile: (id) => remove('profiles', id),

    async getCachedProduct(barcode) {
      const item = await read<Product & { id: string; cached_at: string }>(
        'products',
        productId(String(barcode).trim())
      )
      if (!item) return null
      const { id, cached_at, ...product } = item
      return product
    },
    async cacheProduct(product) {
      await (await container('products')).items.upsert({
        ...product,
        id: productId(product.barcode),
        cached_at: new Date().toISOString()
      })
    },

    async saveCheck({ profileId, barcode, result }) {
      const check: CheckHistoryEntry = {
        id: makeId('check'),
        profile_id: profileId || null,
        barcode: barcode ? String(barcode) : null,
        result: result.result,
        matched_allergens: result.matchedAllergens,
        warnings: result.warnings,
        created_at: new Date().toISOString()
      }
      await (await container('checks')).items.create(check)
      return check.id
    },
    listChecks: (limit, profileId) =>
      query<CheckHistoryEntry>(
        'checks',
        `SELECT * FROM c ${profileId ? 'WHERE c.profile_id = @profile' : ''}
         ORDER BY c.created_at DESC OFFSET 0 LIMIT @limit`,
        [
          { name: '@limit', value: limit },
          ...(profileId ? [{ name: '@profile', value: profileId }] : [])
        ]
      )
  }
}
