<script lang="ts">
  import { store, currentSurvey, addArea, addObservation, addTransect } from '../lib/store.svelte'
  import {
    buildBundle,
    observationsCSV,
    areaSpeciesCSV,
    transectCSV,
    exportBundle,
    download,
    markExported,
    slug,
  } from '../lib/export'
  import type { ObservationKind } from '../lib/types'
  import SurveyMeta from './SurveyMeta.svelte'
  import AreaEditor from './AreaEditor.svelte'
  import ObservationEditor from './ObservationEditor.svelte'
  import TransectEditor from './TransectEditor.svelte'

  let tab = $state<'communities' | 'observations' | 'transects' | 'export'>('communities')
  let exportMsg = $state('')
  let bundling = $state(false)

  async function shareBundle() {
    const s = survey
    if (!s) return
    bundling = true
    exportMsg = ''
    try {
      const { photos } = await exportBundle(s.id)
      exportMsg = `Bundle ready (CSV + KML + GeoJSON + ${photos} photo${photos === 1 ? '' : 's'}). Marked backed up.`
    } catch (e) {
      exportMsg = e instanceof Error ? e.message : 'Export failed'
    } finally {
      bundling = false
    }
  }

  const survey = $derived(currentSurvey())

  async function quickObs(kind: ObservationKind) {
    await addObservation(store.currentId!, kind)
  }

  async function doExport(kind: 'json' | 'obs' | 'species' | 'transect') {
    const s = survey
    if (!s) return
    const b = await buildBundle(s.id)
    const base = slug(`${s.project.job_number}_${s.project.name}`)
    if (kind === 'json') download(`${base}.json`, JSON.stringify(b, null, 2), 'application/json')
    if (kind === 'obs') download(`${base}_observations.csv`, observationsCSV(b), 'text/csv')
    if (kind === 'species') download(`${base}_community_species.csv`, areaSpeciesCSV(b), 'text/csv')
    if (kind === 'transect') download(`${base}_transects.csv`, transectCSV(b), 'text/csv')
    await markExported(s.id)
    exportMsg = 'Exported. This survey is now marked backed up (until you edit it again).'
  }
</script>

{#if survey}
  <div class="wrap">
    <SurveyMeta {survey} />

    <div class="tabs">
      <button class={tab === 'communities' ? 'on' : ''} onclick={() => (tab = 'communities')}>
        Communities ({store.areas.length})
      </button>
      <button class={tab === 'observations' ? 'on' : ''} onclick={() => (tab = 'observations')}>
        Obs ({store.observations.length})
      </button>
      <button class={tab === 'transects' ? 'on' : ''} onclick={() => (tab = 'transects')}>
        Transects ({store.transects.length})
      </button>
      <button class={tab === 'export' ? 'on' : ''} onclick={() => (tab = 'export')}>Export</button>
    </div>

    {#if tab === 'communities'}
      {#each store.areas as area (area.id)}
        <AreaEditor {area} />
      {:else}
        <p class="empty">No communities yet. Add one to group species by vegetation community.</p>
      {/each}
      <button class="fab primary" onclick={() => addArea(store.currentId!)}>+ community</button>
    {/if}

    {#if tab === 'observations'}
      <div class="actions" style="margin-top:8px">
        <button class="mini" onclick={() => quickObs('special_status')}>+ Special-status</button>
        <button class="mini" onclick={() => quickObs('nest')}>+ Nest</button>
        <button class="mini" onclick={() => quickObs('wildlife')}>+ Wildlife</button>
        <button class="mini" onclick={() => quickObs('general')}>+ General</button>
      </div>
      {#each store.observations as obs (obs.id)}
        <ObservationEditor {obs} areas={store.areas} />
      {:else}
        <p class="empty">No observations yet. Use the buttons above to add one.</p>
      {/each}
    {/if}

    {#if tab === 'transects'}
      <div class="actions" style="margin-top:8px">
        <button class="mini" onclick={() => addTransect(store.currentId!)}>+ transect</button>
      </div>
      {#each store.transects as transect (transect.id)}
        <TransectEditor {transect} />
      {:else}
        <p class="empty">No transects yet. Add one for point-intercept sampling.</p>
      {/each}
    {/if}

    {#if tab === 'export'}
      <div class="card">
        <h2 style="font-size:14px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin:0 0 10px">Export this survey</h2>
        <p class="muted" style="margin-bottom:12px">
          Get data off the phone often. The bundle zips CSVs + KML + GeoJSON + photos and opens the
          share sheet (Files, email, cloud). Individual files download separately if you prefer.
        </p>
        <div class="actions">
          <button class="primary" onclick={shareBundle} disabled={bundling}>
            {bundling ? 'bundling…' : 'Export bundle (share)'}
          </button>
        </div>
        <div class="actions" style="margin-top:8px">
          <button class="mini" onclick={() => doExport('json')}>JSON</button>
          <button class="mini" onclick={() => doExport('obs')}>Observations CSV</button>
          <button class="mini" onclick={() => doExport('species')}>Community species CSV</button>
          <button class="mini" onclick={() => doExport('transect')}>Transects CSV</button>
        </div>
        {#if exportMsg}<p class="tag ok" style="margin-top:12px;display:inline-block">{exportMsg}</p>{/if}
      </div>
    {/if}
  </div>
{/if}
