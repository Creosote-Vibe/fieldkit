<script lang="ts">
  import { onMount } from 'svelte'
  import type { Survey } from '../lib/types'
  import { store, persistSurvey, setCounty } from '../lib/store.svelte'
  import { countyNames, countyAt } from '../lib/county'
  import { getFix } from '../lib/gps'

  let { survey }: { survey: Survey } = $props()
  let open = $state(false)
  let counties = $state<string[]>([])
  let detecting = $state(false)
  let detectErr = $state('')

  onMount(async () => {
    counties = await countyNames()
  })

  function save() {
    void persistSurvey(survey)
  }
  async function detect() {
    detecting = true
    detectErr = ''
    try {
      const f = await getFix()
      const name = await countyAt(f.lat, f.lon)
      if (name) await setCounty(name)
      else detectErr = 'No CA county matched this location'
    } catch (e) {
      detectErr = e instanceof Error ? e.message : 'GPS error'
    } finally {
      detecting = false
    }
  }
  const datesText = $derived(survey.dates.join(', '))
  const refsText = $derived(survey.reference_sites.join(', '))
</script>

<div class="card">
  <div class="row" style="border:0;padding:0">
    <span>
      <span class="datum">{survey.project.job_number || 'no job #'}</span>
      <span style="font-weight:700;margin-left:8px">{survey.project.name || 'Untitled survey'}</span>
    </span>
    <button type="button" class="mini ghost" onclick={() => (open = !open)}>{open ? 'done' : 'details'}</button>
  </div>
  <p class="muted" style="margin:4px 0 0">
    {#if store.county}
      <span class="tag ok">ranking: {store.county} Co.</span>
    {:else}
      <span class="tag prov">no county — species not ranked by location</span>
    {/if}
  </p>

  {#if open}
    <div class="inline">
      <div>
        <label>Job number</label>
        <input value={survey.project.job_number} onchange={(e) => { survey.project.job_number = e.currentTarget.value; save() }} />
      </div>
      <div>
        <label>Recorder</label>
        <input value={survey.recorder} onchange={(e) => { survey.recorder = e.currentTarget.value; save() }} />
      </div>
    </div>
    <label>Project / site name</label>
    <input value={survey.project.name} onchange={(e) => { survey.project.name = e.currentTarget.value; save() }} />

    <label>Visit dates (comma-separated)</label>
    <input value={datesText} onchange={(e) => { survey.dates = e.currentTarget.value.split(',').map((s) => s.trim()).filter(Boolean); save() }} />

    <label>County (species ranking by location)</label>
    <div class="inline">
      <select value={store.county ?? ''} onchange={(e) => setCounty(e.currentTarget.value || null)}>
        <option value="">— none —</option>
        {#each counties as c (c)}<option value={c}>{c}</option>{/each}
      </select>
      <button type="button" class="mini" onclick={detect} disabled={detecting}>
        {detecting ? 'locating…' : 'detect from GPS'}
      </button>
    </div>
    {#if detectErr}<p class="muted" style="color:var(--status)">{detectErr}</p>{/if}

    <label>Weather / conditions</label>
    <input value={survey.weather} placeholder="temp, wind, cloud cover" onchange={(e) => { survey.weather = e.currentTarget.value; save() }} />

    <label>Reference sites (comma-separated)</label>
    <input value={refsText} onchange={(e) => { survey.reference_sites = e.currentTarget.value.split(',').map((s) => s.trim()).filter(Boolean); save() }} />

    <label>Survey notes</label>
    <textarea value={survey.notes} onchange={(e) => { survey.notes = e.currentTarget.value; save() }}></textarea>
    <p class="muted">Datum: WGS84 (GIS deliverables re-project to NAD83).</p>
  {/if}
</div>
