<script lang="ts">
  import { store, createSurvey, openSurvey, deleteSurvey, detectCountyNow } from '../lib/store.svelte'
  import { today } from '../lib/id'
  import { db } from '../lib/db'
  import AboutPanel from './AboutPanel.svelte'

  let creating = $state(false)
  let job = $state('')
  let name = $state('')
  let recorder = $state('')
  let county = $state('')
  let date = $state(today())
  let detecting = $state(false)
  let detectErr = $state('')

  // counts per survey, loaded lazily
  let counts = $state<Record<string, { areas: number; obs: number }>>({})

  $effect(() => {
    void (async () => {
      const next: Record<string, { areas: number; obs: number }> = {}
      for (const s of store.surveys) {
        next[s.id] = {
          areas: await db.areas.where('survey_id').equals(s.id).count(),
          obs: await db.observations.where('survey_id').equals(s.id).count(),
        }
      }
      counts = next
    })()
  })

  async function detect() {
    detecting = true
    detectErr = ''
    try {
      const c = await detectCountyNow()
      if (c) county = c
      else detectErr = 'No CA county matched this location'
    } catch (e) {
      detectErr = e instanceof Error ? e.message : 'GPS error'
    } finally {
      detecting = false
    }
  }

  async function start() {
    if (!name.trim() && !job.trim()) return
    const s = await createSurvey({
      job_number: job.trim(),
      name: name.trim(),
      recorder: recorder.trim(),
      county: county || null,
      date: date || today(),
    })
    job = name = recorder = county = ''
    date = today()
    detectErr = ''
    creating = false
    await openSurvey(s.id)
  }

  function fmtDate(iso: string): string {
    return iso.slice(0, 10)
  }
</script>

<div class="wrap">
  <div class="band">Surveys</div>

  {#if creating}
    <div class="card">
      <div class="inline">
        <div><label for="new-job">Job number</label><input id="new-job" bind:value={job} placeholder="e.g. 26_1234" /></div>
        <div><label for="new-rec">Recorder</label><input id="new-rec" bind:value={recorder} placeholder="initials" /></div>
      </div>
      <label for="new-name">Project / site name</label>
      <input id="new-name" bind:value={name} placeholder="site or project name" />

      <label for="new-date">First visit date</label>
      <input id="new-date" type="date" bind:value={date} />

      <label for="new-county">County (species ranking by location)</label>
      <div class="inline">
        <select id="new-county" bind:value={county}>
          <option value="">— none —</option>
          {#each store.counties as c (c)}<option value={c}>{c}</option>{/each}
        </select>
        <button type="button" class="mini" onclick={detect} disabled={detecting}>
          {detecting ? 'locating…' : 'detect from GPS'}
        </button>
      </div>
      {#if detectErr}<p class="muted" style="color:var(--status)">{detectErr}</p>{/if}

      <div class="actions" style="margin-top:12px">
        <button class="primary" onclick={start}>Start survey</button>
        <button class="ghost" onclick={() => (creating = false)}>cancel</button>
      </div>
    </div>
  {:else}
    <button class="primary" style="width:100%" onclick={() => (creating = true)}>+ New survey</button>
  {/if}

  {#each store.surveys as s (s.id)}
    <div class="card">
      <div class="row" style="border:0;padding:0">
        <button class="ghost" style="flex:1;text-align:left;border:0;padding:4px 0" onclick={() => openSurvey(s.id)}>
          <span class="datum">{s.project.job_number || '—'}</span>
          <span style="font-weight:700;margin-left:8px">{s.project.name || 'Untitled'}</span>
        </button>
        {#if !s.exported_at}<span class="tag prov">unsaved</span>{/if}
      </div>
      <div class="row">
        <span class="k">{fmtDate(s.updated_at)} · {counts[s.id]?.areas ?? 0} communities · {counts[s.id]?.obs ?? 0} obs</span>
        <button class="mini ghost danger" onclick={() => { if (confirm(`Delete "${s.project.name || 'survey'}"? Export first if needed.`)) deleteSurvey(s.id) }}>delete</button>
      </div>
    </div>
  {:else}
    <p class="empty">No surveys yet. Start one to begin capturing.</p>
  {/each}

  <AboutPanel />
</div>
