import { db } from './db'

// Offline GPS -> CA county via point-in-polygon over the shipped simplified county
// boundaries (US Census, public domain). Powers location-based species ranking.

interface County {
  name: string
  polys: number[][][] // each poly = outer ring of [lon, lat]
}

let counties: County[] | null = null
const base = import.meta.env.BASE_URL

export async function loadCounties(): Promise<County[]> {
  if (counties) return counties
  try {
    const r = await fetch(`${base}species-db/ca-counties.geojson`, { cache: 'force-cache' })
    if (!r.ok) return (counties = [])
    const gj = await r.json()
    const parsed: County[] = gj.features.map(
      (f: { properties: { NAME: string }; geometry: { type: string; coordinates: number[][][][] | number[][][] } }) => ({
        name: f.properties.NAME,
        polys:
          f.geometry.type === 'Polygon'
            ? [(f.geometry.coordinates as number[][][])[0]]
            : (f.geometry.coordinates as number[][][][]).map((p) => p[0]),
      }),
    )
    counties = parsed
    return parsed
  } catch {
    return (counties = [])
  }
}

function inRing(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1]
    const xj = ring[j][0], yj = ring[j][1]
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside
    }
  }
  return inside
}

export async function countyAt(lat: number, lon: number): Promise<string | null> {
  for (const c of await loadCounties()) {
    for (const ring of c.polys) {
      if (inRing(lon, lat, ring)) return c.name
    }
  }
  return null
}

/** taxon_id -> rank (0 = most-observed in this county). Empty if county not seeded. */
export async function countyRankIndex(county: string): Promise<Map<string, number>> {
  const m = new Map<string, number>()
  const row = await db.countyRanks.get(county)
  if (row) row.taxon_ids.forEach((id, i) => m.set(id, i))
  return m
}

export async function countyNames(): Promise<string[]> {
  const keys = await db.countyRanks.toCollection().primaryKeys()
  return (keys as string[]).sort()
}
