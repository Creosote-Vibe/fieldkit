<script lang="ts">
  import type { Area, Disturbance } from '../lib/types'
  import { persistArea, deleteArea, maybeAutoCounty } from '../lib/store.svelte'
  import { getFix } from '../lib/gps'
  import SpeciesPicker from './SpeciesPicker.svelte'
  import PhotoStrip from './PhotoStrip.svelte'
  import type { SpeciesMatch } from '../lib/species'

  let { area }: { area: Area } = $props()

  let expanded = $state(false)

  function save() {
    void persistArea(area)
  }

  function addSpecies(m: SpeciesMatch) {
    if (!m.sci.trim()) return
    if (area.species.some((s) => s.sci.toLowerCase() === m.sci.toLowerCase())) return
    area.species = [
      ...area.species,
      {
        sci: m.sci,
        common: m.common,
        taxon_id: m.taxon_id,
        provisional: m.source === 'free' || m.taxon_id == null,
      },
    ]
    save()
  }
  function removeSpecies(sci: string) {
    area.species = area.species.filter((s) => s.sci !== sci)
    save()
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
  <div class="row" style="border:0;padding-bottom:0">
    <input
      type="text"
      value={area.label}
      style="font-weight:700;border:0;background:transparent;padding:4px 0"
      oninput={(e) => (area.label = e.currentTarget.value)}
      onchange={save}
    />
    <button type="button" class="mini ghost" onclick={() => (expanded = !expanded)}>
      {expanded ? 'done' : 'edit'}
    </button>
  </div>

  {#if area.community_name}
    <p class="muted" style="margin:2px 0 0"><span class="sci">{area.community_name}</span>
      {#if area.disturbance}· <span class="tag prov">{area.disturbance} disturbance</span>{/if}
    </p>
  {/if}

  {#if expanded}
    <label>Community / alliance name (MCV reference, Holland fallback)</label>
    <input
      type="text"
      value={area.community_name}
      placeholder="e.g. Artemisia californica Shrubland Alliance"
      onchange={(e) => {
        area.community_name = e.currentTarget.value
        save()
      }}
    />
    <p class="muted">Free-typed until the offline community list ships.</p>

    <div class="inline">
      <div>
        <label>Disturbance</label>
        <select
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
        <label>Garmin polygon ref</label>
        <input
          type="text"
          value={area.garmin_polygon_ref ?? ''}
          placeholder="waypoint / track name"
          onchange={(e) => {
            area.garmin_polygon_ref = e.currentTarget.value || null
            save()
          }}
        />
      </div>
    </div>

    <label>Disturbance note</label>
    <input
      type="text"
      value={area.disturbance_note}
      onchange={(e) => {
        area.disturbance_note = e.currentTarget.value
        save()
      }}
    />

    <div class="row" style="margin-top:10px">
      <span class="k">centroid</span>
      <span class="datum gps">{area.app_point ? `${area.app_point.lat.toFixed(5)}, ${area.app_point.lon.toFixed(5)}` : '—'}</span>
    </div>
    <button type="button" class="mini" onclick={tagCentroid}>tag centroid GPS</button>

    <div class="band">Photos</div>
    <PhotoStrip surveyId={area.survey_id} areaId={area.id} defaultKind="habitat" gps={area.app_point} />

    <div style="margin-top:12px">
      <button type="button" class="mini ghost danger" onclick={() => deleteArea(area)}>
        delete community
      </button>
    </div>
  {/if}

  <div class="band">Species ({area.species.length})</div>
  <div class="splist">
    {#each area.species as sp (sp.sci)}
      <div class="sprow">
        <span class="nm"><span class="sci">{sp.sci}</span>
          {#if sp.common}<span class="cn"> · {sp.common}</span>{/if}
        </span>
        {#if sp.provisional}<span class="tag prov">prov</span>{/if}
        <button type="button" class="mini ghost" onclick={() => removeSpecies(sp.sci)}>✕</button>
      </div>
    {:else}
      <p class="muted">No species yet. Add every taxon observed in this community.</p>
    {/each}
  </div>
  <div style="margin-top:8px">
    <SpeciesPicker kind="plant" placeholder="add a species to this community" onpick={addSpecies} />
  </div>
</div>
