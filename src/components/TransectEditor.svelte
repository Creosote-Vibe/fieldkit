<script lang="ts">
  import type { Transect, Stratum, GroundCode } from '../lib/types'
  import { persistTransect, deleteTransect, maybeAutoCounty } from '../lib/store.svelte'
  import { computeStats, totalMarks, pointAt, STRATA, GROUND_CODES } from '../lib/transect'
  import { getFix, fmtFix, keepAwake } from '../lib/gps'
  import { isIOS } from '../lib/ios'
  import SpeciesPicker from './SpeciesPicker.svelte'
  import type { SpeciesMatch } from '../lib/species'

  let { transect }: { transect: Transect } = $props()
  let open = $state(false)
  let setupOpen = $state(false)
  let curMark = $state(1)
  // Screen Wake Lock silently no-ops in a standalone iOS PWA on iOS 17.0-18.3, so
  // keepAwake can't be trusted on iPhone; surface the Auto-Lock workaround instead.
  const iosDevice = isIOS()

  const total = $derived(totalMarks(transect))
  // read-only lookup for rendering; the point is created on first write (ensurePoint)
  const point = $derived(transect.points.find((x) => x.index === curMark))
  const distance = $derived((curMark * (transect.interval_m || 0.5)).toFixed(1))
  const stats = $derived(computeStats([transect], transect.focal_sci))

  function save() {
    void persistTransect(transect)
  }
  function toggle() {
    open = !open
    if (!open) save() // belt-and-braces on collapse; fields already autosave
  }
  function ensurePoint() {
    return pointAt(transect, curMark)
  }

  // Keep the screen awake while walking a transect — GPS/foreground stops when the
  // screen sleeps. Wake locks auto-release on backgrounding, so re-acquire on return.
  $effect(() => {
    if (!open) {
      void keepAwake(false)
      return
    }
    void keepAwake(true)
    const onVis = () => {
      if (document.visibilityState === 'visible') void keepAwake(true)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      void keepAwake(false)
    }
  })

  function addRoster(m: SpeciesMatch) {
    if (!m.sci.trim() || transect.species.some((s) => s.sci === m.sci)) return
    transect.species = [
      ...transect.species,
      { sci: m.sci, common: m.common, stratum: 'S' as Stratum, nonnative: false },
    ]
    if (!transect.focal_sci) transect.focal_sci = m.sci
    save()
  }
  function removeRoster(sci: string) {
    transect.species = transect.species.filter((s) => s.sci !== sci)
    if (transect.focal_sci === sci) transect.focal_sci = transect.species[0]?.sci ?? ''
    save()
  }

  function hitFor(sci: string) {
    return point?.hits.find((h) => h.sci === sci)
  }
  function toggleSpecies(sci: string) {
    const pt = ensurePoint()
    if (pt.hits.some((h) => h.sci === sci)) {
      pt.hits = pt.hits.filter((h) => h.sci !== sci)
    } else {
      const r = transect.species.find((s) => s.sci === sci)
      pt.hits = [
        ...pt.hits,
        { sci, stratum: r?.stratum ?? 'S', nonnative: r?.nonnative ?? false, dead: false },
      ]
    }
    save()
  }
  function setGround(code: GroundCode) {
    const pt = ensurePoint()
    pt.ground = pt.ground === code ? '' : code
    save()
  }
  function go(delta: number) {
    curMark = Math.min(total, Math.max(1, curMark + delta))
  }

  async function tagEnd(which: 'start' | 'end') {
    try {
      const f = await getFix()
      if (which === 'start') transect.start = f
      else transect.end = f
      save()
      maybeAutoCounty(f)
    } catch {
      /* ignore */
    }
  }

  const pct = (v: number | null) => (v == null || isNaN(v) ? '–' : Math.round(v) + '%')
</script>

