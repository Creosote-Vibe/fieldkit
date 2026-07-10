<script lang="ts">
  import type { Observation, ObservationKind, Area } from '../lib/types'
  import { persistObservation, deleteObservation, maybeAutoCounty } from '../lib/store.svelte'
  import SpeciesPicker from './SpeciesPicker.svelte'
  import GpsButton from './GpsButton.svelte'
  import PhotoStrip from './PhotoStrip.svelte'
  import type { SpeciesMatch } from '../lib/species'

  let { obs, areas }: { obs: Observation; areas: Area[] } = $props()

  let expanded = $state(!obs.taxon.sci)
  let speciesKind = $state<'plant' | 'animal'>(
    obs.kind === 'wildlife' || obs.kind === 'nest' ? 'animal' : 'plant',
  )

  const KIND_LABEL: Record<ObservationKind, string> = {
    special_status: 'Special-status',
    nest: 'Nest',
    wildlife: 'Wildlife',
    general: 'General',
  }

  function save() {
    void persistObservation(obs)
  }

  function setTaxon(m: SpeciesMatch) {
    obs.taxon = {
      sci: m.sci,
      common: m.common,
      taxon_id: m.taxon_id,
      provisional: m.source === 'free' || m.taxon_id == null,
    }
    // auto-flag special-status from the local DB match
    if (m.special_status && Object.values(m.special_status).some(Boolean)) {
      obs.special_status = { ...m.special_status }
      if (obs.kind === 'general') obs.kind = 'special_status'
    }
    save()
  }

  function ensureStatus() {
    if (!obs.special_status)
      obs.special_status = { crpr: null, cesa: null, fesa: null, other: null }
  }
</script>

<div class="card">
  <div class="row" style="border:0;padding-bottom:4px">
    <span>
      <span class="tag {obs.kind === 'special_status' ? 'status' : 'slate'}">{KIND_LABEL[obs.kind]}</span>
      {#if obs.taxon.sci}
        <span class="sci" style="font-weight:700;margin-left:6px">{obs.taxon.sci}</span>
        {#if obs.taxon.provisional}<span class="tag prov">prov</span>{/if}
      {:else}
        <span class="muted" style="margin-left:6px">unnamed</span>
      {/if}
    </span>
    <button type="button" class="mini ghost" onclick={() => (expanded = !expanded)}>
      {expanded ? 'done' : 'edit'}
    </button>
  </div>

  {#if obs.taxon.common && !expanded}
    <p class="muted" style="margin:0">{obs.taxon.common}</p>
  {/if}

  {#if expanded}
    <div class="inline">
      <div>
        <label>Type</label>
        <select
          value={obs.kind}
          onchange={(e) => {
            obs.kind = e.currentTarget.value as ObservationKind
            if (obs.kind === 'special_status') ensureStatus()
            save()
          }}
        >
          <option value="special_status">Special-status</option>
          <option value="nest">Nest</option>
          <option value="wildlife">Wildlife</option>
          <option value="general">General</option>
        </select>
      </div>
      <div>
        <label>Group</label>
        <select value={speciesKind} onchange={(e) => (speciesKind = e.currentTarget.value as 'plant' | 'animal')}>
          <option value="plant">plant</option>
          <option value="animal">animal</option>
        </select>
      </div>
    </div>

    <label>Species</label>
    <SpeciesPicker sci={obs.taxon.sci} common={obs.taxon.common} kind={speciesKind} onpick={setTaxon} />

    {#if obs.kind === 'special_status'}
      <div class="band">Status</div>
      <div class="inline">
        <div>
          <label>CRPR</label>
          <input type="text" value={obs.special_status?.crpr ?? ''} placeholder="e.g. 1B.1"
            onchange={(e) => { ensureStatus(); obs.special_status!.crpr = e.currentTarget.value || null; save() }} />
        </div>
        <div>
          <label>CESA</label>
          <input type="text" value={obs.special_status?.cesa ?? ''} placeholder="e.g. SE"
            onchange={(e) => { ensureStatus(); obs.special_status!.cesa = e.currentTarget.value || null; save() }} />
        </div>
        <div>
          <label>FESA</label>
          <input type="text" value={obs.special_status?.fesa ?? ''} placeholder="e.g. FT"
            onchange={(e) => { ensureStatus(); obs.special_status!.fesa = e.currentTarget.value || null; save() }} />
        </div>
      </div>
    {/if}

    <div class="inline">
      <div>
        <label>Estimated number</label>
        <input type="text" inputmode="numeric" value={obs.estimated_number}
          onchange={(e) => { obs.estimated_number = e.currentTarget.value; save() }} />
      </div>
      <div>
        <label>Extent / area</label>
        <input type="text" value={obs.extent}
          onchange={(e) => { obs.extent = e.currentTarget.value; save() }} />
      </div>
    </div>

    <label>Phenology</label>
    <input type="text" value={obs.phenology} placeholder="flowering / fruiting / vegetative"
      onchange={(e) => { obs.phenology = e.currentTarget.value; save() }} />

    <div class="band">Location</div>
    <GpsButton fix={obs.gps} onfix={(f) => { obs.gps = f; save(); maybeAutoCounty(f) }} onclear={() => { obs.gps = null; save() }} />
    <label>Garmin waypoint (survey-grade point)</label>
    <input type="text" value={obs.garmin_waypoint ?? ''} placeholder="waypoint name on the Garmin"
      onchange={(e) => { obs.garmin_waypoint = e.currentTarget.value || null; save() }} />

    <label>In community</label>
    <select value={obs.area_id ?? ''} onchange={(e) => { obs.area_id = e.currentTarget.value || null; save() }}>
      <option value="">— none —</option>
      {#each areas as a (a.id)}<option value={a.id}>{a.label}</option>{/each}
    </select>

    <label>Notes</label>
    <textarea value={obs.notes} onchange={(e) => { obs.notes = e.currentTarget.value; save() }}></textarea>

    <div class="band">Photos</div>
    <PhotoStrip surveyId={obs.survey_id} observationId={obs.id}
      defaultKind={obs.kind === 'special_status' ? 'special_status' : obs.kind === 'nest' ? 'nest' : 'other'}
      gps={obs.gps} />

    <div style="margin-top:12px">
      <button type="button" class="mini ghost danger" onclick={() => deleteObservation(obs)}>delete observation</button>
    </div>
  {/if}
</div>
