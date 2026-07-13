import { downloadZip } from 'client-zip'
import { db } from './db'
import { nowISO } from './id'
import { loadSurveys } from './store.svelte'
import { surveyKML, surveyGeoJSON } from './geo'
import type { Survey, Area, Observation, PhotoMeta, Transect } from './types'

export interface SurveyBundle {
  survey: Survey
  areas: Area[]
  observations: Observation[]
  transects: Transect[]
  photos: PhotoMeta[]
}

export async function buildBundle(survey_id: string): Promise<SurveyBundle> {
  const survey = await db.surveys.get(survey_id)
  if (!survey) throw new Error('Survey not found')
  return {
    survey,
    areas: await db.areas.where('survey_id').equals(survey_id).toArray(),
    observations: await db.observations
      .where('survey_id')
      .equals(survey_id)
      .toArray(),
    transects: await db.transects.where('survey_id').equals(survey_id).toArray(),
    photos: await db.photos.where('survey_id').equals(survey_id).toArray(),
  }
}

function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
function csv(rows: unknown[][]): string {
  return rows.map((r) => r.map(csvCell).join(',')).join('\n')
}

/** Observations flattened to the report Results / occurrence-table grain. */
export function observationsCSV(b: SurveyBundle): string {
  const areaLabel = (id: string | null) =>
    b.areas.find((a) => a.id === id)?.label ?? ''
  const rows: unknown[][] = [
    [
      'job_number',
      'survey',
      'date',
      'kind',
      'scientific_name',
      'common_name',
      'provisional',
      'crpr',
      'cesa',
      'fesa',
      'estimated_number',
      'extent',
      'phenology',
      'lat',
      'lon',
      'accuracy_m',
      'garmin_waypoint',
      'community',
      'notes',
    ],
  ]
  for (const o of b.observations) {
    rows.push([
      b.survey.project.job_number,
      b.survey.project.name,
      o.date,
      o.kind,
      o.taxon.sci,
      o.taxon.common,
      o.taxon.provisional ? 'provisional' : '',
      o.special_status?.crpr ?? '',
      o.special_status?.cesa ?? '',
      o.special_status?.fesa ?? '',
      o.estimated_number,
      o.extent,
      o.phenology,
      o.gps?.lat ?? '',
      o.gps?.lon ?? '',
      o.gps?.accuracy_m ?? '',
      o.garmin_waypoint ?? '',
      areaLabel(o.area_id),
      o.notes,
    ])
  }
  return csv(rows)
}

/** Per-community species list — the floral-compendium grain. */
export function areaSpeciesCSV(b: SurveyBundle): string {
  const rows: unknown[][] = [
    [
      'job_number',
      'area_type',
      'community_name',
      'disturbance',
      'scientific_name',
      'common_name',
      'provisional',
      'garmin_waypoint',
    ],
  ]
  for (const a of b.areas) {
    const label = a.community_name || a.label
    if (a.species.length === 0) {
      rows.push([
        b.survey.project.job_number,
        a.area_type,
        label,
        a.disturbance ?? '',
        '',
        '',
        '',
        '',
      ])
      continue
    }
    for (const sp of a.species) {
      rows.push([
        b.survey.project.job_number,
        a.area_type,
        label,
        a.disturbance ?? '',
        sp.sci,
        sp.common,
        sp.provisional ? 'provisional' : '',
        sp.garmin_waypoint ?? '',
      ])
    }
  }
  return csv(rows)
}

/** Point-intercept rows in the Magnolia grain (one row per mark x species-hit). */
export function transectCSV(b: SurveyBundle): string {
  const rows: unknown[][] = [
    ['project', 'transect', 'recorder', 'location', 'mark', 'distance_m',
      'species', 'stratum', 'nonnative', 'dead', 'ground'],
  ]
  const job = b.survey.project.job_number
  for (const t of b.transects) {
    const pts = [...t.points].sort((a, p) => a.index - p.index)
    for (const m of pts) {
      const dist = m.distance_m.toFixed(2)
      if (m.hits.length === 0) {
        rows.push([job, t.label, t.recorder, t.location, m.index, dist, '', '', '', '', m.ground])
      } else {
        m.hits.forEach((h, j) => {
          rows.push([job, t.label, t.recorder, t.location, m.index, dist, h.sci,
            h.stratum, h.nonnative ? 'nn' : '', h.dead ? 'dead' : '', j === 0 ? m.ground : ''])
        })
      }
    }
  }
  return csv(rows)
}

export function slug(s: string): string {
  return (
    s
      .replace(/[^a-z0-9]+/gi, '_')
      .replace(/^_|_$/g, '')
      .toLowerCase() || 'survey'
  )
}

export function download(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export async function markExported(survey_id: string): Promise<void> {
  await db.surveys.update(survey_id, { exported_at: nowISO() })
  await loadSurveys()
}

/** Deliver a blob via the native share sheet (reliable on Android/iOS PWAs),
 *  falling back to a direct download. */
export async function shareOrDownload(filename: string, blob: Blob): Promise<void> {
  const file = new File([blob], filename, { type: blob.type })
  const nav = navigator as Navigator & {
    canShare?: (d: { files: File[] }) => boolean
    share?: (d: { files: File[]; title?: string }) => Promise<void>
  }
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file], title: filename })
      return
    } catch (e) {
      // User cancelled the share sheet (AbortError): respect it, don't force a
      // download behind their back. Any real failure falls through to <a download>.
      if ((e as Error)?.name === 'AbortError') return
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** One-tap "export this survey": CSVs + KML + GeoJSON + JSON + all photos, zipped,
 *  delivered through the share sheet. This is the field sync-out mechanism. */
export async function exportBundle(survey_id: string): Promise<{ photos: number }> {
  const b = await buildBundle(survey_id)
  const base = slug(`${b.survey.project.job_number}_${b.survey.project.name}`)
  const files: { name: string; input: string | Blob }[] = [
    { name: `${base}/${base}.json`, input: JSON.stringify(b, null, 2) },
    { name: `${base}/${base}.kml`, input: surveyKML(b) },
    { name: `${base}/${base}.geojson`, input: surveyGeoJSON(b) },
  ]
  if (b.observations.length) files.push({ name: `${base}/${base}_observations.csv`, input: observationsCSV(b) })
  if (b.areas.length) files.push({ name: `${base}/${base}_community_species.csv`, input: areaSpeciesCSV(b) })
  if (b.transects.length) files.push({ name: `${base}/${base}_transects.csv`, input: transectCSV(b) })
  for (const p of b.photos) {
    const rec = await db.photoBlobs.get(p.blob_key)
    if (rec) files.push({ name: `${base}/photos/${p.filename}`, input: rec.blob })
  }
  const zipBlob = await downloadZip(files).blob()
  await shareOrDownload(`${base}.zip`, zipBlob)
  await markExported(survey_id)
  return { photos: b.photos.length }
}
