import { db, countUnexported } from './db'
import { uid, nowISO, today } from './id'
import { countyAt, countyRankIndex, countyNames } from './county'
import { getFix } from './gps'
import type { Survey, Area, Observation, ObservationKind, GpsFix, Transect } from './types'
import { SCHEMA_VERSION } from './types'

// Central reactive store. Exported object is deep-proxied by $state, so nested
// mutations in components are reactive; persist*() writes the change to IndexedDB.
export const store = $state({
  ready: false,
  counties: [] as string[], // 58 CA county names for the dropdowns; filled once countyRanks is seeded
  surveys: [] as Survey[],
  currentId: null as string | null,
  areas: [] as Area[],
  observations: [] as Observation[],
  transects: [] as Transect[],
  unexported: 0,
  county: null as string | null, // current survey's county (drives ranking)
  rankIndex: new Map<string, number>(), // taxon_id -> rank in the current county
})

export function currentSurvey(): Survey | null {
  return store.surveys.find((s) => s.id === store.currentId) ?? null
}

export async function loadSurveys(): Promise<void> {
  store.surveys = await db.surveys.orderBy('updated_at').reverse().toArray()
  store.unexported = await countUnexported()
  store.ready = true
}

export async function openSurvey(id: string): Promise<void> {
  store.currentId = id
  store.areas = await db.areas.where('survey_id').equals(id).toArray()
  store.observations = await db.observations
    .where('survey_id')
    .equals(id)
    .toArray()
  store.transects = await db.transects.where('survey_id').equals(id).toArray()
  await applyCounty(currentSurvey()?.county ?? null)
}

export function closeSurvey(): void {
  store.currentId = null
  store.areas = []
  store.observations = []
  store.transects = []
  store.county = null
  store.rankIndex = new Map()
}

async function applyCounty(county: string | null): Promise<void> {
  store.county = county
  store.rankIndex = county ? await countyRankIndex(county) : new Map()
}

/** Set the current survey's county explicitly and load its ranking. */
export async function setCounty(county: string | null): Promise<void> {
  const s = currentSurvey()
  if (s) {
    s.county = county
    await persistSurvey(s)
  }
  await applyCounty(county)
}

/** Auto-detect the county from a GPS fix if none is set yet. Never throws —
 *  a county-detection failure must not interrupt capture. */
export async function maybeAutoCounty(fix: GpsFix | null): Promise<void> {
  if (!fix || store.county) return
  try {
    const name = await countyAt(fix.lat, fix.lon)
    if (name) await setCounty(name)
  } catch (e) {
    console.error('maybeAutoCounty failed:', e)
  }
}

/** Take a GPS fix and resolve it to a CA county name. Shared by the "detect
 *  from GPS" controls at survey creation (no current survey yet) and in
 *  SurveyMeta. Returns null if no CA county matches. Throws on GPS failure. */
export async function detectCountyNow(): Promise<string | null> {
  const f = await getFix()
  return countyAt(f.lat, f.lon)
}

/** Populate the reactive county-name list for the dropdowns. Called after the
 *  species DB seeds, so the options exist before a user opens the survey form. */
export async function refreshCountyNames(): Promise<void> {
  store.counties = await countyNames()
}

export async function createSurvey(init: {
  job_number: string
  name: string
  recorder: string
  county?: string | null
  date?: string
}): Promise<Survey> {
  const ts = nowISO()
  const survey: Survey = {
    id: uid(),
    schema: SCHEMA_VERSION,
    project: { job_number: init.job_number, name: init.name },
    surveyors: init.recorder ? [{ name: init.recorder, role: 'surveyor' }] : [],
    dates: [init.date || today()],
    weather: '',
    datum: 'WGS84',
    reference_sites: [],
    county: init.county ?? null,
    recorder: init.recorder,
    created_at: ts,
    updated_at: ts,
    exported_at: null,
    notes: '',
  }
  await db.surveys.put(survey)
  await loadSurveys()
  return survey
}

export async function persistSurvey(s: Survey): Promise<void> {
  s.updated_at = nowISO()
  s.exported_at = null // any edit invalidates a prior export
  await db.surveys.put($state.snapshot(s))
  store.unexported = await countUnexported()
}

export async function deleteSurvey(id: string): Promise<void> {
  await db.transaction(
    'rw',
    [db.surveys, db.areas, db.observations, db.transects, db.photos, db.photoBlobs],
    async () => {
      const photos = await db.photos.where('survey_id').equals(id).toArray()
      await db.photoBlobs.bulkDelete(photos.map((p) => p.blob_key))
      await db.photos.where('survey_id').equals(id).delete()
      await db.areas.where('survey_id').equals(id).delete()
      await db.observations.where('survey_id').equals(id).delete()
      await db.transects.where('survey_id').equals(id).delete()
      await db.surveys.delete(id)
    },
  )
  if (store.currentId === id) closeSurvey()
  await loadSurveys()
}

