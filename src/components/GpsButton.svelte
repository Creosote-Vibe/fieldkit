<script lang="ts">
  import { getFix, fmtFix } from '../lib/gps'
  import type { GpsFix } from '../lib/types'

  let {
    fix = null,
    label = 'phone GPS',
    onfix,
    onclear,
  }: {
    fix?: GpsFix | null
    label?: string
    onfix: (f: GpsFix) => void
    onclear: () => void
  } = $props()

  let busy = $state(false)
  let err = $state('')

  async function capture() {
    busy = true
    err = ''
    try {
      onfix(await getFix())
    } catch (e) {
      err = e instanceof Error ? e.message : 'GPS error'
    } finally {
      busy = false
    }
  }
</script>

<div class="row">
  <span class="k">{label}</span>
  <span class="datum gps">{fmtFix(fix)}</span>
</div>
<div class="actions" style="margin-top:6px">
  <button type="button" class="mini" onclick={capture} disabled={busy}>
    {busy ? 'locating…' : fix ? 're-capture' : 'capture fix'}
  </button>
  {#if fix}
    <button type="button" class="mini ghost" onclick={onclear}>clear</button>
  {/if}
</div>
{#if err}<p class="muted" style="color:var(--status)">{err}</p>{/if}
