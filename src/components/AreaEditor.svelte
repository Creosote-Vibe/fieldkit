<script lang="ts">
  import { onMount } from 'svelte'
  import type { Area, AreaType, Disturbance } from '../lib/types'
  import { persistArea, deleteArea, maybeAutoCounty } from '../lib/store.svelte'
  import { getFix } from '../lib/gps'
  import { uid } from '../lib/id'
  import { db } from '../lib/db'
  import { statusBadge } from '../lib/species'
  import SpeciesPicker from './SpeciesPicker.svelte'
  import PhotoStrip from './PhotoStrip.svelte'
  import type { SpeciesMatch } from '../lib/species'
  import { untrack } from 'svelte'

  let { area }: { area: Area } = $props()

  // a fresh, unnamed area opens expanded so the name can be typed immediately (R5).
  // untrack: deliberate initial-only read of the area prop (silences reactive-capture warning)
  let expanded = $state(untrack(() => !area.community_name))
  let spOpen = $state<string | null>(null) // which species row is expanded (R7)
  let nameEl = $state<HTMLInputElement | null>(null)
  let refreshTrigger = $state(0)
  let photoCounts = $state<Record<string, number>>({})
  let statusBadges = $state<Record<string, string>>({})

  const displayLabel = $derived(area.community_name || 'Unnamed community/area')

  onMount(() => {
    if (!area.community_name) nameEl?.focus()
  })

  // per-species photo counts for the collapsed-row 📷 indicator (R7)
  $effect(() => {
    const trigger = refreshTrigger
    const ids = area.species.map((s) => s.id)
    void (async () => {
      void trigger
      if (!ids.length) {
        photoCounts = {}
        return
      }
      const rows = await db.photos.where('area_species_id').anyOf(ids).toArray()
      const c: Record<string, number> = {}
      for (const p of rows) if (p.area_species_id) c[p.area_species_id] = (c[p.area_species_id] ?? 0) + 1
      photoCounts = c
    })()
  })

  // special-status badges for matched species, looked up from the seeded DB (R7)
  $effect(() => {
    const pairs = area.species
      .filter((s) => s.taxon_id)
      .map((s) => ({ id: s.id, tid: s.taxon_id as string }))
    void (async () => {
      if (!pairs.length) {
        statusBadges = {}
        return
      }
      const taxa = await db.taxa.bulkGet(pairs.map((p) => p.tid))
      const m: Record<string, string> = {}
      pairs.forEach((p, i) => {
        const b = statusBadge(taxa[i]?.special_status)
        if (b) m[p.id] = b
      })
      statusBadges = m
    })()
  })

  function save() {
    void persistArea(area)
  }
  function toggle() {
    expanded = !expanded
    if (!expanded) save() // belt-and-braces on collapse; fields already autosave
  }
  function setType(t: AreaType) {
    area.area_type = t
    save()
  }

  function addSpecies(m: SpeciesMatch) {
    if (!m.sci.trim()) return
    if (area.species.some((s) => s.sci.toLowerCase() === m.sci.toLowerCase())) return
    area.species = [
      ...area.species,
      {
        id: uid(),
        sci: m.sci,
        common: m.common,
        taxon_id: m.taxon_id,
        provisional: m.source === 'free' || m.taxon_id == null,
        garmin_waypoint: null,
        gps: null,
      },
    ]
    save()
  }
  function removeSpecies(id: string) {
    area.species = area.species.filter((s) => s.id !== id)
    if (spOpen === id) spOpen = null
    save()
  }
  function toggleSp(id: string) {
    spOpen = spOpen === id ? null : id
  }

  async function tagSpeciesGps(id: string) {
    const sp = area.species.find((s) => s.id === id)
    if (!sp) return
    try {
      sp.gps = await getFix()
      save()
      maybeAutoCounty(sp.gps)
    } catch {
      /* ignore */
    }
  }
  async function tagCentroid() {
    try {
      area.app_point = await getFix()
      save()
      maybeAutoCounty(area.app_point)
    } catch {
      /* ignore */
    }
  }
</script>