<div class="card community">
  <div class="row" style="border:0;padding:0">
    <button type="button" class="chevbtn" onclick={toggle} aria-label={open ? 'collapse transect' : 'expand transect'}>
      <span class="chev">{open ? '▾' : '▸'}</span>
    </button>
    <input
      type="text"
      value={transect.label}
      style="font-weight:700;border:0;background:transparent;padding:2px 0;width:4em"
      oninput={(e) => (transect.label = e.currentTarget.value)}
      onchange={save}
    />
    <span class="muted" style="flex:1">{transect.points.filter((p) => p.hits.length || p.ground).length} marks read</span>
  </div>

  {#if open}
    <!-- live cover stats -->
    <div class="card" style="background:var(--green-soft);margin:8px 0">
      <div class="row" style="border:0;padding:2px 0">
        <span class="k">{transect.focal_sci ? transect.focal_sci.split(' ')[0] : 'focal'} rel. cover</span>
        <span class="datum {stats.focalRel != null && stats.focalRel <= 50 ? '' : ''}"
          style={stats.focalRel != null && stats.focalRel <= 50 ? 'color:var(--warn)' : 'color:var(--green)'}>
          {pct(stats.focalRel)}
        </span>
      </div>
      <div class="row" style="border:0;padding:2px 0">
        <span class="k">{stats.N} marks · {stats.richness} spp</span>
        <span class="datum">bare {pct(stats.bare)} · native {pct(stats.natPct)}</span>
      </div>
      <p class="muted" style="margin:2px 0 0">&gt;50% relative cover in the stratum meets the MCV alliance rule.</p>
    </div>

    {#if iosDevice}
      <p class="muted" style="margin:4px 2px 8px">
        iPhone: the screen may sleep during a walk and pause GPS. Set Auto-Lock to Never
        (Settings › Display &amp; Brightness) for long transects.
      </p>
    {/if}

    <details bind:open={setupOpen}>
      <summary style="cursor:pointer;font-weight:700;padding:6px 0">Setup &amp; species roster</summary>
      <div class="inline">
        <div><label for="tr-{transect.id}-rec">Recorder</label><input id="tr-{transect.id}-rec" value={transect.recorder} onchange={(e) => { transect.recorder = e.currentTarget.value; save() }} /></div>
        <div><label for="tr-{transect.id}-loc">Location / patch</label><input id="tr-{transect.id}-loc" value={transect.location} onchange={(e) => { transect.location = e.currentTarget.value; save() }} /></div>
      </div>
      <div class="inline">
        <div><label for="tr-{transect.id}-len">Tape length (m)</label><input id="tr-{transect.id}-len" type="number" inputmode="decimal" value={transect.length_m} onchange={(e) => { transect.length_m = parseFloat(e.currentTarget.value) || 50; save() }} /></div>
        <div><label for="tr-{transect.id}-int">Interval (m)</label><input id="tr-{transect.id}-int" type="number" inputmode="decimal" value={transect.interval_m} onchange={(e) => { transect.interval_m = parseFloat(e.currentTarget.value) || 0.5; save() }} /></div>
      </div>
      <div class="row"><span class="k">start</span><span class="datum gps">{fmtFix(transect.start)}</span><button type="button" class="mini" onclick={() => tagEnd('start')}>tag</button></div>
      <div class="row"><span class="k">end</span><span class="datum gps">{fmtFix(transect.end)}</span><button type="button" class="mini" onclick={() => tagEnd('end')}>tag</button></div>

      <div class="band">Species roster ({transect.species.length})</div>
      {#each transect.species as sp (sp.sci)}
        <div class="sprow">
          <span class="nm"><span class="sci">{sp.sci}</span></span>
          <select value={sp.stratum} onchange={(e) => { sp.stratum = e.currentTarget.value as Stratum; save() }} style="width:auto;padding:4px 6px">
            {#each STRATA as s (s)}<option value={s}>{s}</option>{/each}
          </select>
          <button type="button" class="chip {sp.nonnative ? 'act' : ''}" style="min-height:0" onclick={() => { sp.nonnative = !sp.nonnative; save() }}>nn</button>
          <button type="button" class="chip {transect.focal_sci === sp.sci ? 'act' : ''}" style="min-height:0" onclick={() => { transect.focal_sci = sp.sci; save() }}>focal</button>
          <button type="button" class="mini ghost" onclick={() => removeRoster(sp.sci)}>✕</button>
        </div>
      {/each}
      <div style="margin-top:8px"><SpeciesPicker kind="plant" placeholder="add species to this transect" onpick={addRoster} /></div>
      <div style="margin-top:12px"><button type="button" class="mini ghost danger" onclick={() => deleteTransect(transect)}>delete transect</button></div>
    </details>

    <!-- mark capture -->
    <div class="band">Mark {curMark} / {total} · {distance} m</div>
    {#if point && point.hits.length}
      {#each point.hits as h (h.sci)}
        <div class="activehit">
          <span class="name">{h.sci}</span>
          {#each STRATA as s (s)}
            <button type="button" class="chip {h.stratum === s ? 'act' : ''}" style="min-height:0" onclick={() => { h.stratum = s; save() }}>{s}</button>
          {/each}
          <button type="button" class="chip {h.nonnative ? 'act' : ''}" style="min-height:0" onclick={() => { h.nonnative = !h.nonnative; save() }}>nn</button>
          <button type="button" class="chip {h.dead ? 'dead' : ''}" style="min-height:0" onclick={() => { h.dead = !h.dead; save() }}>dead</button>
          <button type="button" class="chip" style="min-height:0" onclick={() => toggleSpecies(h.sci)}>✕</button>
        </div>
      {/each}
    {/if}
    <span class="fieldlabel">Canopy species at this mark (tap all present)</span>
    <div class="speclist">
      {#each transect.species as sp (sp.sci)}
        <button type="button" class="spec {hitFor(sp.sci) ? 'on' : ''}" onclick={() => toggleSpecies(sp.sci)}>
          <span class="sci">{sp.sci}</span>
          <span class="meta">{sp.common || ''} · {sp.nonnative ? 'nn ' : ''}{sp.stratum}</span>
        </button>
      {:else}
        <p class="muted">Add species to the roster (in Setup) to tap them here.</p>
      {/each}
    </div>

    <span class="fieldlabel">Ground / basal hit (one)</span>
    <div class="ground">
      {#each GROUND_CODES as code (code)}
        <button type="button" class={point?.ground === code ? 'on' : ''} onclick={() => setGround(code)}>{code}</button>
      {/each}
    </div>

    <div class="nav">
      <button type="button" onclick={() => go(-1)}>‹ back</button>
      <button type="button" class="next primary" onclick={() => go(1)}>next mark ›</button>
    </div>
    <p class="muted" style="margin-top:6px">Strata: S shrub · H herb · T tree · N non-vascular. Ground: S bare soil · L litter · EL embedded litter · R rock · BR bedrock · M moss · LC crust.</p>

    <div class="cardfoot">
      <span></span>
      <button type="button" class="mini" onclick={() => { save(); open = false }}>Done</button>
    </div>
  {/if}
</div>
