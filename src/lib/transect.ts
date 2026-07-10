import type { Transect, TransectPoint, Stratum } from './types'

export const STRATA: Stratum[] = ['S', 'H', 'T', 'N']
export const GROUND_CODES = ['S', 'L', 'EL', 'R', 'BR', 'M', 'LC'] as const

export function totalMarks(t: Transect): number {
  const len = t.length_m || 50
  const iv = t.interval_m || 0.5
  return Math.max(1, Math.round(len / iv))
}

export function pointAt(t: Transect, index: number): TransectPoint {
  let p = t.points.find((x) => x.index === index)
  if (!p) {
    p = { index, distance_m: index * (t.interval_m || 0.5), hits: [], ground: '' }
    t.points.push(p)
  }
  return p
}

export interface TransectStats {
  N: number
  focalRel: number | null
  bare: number | null
  foliar: number | null
  natPct: number | null
  richness: number
}

// Ported from the proven Magnolia point-intercept form. Focal relative cover =
// focal absolute cover / summed absolute cover of all species in the focal's stratum;
// the MCV alliance-membership rule is >50% relative cover in the stratum.
export function computeStats(transects: Transect[], focalSci: string): TransectStats {
  let focalStratum: Stratum = 'S'
  for (const t of transects) {
    const s = t.species.find((x) => x.sci === focalSci)
    if (s) {
      focalStratum = s.stratum
      break
    }
  }

  let N = 0
  let bare = 0
  let foliar = 0
  const stratumAbsMarks: Record<string, number> = {} // species -> marks with a hit in focal stratum
  const allAbsMarks: Record<string, number> = {} // species -> marks with any hit
  const speciesNonNative: Record<string, boolean> = {}
  const richness = new Set<string>()

  for (const t of transects) {
    for (const m of t.points) {
      const read = m.hits.length > 0 || m.ground !== ''
      if (!read) continue
      N++
      let anyCanopy = false
      const seenSpec = new Set<string>()
      const seenStrat = new Set<string>()
      for (const h of m.hits) {
        anyCanopy = true
        richness.add(h.sci)
        speciesNonNative[h.sci] = h.nonnative
        if (!seenSpec.has(h.sci)) {
          allAbsMarks[h.sci] = (allAbsMarks[h.sci] || 0) + 1
          seenSpec.add(h.sci)
        }
        if (h.stratum === focalStratum && !seenStrat.has(h.sci)) {
          stratumAbsMarks[h.sci] = (stratumAbsMarks[h.sci] || 0) + 1
          seenStrat.add(h.sci)
        }
      }
      if (anyCanopy) foliar++
      if (!anyCanopy && m.ground === 'S') bare++
    }
  }

  if (N === 0) return { N: 0, focalRel: null, bare: null, foliar: null, natPct: null, richness: 0 }

  let stratSum = 0
  const stratAbs: Record<string, number> = {}
  for (const s of Object.keys(stratumAbsMarks)) {
    stratAbs[s] = (stratumAbsMarks[s] / N) * 100
    stratSum += stratAbs[s]
  }
  const focalAbs = stratAbs[focalSci] || 0
  const focalRel = stratSum > 0 ? (focalAbs / stratSum) * 100 : null

  let natSum = 0
  let allSum = 0
  for (const s of Object.keys(allAbsMarks)) {
    const abs = (allAbsMarks[s] / N) * 100
    allSum += abs
    if (!speciesNonNative[s]) natSum += abs
  }
  const natPct = allSum > 0 ? (natSum / allSum) * 100 : null

  return {
    N,
    focalRel,
    bare: (bare / N) * 100,
    foliar: (foliar / N) * 100,
    natPct,
    richness: richness.size,
  }
}
