import { db } from './db'
import type { SpecialStatus } from './types'

export interface SpeciesMatch {
  sci: string
  common: string
  taxon_id: string | null
  source: 'inat' | 'local' | 'free'
  rank?: string
  iconic?: string
  special_status?: SpecialStatus | null
}

export type SpeciesKind = 'plant' | 'animal' | 'any'

const LISTING_ABBR: Record<string, string> = {
  Endangered: 'E', Threatened: 'T', Candidate: 'C', Rare: 'R', Delisted: 'DL',
}
function abbr(v: string): string {
  return LISTING_ABBR[v] ?? v
}

/** Short special-status badge for the picker/observation, most salient code first. */
export function statusBadge(ss?: SpecialStatus | null): string {
  if (!ss) return ''
  if (ss.crpr) return `CRPR ${ss.crpr}`
  const parts: string[] = []
  if (ss.fesa) parts.push(`Fed ${abbr(ss.fesa)}`)
  if (ss.cesa) parts.push(`CA ${abbr(ss.cesa)}`)
  if (parts.length) return parts.join(' · ')
  if (ss.other) return ss.other.split(';')[0].trim()
  return ''
}

// Online matcher: iNat taxa autocomplete (no key, CORS-enabled). Matches both
// scientific and common names. Returns [] offline or on any failure.
export async function inatAutocomplete(
  q: string,
  kind: SpeciesKind = 'any',
): Promise<SpeciesMatch[]> {
  if (q.trim().length < 2 || !navigator.onLine) return []
  const iconic =
    kind === 'plant'
      ? '&iconic_taxa=Plantae'
      : kind === 'animal'
        ? '&iconic_taxa=Animalia'
        : ''
  try {
    const url = `https://api.inaturalist.org/v1/taxa/autocomplete?q=${encodeURIComponent(
      q,
    )}&per_page=8${iconic}`
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) })
    if (!r.ok) return []
    const j = await r.json()
    return (j.results ?? []).map(
      (t: {
        id: number
        name: string
        preferred_common_name?: string
        rank?: string
        iconic_taxon_name?: string
      }): SpeciesMatch => ({
        sci: t.name,
        common: t.preferred_common_name ?? '',
        taxon_id: String(t.id),
        source: 'inat',
        rank: t.rank,
        iconic: t.iconic_taxon_name,
      }),
    )
  } catch {
    return []
  }
}

// Offline matcher: the seeded taxa store (empty until the species-DB ships) plus
// alpha-code / USDA-symbol exact hits. Matches partial scientific or common name.
export async function localMatches(q: string): Promise<SpeciesMatch[]> {
  const ql = q.trim().toLowerCase()
  if (ql.length < 2) return []
  const hits = await db.taxa
    .filter(
      (t) =>
        t.sci_name.toLowerCase().includes(ql) ||
        t.common_name.toLowerCase().includes(ql) ||
        t.alpha_code?.toLowerCase() === ql ||
        t.usda_symbol?.toLowerCase() === ql,
    )
    .limit(8)
    .toArray()
  return hits.map((t) => ({
    sci: t.sci_name,
    common: t.common_name,
    taxon_id: t.id,
    source: 'local' as const,
    iconic: t.iconic_group,
    special_status: t.special_status,
  }))
}

// Combined suggestions: local first (instant, offline), then iNat (online), then
// always a raw free-text option so a field ID is never blocked by the matcher.
export async function suggest(
  q: string,
  kind: SpeciesKind = 'any',
): Promise<SpeciesMatch[]> {
  const query = q.trim()
  if (query.length < 2) return []
  const [local, inat] = await Promise.all([
    localMatches(query),
    inatAutocomplete(query, kind),
  ])
  const seen = new Set<string>()
  const out: SpeciesMatch[] = []
  for (const m of [...local, ...inat]) {
    const key = m.sci.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(m)
  }
  out.push({ sci: query, common: '', taxon_id: null, source: 'free' })
  return out.slice(0, 12)
}
