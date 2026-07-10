import { db } from './db'
import { uid, nowISO } from './id'
import type { PhotoMeta, PhotoKind, GpsFix } from './types'

const MAX_EDGE = 1600
const QUALITY = 0.72

// Downscale + re-encode to JPEG before storing. Photo EXIF GPS is unreliable
// (stripped by the web layer on some devices), so we never read it — location is
// attached as a separate field by the caller.
export async function downscale(
  file: Blob,
): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas not available')
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close?.()
  const blob = await new Promise<Blob>((res, rej) =>
    canvas.toBlob(
      (b) => (b ? res(b) : rej(new Error('Image encode failed'))),
      'image/jpeg',
      QUALITY,
    ),
  )
  return { blob, width, height }
}

export async function addPhoto(params: {
  survey_id: string
  file: Blob
  kind: PhotoKind
  caption?: string
  gps?: GpsFix | null
  observation_id?: string
  area_id?: string
  area_species_id?: string
}): Promise<PhotoMeta> {
  const { blob, width, height } = await downscale(params.file)
  const id = uid()
  const blob_key = 'ph_' + id
  // Blob first: if metadata write fails we can reconcile, but never orphan a caption.
  await db.photoBlobs.put({ key: blob_key, blob })
  const meta: PhotoMeta = {
    id,
    survey_id: params.survey_id,
    blob_key,
    filename: `${params.kind}_${id.slice(0, 8)}.jpg`,
    kind: params.kind,
    caption: params.caption ?? '',
    // clone: params.gps may be a reactive proxy, which is not structured-cloneable
    gps: params.gps ? { ...params.gps } : null,
    captured_at: nowISO(),
    observation_id: params.observation_id,
    area_id: params.area_id,
    area_species_id: params.area_species_id,
    width,
    height,
    bytes: blob.size,
  }
  await db.photos.put(meta)
  return meta
}

export async function photoURL(blob_key: string): Promise<string | null> {
  const rec = await db.photoBlobs.get(blob_key)
  return rec ? URL.createObjectURL(rec.blob) : null
}

export async function deletePhoto(p: PhotoMeta): Promise<void> {
  await db.photos.delete(p.id)
  await db.photoBlobs.delete(p.blob_key)
}
