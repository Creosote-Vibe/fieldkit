// C1 field-data envelope + C2 payloads — the single source of truth for the
// typed store. data-contracts/*.md documents the same shapes for the QC and
// report-fill side of the harness spine. Field capture datum is always WGS84;
// GIS deliverables re-project to NAD83 downstream.

export const SCHEMA_VERSION = 'fd-v1'

export type Datum = 'WGS84' | 'NAD83'

export interface GpsFix {
  lat: number
  lon: number
  accuracy_m: number | null // reported horizontal accuracy, metres
  datum: Datum
  captured_at: string // ISO 8601
  source: 'phone' | 'manual'
}

// Precise features link to the survey-grade Garmin point by waypoint name.
export type GarminWaypoint = string

// ---- survey session (one per visit set) ----
export interface Surveyor {
  name: string
  role: string
}

export interface Survey {
  id: string
  schema: typeof SCHEMA_VERSION
  project: { job_number: string; name: string }
  surveyors: Surveyor[]
  dates: string[] // supports multiple timed visits
  weather: string
  datum: Datum
  reference_sites: string[]
  county: string | null // CA county for location-based species ranking
  recorder: string
  created_at: string
  updated_at: string
  exported_at: string | null // null => not yet backed up off-device
  notes: string
}

// ---- C2: vegetation community / mapped area (module 1) ----
export type Disturbance = 'low' | 'moderate' | 'high'

// An area is either a named vegetation community/alliance or a land-cover class
// (developed, disturbed, ornamental, agricultural). Both carry a species list.
export type AreaType = 'community' | 'landcover'

export interface AreaSpecies {
  id: string // stable entry id so photos + waypoints can link to this species
  taxon_id: string | null // resolved species id if matched, else null
  sci: string
  common: string
  provisional: boolean // field ID not yet reconciled to Jepson authority
  garmin_waypoint: GarminWaypoint | null // optional survey-grade point for this taxon
  gps: GpsFix | null // optional coarse phone stamp for this taxon
}

export interface Area {
  id: string
  survey_id: string
  area_type: AreaType // community (default) or land-cover class
  label: string
  community_name: string // community/alliance name, or land-cover label
  disturbance: Disturbance | null
  disturbance_note: string
  species: AreaSpecies[] // the nested floristic list for this community
  garmin_polygon_ref: GarminWaypoint | null
  app_point: GpsFix | null // coarse centroid
  created_at: string
  updated_at: string
}

// ---- C2: standalone observation point (module 1) ----
export type ObservationKind = 'special_status' | 'nest' | 'wildlife'

export interface SpecialStatus {
  crpr: string | null // CA Rare Plant Rank
  cesa: string | null // CA Endangered Species Act status
  fesa: string | null // Federal ESA status
  other: string | null
}

export interface Observation {
  id: string
  survey_id: string
  kind: ObservationKind
  date: string // YYYY-MM-DD, autofilled to the capture day (attributes multi-visit records)
  taxon: {
    taxon_id: string | null
    sci: string
    common: string
    provisional: boolean
  }
  special_status: SpecialStatus | null // auto-populated from species-DB flag
  estimated_number: string
  extent: string
  phenology: string
  gps: GpsFix | null // coarse phone stamp (backup)
  garmin_waypoint: GarminWaypoint | null // authoritative precise location
  area_id: string | null // deprecated (R12): spatial association is via the GPS point
  notes: string
  created_at: string
  updated_at: string
}

// ---- C2a: point-intercept transect (module 2) ----
export type Stratum = 'S' | 'H' | 'T' | 'N'
export type GroundCode = 'S' | 'L' | 'EL' | 'R' | 'BR' | 'M' | 'LC'

export interface TransectHit {
  sci: string
  stratum: Stratum
  nonnative: boolean
  dead: boolean
}

// The roster of species offered for tapping at each mark on a transect.
export interface TransectSpecies {
  sci: string
  common: string
  stratum: Stratum
  nonnative: boolean
}

export interface TransectPoint {
  index: number // mark number along the tape
  distance_m: number
  hits: TransectHit[]
  ground: GroundCode | ''
}

export interface Transect {
  id: string
  survey_id: string
  label: string // T1, T2...
  recorder: string
  location: string
  length_m: number
  interval_m: number
  start: GpsFix | null
  end: GpsFix | null
  focal_sci: string // species whose live relative cover is tracked
  species: TransectSpecies[] // roster tapped at each mark
  points: TransectPoint[]
  created_at: string
  updated_at: string
}

// ---- photos ----
export type PhotoKind =
  | 'boundary_corner'
  | 'significant'
  | 'special_status'
  | 'nest'
  | 'habitat'
  | 'species'
  | 'other'

export interface PhotoMeta {
  id: string
  survey_id: string
  blob_key: string // key into the photoBlobs store
  filename: string
  kind: PhotoKind
  caption: string
  gps: GpsFix | null
  captured_at: string
  observation_id?: string // links to a parent record (or survey-level if none)
  area_id?: string
  area_species_id?: string // links to a specific AreaSpecies entry (R7)
  width: number
  height: number
  bytes: number
}

// ---- seeded species DB (read-mostly in the app) ----
export interface Taxon {
  id: string
  sci_name: string
  common_name: string
  family: string
  usda_symbol: string | null
  alpha_code: string | null
  iconic_group: string // Plantae, Aves, Mammalia, Reptilia, Amphibia, ...
  special_status: SpecialStatus | null
}