// ---- areas / vegetation communities ----
export async function addArea(survey_id: string): Promise<Area> {
  const ts = nowISO()
  const area: Area = {
    id: uid(),
    survey_id,
    area_type: 'community',
    label: '', // no auto-numbering (R5); label derives from community_name
    community_name: '',
    disturbance: null,
    disturbance_note: '',
    species: [],
    garmin_polygon_ref: null,
    app_point: null,
    created_at: ts,
    updated_at: ts,
  }
  await db.areas.put(area)
  store.areas = [...store.areas, area]
  await touchSurvey(survey_id)
  return area
}

export async function persistArea(a: Area): Promise<void> {
  a.updated_at = nowISO()
  await db.areas.put($state.snapshot(a))
  await touchSurvey(a.survey_id)
}

export async function deleteArea(a: Area): Promise<void> {
  await db.areas.delete(a.id)
  store.areas = store.areas.filter((x) => x.id !== a.id)
  // detach observations that referenced it
  for (const o of store.observations.filter((o) => o.area_id === a.id)) {
    o.area_id = null
    await db.observations.put($state.snapshot(o))
  }
  await touchSurvey(a.survey_id)
}

// ---- observations ----
export async function addObservation(
  survey_id: string,
  kind: ObservationKind,
): Promise<Observation> {
  const ts = nowISO()
  const d = today()
  const obs: Observation = {
    id: uid(),
    survey_id,
    kind,
    date: d, // autofill to the capture day (R16); editable per record
    taxon: { taxon_id: null, sci: '', common: '', provisional: true },
    special_status: null,
    estimated_number: '',
    extent: '',
    phenology: '',
    gps: null,
    garmin_waypoint: null,
    area_id: null,
    notes: '',
    created_at: ts,
    updated_at: ts,
  }
  await db.observations.put(obs)
  store.observations = [...store.observations, obs]
  await ensureSurveyDate(survey_id, d)
  await touchSurvey(survey_id)
  return obs
}

export async function persistObservation(o: Observation): Promise<void> {
  o.updated_at = nowISO()
  await db.observations.put($state.snapshot(o))
  await ensureSurveyDate(o.survey_id, o.date)
  await touchSurvey(o.survey_id)
}

/** Keep the survey's visit-date list complete: add an observation's date if it
 *  isn't already listed, so multi-visit surveys stay attributable (R16). */
export async function ensureSurveyDate(
  survey_id: string,
  date: string,
): Promise<void> {
  if (!date) return
  const s = store.surveys.find((x) => x.id === survey_id)
  if (!s || s.dates.includes(date)) return
  s.dates = [...s.dates, date].sort()
  await db.surveys.put($state.snapshot(s))
}

export async function deleteObservation(o: Observation): Promise<void> {
  await db.observations.delete(o.id)
  store.observations = store.observations.filter((x) => x.id !== o.id)
  await touchSurvey(o.survey_id)
}

// ---- transects (point-intercept) ----
export async function addTransect(survey_id: string): Promise<Transect> {
  const ts = nowISO()
  const t: Transect = {
    id: uid(),
    survey_id,
    label: `T${store.transects.length + 1}`,
    recorder: currentSurvey()?.recorder ?? '',
    location: '',
    length_m: 50,
    interval_m: 0.5,
    start: null,
    end: null,
    focal_sci: '',
    species: [],
    points: [],
    created_at: ts,
    updated_at: ts,
  }
  await db.transects.put(t)
  store.transects = [...store.transects, t]
  await touchSurvey(survey_id)
  return t
}

export async function persistTransect(t: Transect): Promise<void> {
  t.updated_at = nowISO()
  await db.transects.put($state.snapshot(t))
  await touchSurvey(t.survey_id)
}

export async function deleteTransect(t: Transect): Promise<void> {
  await db.transects.delete(t.id)
  store.transects = store.transects.filter((x) => x.id !== t.id)
  await touchSurvey(t.survey_id)
}

// Bump the parent survey's updated_at and mark it unexported on any child change.
async function touchSurvey(survey_id: string): Promise<void> {
  const s = store.surveys.find((x) => x.id === survey_id)
  if (s) {
    s.updated_at = nowISO()
    s.exported_at = null
    await db.surveys.put($state.snapshot(s))
    store.unexported = await countUnexported()
  }
}