<div class="card community">
  <div class="sprowtop">
    <button type="button" class="cardhead" onclick={toggle}>
      <span class="chev">{expanded ? '▾' : '▸'}</span>
      <span class="headmain">
        <span style="font-weight:700">{displayLabel}</span>
        <span class="tag slate" style="margin-left:6px">{area.area_type === 'landcover' ? 'land cover' : 'community'}</span>
        {#if area.disturbance}<span class="tag prov">{area.disturbance}</span>{/if}
      </span>
      <span class="datum" style="font-size:12px">
        {area.species.length} spp{area.garmin_polygon_ref ? ' · 📍' : ''}
      </span>
    </button>
  </div>

  {#if expanded}
    <div class="segmented" role="group" aria-label="Area type">
      <button type="button" class={area.area_type === 'community' ? 'on' : ''} onclick={() => setType('community')}>Community</button>
      <button type="button" class={area.area_type === 'landcover' ? 'on' : ''} onclick={() => setType('landcover')}>Land cover</button>
    </div>

    {#if area.area_type === 'community'}
      <label for="area-name-{area.id}">Community / alliance name (MCV reference, Holland fallback)</label>
      <input
        id="area-name-{area.id}"
        bind:this={nameEl}
        type="text"
        value={area.community_name}
        placeholder="e.g. Artemisia californica Shrubland Alliance"
        onchange={(e) => { area.community_name = e.currentTarget.value; save() }}
      />
      <p class="muted">Free-typed until the offline community list ships.</p>
    {:else}
      <label for="area-name-{area.id}">Land-cover type</label>
      <input
        id="area-name-{area.id}"
        bind:this={nameEl}
        type="text"
        value={area.community_name}
        placeholder="e.g. developed, disturbed, ornamental, agricultural"
        onchange={(e) => { area.community_name = e.currentTarget.value; save() }}
      />
    {/if}

    <label for="area-poly-{area.id}">Garmin polygon ref</label>
    <input
      id="area-poly-{area.id}"
      type="text"
      value={area.garmin_polygon_ref ?? ''}
      placeholder="polygon / track name on the Garmin"
      onchange={(e) => { area.garmin_polygon_ref = e.currentTarget.value || null; save() }}
    />

    <div class="inline">
      <div>
        <label for="area-dist-{area.id}">Disturbance</label>
        <select
          id="area-dist-{area.id}"
          value={area.disturbance ?? ''}
          onchange={(e) => {
            area.disturbance = (e.currentTarget.value || null) as Disturbance | null
            save()
          }}
        >
          <option value="">—</option>
          <option value="low">low</option>
          <option value="moderate">moderate</option>
          <option value="high">high</option>
        </select>
      </div>
      <div>
        <label for="area-distnote-{area.id}">Disturbance note</label>
        <input
          id="area-distnote-{area.id}"
          type="text"
          value={area.disturbance_note}
          onchange={(e) => { area.disturbance_note = e.currentTarget.value; save() }}
        />
      </div>
    </div>

    <div class="row" style="margin-top:10px">
      <span class="k">centroid</span>
      <span class="datum gps">{area.app_point ? `${area.app_point.lat.toFixed(5)}, ${area.app_point.lon.toFixed(5)}` : '—'}</span>
    </div>
    <div class="actions">
      <button type="button" class="mini" onclick={tagCentroid}>{area.app_point ? 'update centroid GPS' : 'tag centroid GPS'}</button>
      {#if area.app_point}<button type="button" class="mini ghost" onclick={() => { area.app_point = null; save() }}>clear</button>{/if}
    </div>

    <div class="band">Area photos</div>
    <PhotoStrip surveyId={area.survey_id} areaId={area.id} defaultKind="habitat" gps={area.app_point} />

    <div class="band">Species ({area.species.length})</div>
    <div class="splist">
      {#each area.species as sp (sp.id)}
        <div class="sprow2">
          <div class="sprowtop">
            <button type="button" class="sprowhead" onclick={() => toggleSp(sp.id)}>
              <span class="chev">{spOpen === sp.id ? '▾' : '▸'}</span>
              <span class="nm"><span class="sci">{sp.sci}</span>{#if sp.common}<span class="cn"> · {sp.common}</span>{/if}</span>
              {#if statusBadges[sp.id]}<span class="tag status">{statusBadges[sp.id]}</span>{/if}
              {#if sp.provisional}<span class="tag prov">prov</span>{/if}
              {#if photoCounts[sp.id]}<span class="ind">📷 {photoCounts[sp.id]}</span>{/if}
              {#if sp.garmin_waypoint || sp.gps}<span class="ind">📍</span>{/if}
            </button>
            <button type="button" class="mini ghost" aria-label="remove species" onclick={() => removeSpecies(sp.id)}>✕</button>
          </div>
          {#if spOpen === sp.id}
            <div class="spdetail">
              <label for="sp-wpt-{sp.id}">Garmin waypoint</label>
              <input id="sp-wpt-{sp.id}" type="text" value={sp.garmin_waypoint ?? ''} placeholder="waypoint name on the Garmin"
                onchange={(e) => { sp.garmin_waypoint = e.currentTarget.value || null; save() }} />
              <div class="row" style="margin-top:6px">
                <span class="k">GPS</span>
                <span class="datum gps">{sp.gps ? `${sp.gps.lat.toFixed(5)}, ${sp.gps.lon.toFixed(5)}` : '—'}</span>
              </div>
              <div class="actions">
                <button type="button" class="mini" onclick={() => tagSpeciesGps(sp.id)}>{sp.gps ? 'update GPS' : 'tag GPS'}</button>
                {#if sp.gps}<button type="button" class="mini ghost" onclick={() => { sp.gps = null; save() }}>clear</button>{/if}
              </div>
              <PhotoStrip surveyId={area.survey_id} speciesId={sp.id} defaultKind="species" gps={sp.gps} onchange={() => refreshTrigger++} />
            </div>
          {/if}
        </div>
      {:else}
        <p class="muted">No species yet. Add every taxon observed in this {area.area_type === 'landcover' ? 'area' : 'community'}.</p>
      {/each}
    </div>
    <div style="margin-top:8px">
      <SpeciesPicker kind="plant" clearOnPick placeholder="add a species (Enter to add, box clears for the next)" onpick={addSpecies} />
    </div>

    <div class="cardfoot">
      <button type="button" class="mini ghost danger" onclick={() => deleteArea(area)}>delete {area.area_type === 'landcover' ? 'area' : 'community'}</button>
      <button type="button" class="mini" onclick={() => { save(); expanded = false }}>Done</button>
    </div>
  {/if}
</div>
