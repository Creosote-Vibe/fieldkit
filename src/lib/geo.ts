import type { SurveyBundle } from './export'
import { statusBadge } from './species'

// KML/GeoJSON are always WGS84, which matches field capture. Points: observations +
// area centroids. Lines: transects (start->end). No polygons yet (boundaries live on
// the Garmin); those come in via the KMZ builder downstream.

function xml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) =>
    ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c] as string,
  )
}

export function surveyKML(b: SurveyBundle): string {
  const marks: string[] = []
  for (const o of b.observations) {
    if (!o.gps) continue
    const status = statusBadge(o.special_status)
    const desc = [
      o.taxon.common,
      o.kind,
      o.date,
      status,
      o.estimated_number && `n=${o.estimated_number}`,
      o.garmin_waypoint && `Garmin: ${o.garmin_waypoint}`,
      o.notes,
    ]
      .filter(Boolean)
      .join(' · ')
    marks.push(
      `<Placemark><name>${xml(o.taxon.sci || o.kind)}</name>` +
        `<description>${xml(desc)}</description>` +
        `<Point><coordinates>${o.gps.lon},${o.gps.lat},0</coordinates></Point></Placemark>`,
    )
  }
  for (const a of b.areas) {
    if (!a.app_point) continue
    const nm = a.community_name || a.label || 'Unnamed area'
    marks.push(
      `<Placemark><name>${xml(nm)}</name>` +
        `<description>${xml(a.area_type)}</description>` +
        `<Point><coordinates>${a.app_point.lon},${a.app_point.lat},0</coordinates></Point></Placemark>`,
    )
  }
  for (const t of b.transects) {
    if (!t.start || !t.end) continue
    marks.push(
      `<Placemark><name>${xml(t.label)}</name>` +
        `<LineString><coordinates>${t.start.lon},${t.start.lat},0 ${t.end.lon},${t.end.lat},0</coordinates></LineString></Placemark>`,
    )
  }
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<kml xmlns="http://www.opengis.net/kml/2.2"><Document>` +
    `<name>${xml(b.survey.project.job_number + ' ' + b.survey.project.name)}</name>` +
    marks.join('') +
    `</Document></kml>`
  )
}

export function surveyGeoJSON(b: SurveyBundle): string {
  const features: unknown[] = []
  for (const o of b.observations) {
    if (!o.gps) continue
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [o.gps.lon, o.gps.lat] },
      properties: {
        kind: o.kind, date: o.date, sci: o.taxon.sci, common: o.taxon.common,
        status: statusBadge(o.special_status), garmin: o.garmin_waypoint, notes: o.notes,
      },
    })
  }
  for (const a of b.areas) {
    if (!a.app_point) continue
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [a.app_point.lon, a.app_point.lat] },
      properties: { kind: 'area', area_type: a.area_type, community: a.community_name || a.label },
    })
  }
  for (const t of b.transects) {
    if (!t.start || !t.end) continue
    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [[t.start.lon, t.start.lat], [t.end.lon, t.end.lat]],
      },
      properties: { kind: 'transect', label: t.label },
    })
  }
  return JSON.stringify({ type: 'FeatureCollection', features })
}
