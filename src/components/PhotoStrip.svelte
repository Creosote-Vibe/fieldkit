<script lang="ts">
  import { db } from '../lib/db'
  import { addPhoto, deletePhoto } from '../lib/photos'
  import type { PhotoMeta, PhotoKind, GpsFix } from '../lib/types'

  let {
    surveyId,
    observationId = undefined,
    areaId = undefined,
    speciesId = undefined,
    defaultKind = 'other' as PhotoKind,
    gps = null,
    onchange = undefined,
  }: {
    surveyId: string
    observationId?: string
    areaId?: string
    speciesId?: string // links photos to a specific AreaSpecies entry (R7)
    defaultKind?: PhotoKind
    gps?: GpsFix | null
    onchange?: () => void
  } = $props()

  let photos = $state<PhotoMeta[]>([])
  let urls = $state<Record<string, string>>({})
  let busy = $state(false)

  async function load() {
    const all = speciesId
      ? await db.photos.where('area_species_id').equals(speciesId).toArray()
      : observationId
        ? await db.photos.where('observation_id').equals(observationId).toArray()
        : areaId
          ? await db.photos.where('area_id').equals(areaId).toArray()
          : []
    // revoke stale urls, build fresh
    for (const u of Object.values(urls)) URL.revokeObjectURL(u)
    const next: Record<string, string> = {}
    for (const p of all) {
      const rec = await db.photoBlobs.get(p.blob_key)
      if (rec) next[p.id] = URL.createObjectURL(rec.blob)
    }
    urls = next
    photos = all
  }

  $effect(() => {
    void load()
    return () => {
      for (const u of Object.values(urls)) URL.revokeObjectURL(u)
    }
  })

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return
    busy = true
    try {
      for (const file of Array.from(files)) {
        await addPhoto({
          survey_id: surveyId,
          file,
          kind: defaultKind,
          gps,
          observation_id: observationId,
          area_id: areaId,
          area_species_id: speciesId,
        })
      }
      await load()
      onchange?.()
    } finally {
      busy = false
    }
  }

  async function setCaption(p: PhotoMeta, caption: string) {
    await db.photos.update(p.id, { caption })
  }
  async function remove(p: PhotoMeta) {
    await deletePhoto(p)
    await load()
    onchange?.()
  }
</script>

<span class="fieldlabel">Photos ({photos.length})</span>
<div class="actions">
  <label class="mini" style="display:inline-flex;align-items:center;padding:10px 14px;border:1px solid var(--line-strong);border-radius:11px;cursor:pointer;min-height:48px">
    {busy ? 'saving…' : '+ add photo'}
    <input
      type="file"
      accept="image/*"
      capture="environment"
      multiple
      style="display:none"
      onchange={(e) => onFiles(e.currentTarget.files)}
    />
  </label>
</div>
{#if photos.length}
  <div class="thumbs">
    {#each photos as p (p.id)}
      <div class="thumb">
        {#if urls[p.id]}<img src={urls[p.id]} alt={p.caption || 'photo'} />{/if}
        <input
          type="text"
          placeholder="caption"
          value={p.caption}
          onchange={(e) => setCaption(p, e.currentTarget.value)}
        />
        <button type="button" class="mini ghost danger" style="width:100%;margin-top:3px" onclick={() => remove(p)}>
          remove
        </button>
      </div>
    {/each}
  </div>
{/if}
