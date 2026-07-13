<script lang="ts">
  import type { Observation, ObservationKind } from '../lib/types'
  import { persistObservation, deleteObservation, maybeAutoCounty } from '../lib/store.svelte'
  import { statusBadge } from '../lib/species'
  import SpeciesPicker from './SpeciesPicker.svelte'
  import GpsButton from './GpsButton.svelte'
  import PhotoStrip from './PhotoStrip.svelte'
  import type { SpeciesMatch } from '../lib/species'
  import { untrack } from 'svelte'

  let { obs }: { obs: Observation } = $props()

  // initial-only reads of the obs prop (deliberate — untrack silences the reactive-capture warning)
  let expanded = $state(untrack(() => !obs.taxon.sci))
  // last plant/animal choice for special-status (the only kind that offers it)
  let speciesKind = $state<'plant' | 'animal'>(untrack(() => (obs.kind === 'special_status' ? 'plant' : 'animal')))
  // nest/wildlife are always animal; only special-status honours the toggle (R10)
  const effectiveGroup = $derived<'plant' | 'animal'>(
    obs.kind === 'special_status' ? speciesKind : 'animal',
  )

  const KIND_LABEL: Record<ObservationKind, string> = {
    special_status: 'Special-status',
    nest: 'Nest',
    wildlife: 'Wildlife',
  }

  function save() {
    void persistObservation(obs)
  }
  function toggle() {
    expanded = !expanded
    if (!expanded) save() // belt-and-braces on collapse; fields already autosave
  }

  function setTaxon(m: SpeciesMatch) {
    obs.taxon = {
      sci: m.sci,
      common: m.common,
      taxon_id: m.taxon_id,
      provisional: m.source === 'free' || m.taxon_id == null,
    }
    // auto-flag special-status from the local DB match (read-only, R9)
    if (m.special_status && Object.values(m.special_status).some(Boolean)) {
      obs.special_status = { ...m.special_status }
    } else {
      obs.special_status = null
    }
    save()
  }
</script>

<div class="card">
  <button type="button" class="cardhead" onclick={toggle}>
    <span class="chev">{expanded ? '▾' : '▸'}</span>
    <span class="headmain">
      <span class="tag {obs.kind === 'special_status' ? 'status' : 'slate'}">{KIND_LABEL[obs.kind]}</span>
      {#if obs.taxon.sci}
        <span class="sci" style="font-weight:700;margin-left:6px">{obs.taxon.sci}</span>
        {#if obs.taxon.provisional}<span class="tag prov">prov</span>{/if}
      {:else}
        <span class="muted" style="margin-left:6px">unnamed</span>
      {/if}
    </span>
    <span class="datum" style="font-size:12px">{obs.date}</span>
  </button>

  {#if obs.taxon.common && !expanded}
    <p class="muted" style="margin:0">{obs.taxon.common}</p>
  {/if}

  {#if expanded}
    <div class="inline">
      <div>
        <label for="obs-kind-{obs.id}">Type</label>
        <select
          id="obs-kind-{obs.id}"
          value={obs.kind}
          onchange={(e) => {
            obs.kind = e.currentTarget.value as ObservationKind
            save()
          }}
        >
          <option value="special_status">Special-status</option>
          <option value="nest">Nest</option>
          <option value="wildlife">Wildlife</option>
        </select>
      </div>
      {#if obs.kind === 'special_status'}
        <div>
          <label for="obs-group-{obs.id}">Group</label>
          <select id="obs-group-{obs.id}" value={speciesKind} onchange={(e) => (speciesKind = e.currentTarget.value as 'plant' | 'animal')}>
            <option value="plant">plant</option>
            <option value="animal">animal</option>
          </select>
        </div>
      {/if}
      <div>
        <label for="obs-date-{obs.id}">Date</label>
        <input id="obs-date-{obs.id}" type="date" value={obs.date}
          onchange={(e) => { obs.date = e.currentTarget.value || obs.date; save() }} />
      </div>
    </div>

    <label for="obs-species-{obs.id}">Species</label>
    <SpeciesPicker sci={obs.taxon.sci} common={obs.taxon.common} kind={effectiveGroup} onpick={setTaxon} />

    {#if obs.kind === 'special_status'}
      <div class="band">Status</div>
      {#if statusBadge(obs.special_status)}
        <span class="tag status">{statusBadge(obs.special_status)}</span>
      {:else}
        <p class="muted" style="margin:2px 0 0">status: check desk review</p>
      {/if}
    {/if}

    <div class="inline">
      <div>
        <label for="obs-num-{obs.id}">Estimated number</label>
        <input id="obs-num-{obs.id}" type="text" inputmode="numeric" value={obs.estimated_number}
          onchange={(e) => { obs.estimated_number = e.currentTarget.value; save() }} />
      </div>
      <div>
        <label for="obs-extent-{obs.id}">Extent / area</label>
        <input id="obs-extent-{obs.id}" type="text" value={obs.extent}
          onchange={(e) => { obs.extent = e.currentTarget.value; save() }} />
      </div>
    </div>

    {#if effectiveGroup === 'plant'}
      <label for="obs-phen-{obs.id}">Phenology</label>
      <input id="obs-phen-{obs.id}" type="text" value={obs.phenology} placeholder="flowering / fruiting / vegetative"
        onchange={(e) => { obs.phenology = e.currentTarget.value; save() }} />
    {/if}

    <div class="band">Location</div>
    <GpsButton fix={obs.gps} onfix={(f) => { obs.gps = f; save(); maybeAutoCounty(f) }} onclear={() => { obs.gps = null; save() }} />
    <label for="obs-wpt-{obs.id}">Garmin waypoint (survey-grade point)</label>
    <input id="obs-wpt-{obs.id}" type="text" value={obs.garmin_waypoint ?? ''} placeholder="waypoint name on the Garmin"
      onchange={(e) => { obs.garmin_waypoint = e.currentTarget.value || null; save() }} />

    <label for="obs-notes-{obs.id}">Notes</label>
    <textarea id="obs-notes-{obs.id}" value={obs.notes} onchange={(e) => { obs.notes = e.currentTarget.value; save() }}></textarea>

    <div class="band">Photos</div>
    <PhotoStrip surveyId={obs.survey_id} observationId={obs.id}
      defaultKind={obs.kind === 'special_status' ? 'special_status' : obs.kind === 'nest' ? 'nest' : 'other'}
      gps={obs.gps} />

    <div class="cardfoot">
      <button type="button" class="mini ghost danger" onclick={() => deleteObservation(obs)}>delete observation</button>
      <button type="button" class="mini" onclick={() => { save(); expanded = false }}>Done</button>
    </div>
  {/if}
</div>
