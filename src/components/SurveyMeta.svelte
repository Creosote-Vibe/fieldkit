<script lang="ts">
  import type { Survey } from '../lib/types'
  import { store, persistSurvey, setCounty, detectCountyNow } from '../lib/store.svelte'
  import { today } from '../lib/id'

  let { survey }: { survey: Survey } = $props()
  let open = $state(false)
  let detecting = $state(false)
  let detectErr = $state('')

  function save() {
    void persistSurvey(survey)
  }
  async function detect() {
    detecting = true
    detectErr = ''
    try {
      const name = await detectCountyNow()
      if (name) await setCounty(name)
      else detectErr = 'No CA county matched this location'
    } catch (e) {
      detectErr = e instanceof Error ? e.message : 'GPS error'
    } finally {
      detecting = false
    }
  }

  function addDate() {
    survey.dates = [...survey.dates, today()].sort()
    save()
  }
  function setDate(i: number, v: string) {
    if (!v) return
    survey.dates = survey.dates.map((d, idx) => (idx === i ? v : d)).sort()
    save()
  }
  function removeDate(i: number) {
    survey.dates = survey.dates.filter((_, idx) => idx !== i)
    save()
  }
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
        <label for="sm-job">Job number</label>
        <input id="sm-job" value={survey.project.job_number} onchange={(e) => { survey.project.job_number = e.currentTarget.value; save() }} />
      </div>
      <div>
        <label for="sm-rec">Recorder</label>
        <input id="sm-rec" value={survey.recorder} onchange={(e) => { survey.recorder = e.currentTarget.value; save() }} />
      </div>
    </div>
    <label for="sm-name">Project / site name</label>
    <input id="sm-name" value={survey.project.name} onchange={(e) => { survey.project.name = e.currentTarget.value; save() }} />

    <span class="fieldlabel">Visit dates</span>
    <div class="datelist">
      {#each survey.dates as d, i (i)}
        <div class="daterow">
          <input type="date" value={d} onchange={(e) => setDate(i, e.currentTarget.value)} />
          <button type="button" class="mini ghost danger" aria-label="remove date" onclick={() => removeDate(i)}>✕</button>
        </div>
      {/each}
    </div>
    <button type="button" class="mini" onclick={addDate}>+ add date</button>

    <label for="sm-county">County (species ranking by location)</label>
    <div class="inline">
      <select id="sm-county" value={store.county ?? ''} onchange={(e) => setCounty(e.currentTarget.value || null)}>
        <option value="">— none —</option>
        {#each store.counties as c (c)}<option value={c}>{c}</option>{/each}
      </select>
      <button type="button" class="mini" onclick={detect} disabled={detecting}>
        {detecting ? 'locating…' : 'detect from GPS'}
      </button>
    </div>
    {#if detectErr}<p class="muted" style="color:var(--status)">{detectErr}</p>{/if}

    <label for="sm-weather">Weather / conditions</label>
    <input id="sm-weather" value={survey.weather} placeholder="temp, wind, cloud cover" onchange={(e) => { survey.weather = e.currentTarget.value; save() }} />

    <label for="sm-refs">Reference sites (comma-separated)</label>
    <input id="sm-refs" value={refsText} onchange={(e) => { survey.reference_sites = e.currentTarget.value.split(',').map((s) => s.trim()).filter(Boolean); save() }} />

    <label for="sm-notes">Survey notes</label>
    <textarea id="sm-notes" value={survey.notes} onchange={(e) => { survey.notes = e.currentTarget.value; save() }}></textarea>
    <p class="muted">Datum: WGS84 (GIS deliverables re-project to NAD83).</p>
  {/if}
</div>
