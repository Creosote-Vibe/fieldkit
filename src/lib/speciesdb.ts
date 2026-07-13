import type { Table } from 'dexie'
import { db } from './db'
import type { Taxon } from './types'
import type { VegCommunity, CountyRank } from './db'

// Loads the shipped species-DB artifact (built by /species-db) into IndexedDB on
// first run and whenever the artifact version changes. Absent artifact = no-op:
// the app still works via online iNat autocomplete + free-text (provisional).

export interface SpeciesManifest {
  version: string
  built: string
  counts: { taxa: number; communities: number; county_ranks: number; flagged?: number }
  attribution: string[]
}

const VERSION_KEY = 'fieldkit_speciesdb_version'
const base = import.meta.env.BASE_URL // vite base, e.g. "/" or "/elmt-fieldkit/"

async function getJSON<T>(path: string): Promise<T | null> {
  try {
    const r = await fetch(`${base}species-db/${path}`, { cache: 'no-cache' })
    if (!r.ok) return null
    return (await r.json()) as T
  } catch {
    return null
  }
}

export interface SpeciesDbStatus {
  loaded: boolean
  version: string | null
  taxa: number
}

/** The shipped species-DB manifest (version, counts, source attribution). Precached,
 *  so it resolves offline; null if the artifact isn't present. Used by the About panel. */
export function speciesManifest(): Promise<SpeciesManifest | null> {
  return getJSON<SpeciesManifest>('manifest.json')
}

// Replace a store's contents in bounded chunks, yielding between each so other
// (capture) transactions can interleave instead of waiting out one huge write.
async function seedTable<T>(table: Table<T, string>, rows: T[] | null): Promise<void> {
  if (!rows) return
  const CHUNK = 1500
  await table.clear()
  for (let i = 0; i < rows.length; i += CHUNK) {
    await table.bulkPut(rows.slice(i, i + CHUNK))
    await new Promise<void>((r) => setTimeout(r)) // yield the connection between chunks
  }
}

export async function loadSpeciesDb(): Promise<SpeciesDbStatus> {
  const manifest = await getJSON<SpeciesManifest>('manifest.json')
  const have = localStorage.getItem(VERSION_KEY)
  if (!manifest) {
    return { loaded: false, version: have, taxa: await db.taxa.count() }
  }
  if (manifest.version === have && (await db.taxa.count()) > 0) {
    return { loaded: true, version: have, taxa: await db.taxa.count() }
  }

  // (re)seed. NOT wrapped in one big transaction: a single ~11k-row bulkPut holds
  // the Dexie connection long enough to freeze first-run capture (survey creation
  // queues behind it). Chunk each store and yield between chunks so capture writes
  // interleave. Seeding is idempotent (re-runs on version mismatch), so the loss of
  // cross-store atomicity is safe — the version key is only set once all rows land.
  const [taxa, communities, ranks] = await Promise.all([
    getJSON<Taxon[]>('taxa.json'),
    getJSON<VegCommunity[]>('communities.json'),
    getJSON<CountyRank[]>('county-ranks.json'),
  ])
  // Seed the tiny countyRanks (58 rows) FIRST so the county dropdowns are ready
  // within a second; the large taxa table seeds after and doesn't gate survey init.
  await seedTable(db.countyRanks, ranks)
  await seedTable(db.vegCommunities, communities)
  await seedTable(db.taxa, taxa)
  localStorage.setItem(VERSION_KEY, manifest.version)
  return { loaded: true, version: manifest.version, taxa: await db.taxa.count() }
}
