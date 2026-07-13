<script lang="ts">
  import { speciesManifest, type SpeciesManifest } from '../lib/speciesdb'

  let open = $state(false)
  let manifest = $state<SpeciesManifest | null>(null)
  let loaded = $state(false)

  async function toggle() {
    open = !open
    if (open && !loaded) {
      manifest = await speciesManifest() // precached -> resolves offline
      loaded = true
    }
  }
</script>

<div class="band">About</div>
<button
  type="button"
  class="ghost"
  style="width:100%;text-align:left;border:0;padding:8px 2px"
  onclick={toggle}
  aria-expanded={open}
>
  <span class="chev">{open ? '▾' : '▸'}</span> About Fieldkit &amp; data sources
</button>

{#if open}
  <div class="card">
    <p class="muted" style="margin-top:0">
      Offline field data collection for California biological surveys. Records stay on this
      device until you export them; nothing is uploaded. Field names are provisional and
      reconciled to the Jepson eFlora authority at report time.
    </p>

    {#if manifest}
      <div class="row"><span class="k">species database</span><span class="datum">v{manifest.version}</span></div>
      <div class="row"><span class="k">taxa</span><span class="datum">{manifest.counts.taxa.toLocaleString()}</span></div>
      <div class="row">
        <span class="k">special-status flagged</span>
        <span class="datum">{(manifest.counts.flagged ?? 0).toLocaleString()}</span>
      </div>
      <div class="row"><span class="k">vegetation communities</span><span class="datum">{manifest.counts.communities.toLocaleString()}</span></div>

      <div class="band">Data sources</div>
      <ul class="muted" style="margin:0;padding-left:18px;line-height:1.6">
        {#each manifest.attribution as line (line)}<li>{line}</li>{/each}
      </ul>
    {:else}
      <p class="muted">Species database not loaded on this device (using online lookup and free-text entry).</p>
    {/if}

    <p class="muted" style="margin-bottom:0">
      Source and license details: github.com/Creosote-Vibe/fieldkit
    </p>
  </div>
{/if}
