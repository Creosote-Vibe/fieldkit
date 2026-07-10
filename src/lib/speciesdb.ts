import { db } from './db'
import type { Taxon } from './types'
import type { VegCommunity, CountyRank } from './db'

// Loads the shipped species-DB artifact (built by /species-db) into IndexedDB on
// first run and whenever the artifact version changes. Absent artifact = no-op:
// the app still works via online iNat autocomplete + free-text (provisional).

export interface SpeciesManifest {
  version: string
  built: string
  counts: { taxa: number; communities: number; county_ranks: number }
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

export async function loadSpeciesDb(): Promise<SpeciesDbStatus> {
  const manifest = await getJSON<SpeciesManifest>('manifest.json')
  const have = localStorage.getItem(VERSION_KEY)
  if (!manifest) {
    return { loaded: false, version: have, taxa: await db.taxa.count() }
  }
  if (manifest.version === have && (await db.taxa.count()) > 0) {
    return { loaded: true, version: have, taxa: await db.taxa.count() }
  }

  // (re)seed
  const [taxa, communities, ranks] = await Promise.all([
    getJSON<Taxon[]>('taxa.json'),
    getJSON<VegCommunity[]>('communities.json'),
    getJSON<CountyRank[]>('county-ranks.json'),
  ])
  await db.transaction('rw', db.taxa, db.vegCommunities, db.countyRanks, async () => {
    if (taxa) {
      await db.taxa.clear()
      await db.taxa.bulkPut(taxa)
    }
    if (communities) {
      await db.vegCommunities.clear()
      await db.vegCommunities.bulkPut(communities)
    }
    if (ranks) {
      await db.countyRanks.clear()
      await db.countyRanks.bulkPut(ranks)
    }
  })
  localStorage.setItem(VERSION_KEY, manifest.version)
  return { loaded: true, version: manifest.version, taxa: await db.taxa.count() }
}
