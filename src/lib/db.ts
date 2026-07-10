import Dexie, { type Table } from 'dexie'
import { uid } from './id'
import type {
  Survey,
  Area,
  Observation,
  Transect,
  PhotoMeta,
  Taxon,
} from './types'

// Photo binary lives in its own store keyed by blob_key so metadata queries stay light.
export interface PhotoBlob {
  key: string
  blob: Blob
}

// Seeded veg-community picker (from CDFW Natural Community List).
export interface VegCommunity {
  id: string
  name: string
  kind: 'alliance' | 'association' | 'special_stand'
  s_rank: string | null
  g_rank: string | null
}

// Seeded per-county species ranking (from GBIF occurrence counts): the taxon_ids
// most-observed in that county, in rank order. One row per county.
export interface CountyRank {
  county: string
  taxon_ids: string[]
}

export class FieldkitDB extends Dexie {
  surveys!: Table<Survey, string>
  areas!: Table<Area, string>
  observations!: Table<Observation, string>
  transects!: Table<Transect, string>
  photos!: Table<PhotoMeta, string>
  photoBlobs!: Table<PhotoBlob, string>
  taxa!: Table<Taxon, string>
  vegCommunities!: Table<VegCommunity, string>
  countyRanks!: Table<CountyRank, string>

  constructor() {
    super('elmt-fieldkit')
    this.version(1).stores({
      // captured data
      surveys: 'id, updated_at, exported_at',
      areas: 'id, survey_id',
      observations: 'id, survey_id, area_id, kind',
      transects: 'id, survey_id',
      photos: 'id, survey_id, observation_id, area_id',
      photoBlobs: 'key',
      // seeded species DB (read-mostly)
      taxa: 'id, sci_name, common_name, alpha_code, usda_symbol, iconic_group',
      vegCommunities: 'id, name, kind',
      countyRanks: 'county',
    })

    // v2 (v1.1 UX): index photos by area_species_id (per-species media), and
    // backfill the nested-payload fields Dexie won't touch on its own — so early
    // testers' data survives instead of rendering with duplicate/undefined keys.
    this.version(2)
      .stores({
        photos: 'id, survey_id, observation_id, area_id, area_species_id',
      })
      .upgrade(async (tx) => {
        await tx
          .table('areas')
          .toCollection()
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .modify((a: any) => {
            if (!a.area_type) a.area_type = 'community'
            if (Array.isArray(a.species)) {
              for (const sp of a.species) {
                if (!sp.id) sp.id = uid()
                if (sp.garmin_waypoint === undefined) sp.garmin_waypoint = null
                if (sp.gps === undefined) sp.gps = null
              }
            }
          })
        await tx
          .table('observations')
          .toCollection()
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .modify((o: any) => {
            if (!o.date) o.date = String(o.created_at ?? '').slice(0, 10)
            // 'general' kind was removed (R14); keep the record, make it editable
            if (o.kind === 'general') o.kind = 'special_status'
          })
      })
  }
}

export const db = new FieldkitDB()

/** Surveys not yet exported off-device (a record is "unsafe until exported"). */
export function countUnexported(): Promise<number> {
  return db.surveys.filter((s) => !s.exported_at).count()
}
