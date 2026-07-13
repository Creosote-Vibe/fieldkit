<script lang="ts">
  import {
    localMatches,
    inatAutocomplete,
    statusBadge,
    type SpeciesMatch,
    type SpeciesKind,
  } from '../lib/species'
  import { store } from '../lib/store.svelte'
  import { untrack } from 'svelte'

  // rank local matches by how commonly the taxon is observed in the current county
  function rankSort(list: SpeciesMatch[]): SpeciesMatch[] {
    if (store.rankIndex.size === 0) return list
    return [...list].sort(
      (a, b) =>
        (store.rankIndex.get(a.taxon_id ?? '') ?? 1e9) -
        (store.rankIndex.get(b.taxon_id ?? '') ?? 1e9),
    )
  }

  let {
    sci = '',
    common = '',
    kind = 'any' as SpeciesKind,
    placeholder = 'Scientific or common name, or code',
    clearOnPick = false,
    onpick,
  }: {
    sci?: string
    common?: string
    kind?: SpeciesKind
    placeholder?: string
    clearOnPick?: boolean // rapid-entry mode: clear + keep focus after each add (R6)
    onpick: (m: SpeciesMatch) => void
  } = $props()

  let q = $state(untrack(() => sci)) // initial value only; resynced by the effect below
  let results = $state<SpeciesMatch[]>([])
  let open = $state(false)
  let onlineBusy = $state(false)
  let highlight = $state(-1) // keyboard-highlighted suggestion; -1 = none (Enter adds typed)
  let inputEl = $state<HTMLInputElement | null>(null)
  let seq = 0
  let debounce: ReturnType<typeof setTimeout> | null = null

  // resync the input if the bound record changes externally (e.g. after a pick).
  // clearOnPick instances aren't bound to a record, so skip to avoid clobbering rapid entry.
  $effect(() => {
    if (!clearOnPick) q = sci
  })

  function dedupe(list: SpeciesMatch[]): SpeciesMatch[] {
    const seen = new Set<string>()
    const out: SpeciesMatch[] = []
    for (const m of list) {
      const k = m.sci.toLowerCase()
      if (!k || seen.has(k)) continue
      seen.add(k)
      out.push(m)
    }
    return out.slice(0, 12)
  }

  function freeOption(v: string): SpeciesMatch {
    return { sci: v.trim(), common: '', taxon_id: null, source: 'free' }
  }

  async function onInput(v: string) {
    q = v
    highlight = -1
    const mine = ++seq
    if (debounce) clearTimeout(debounce)
    if (v.trim().length < 2) {
      results = []
      open = false
      return
    }
    // instant: local DB + always a "use as typed" option — never blocks on network
    const local = rankSort(await localMatches(v))
    if (mine !== seq) return
    results = dedupe([...local, freeOption(v)])
    open = true
    // async: merge iNat suggestions when/if they arrive
    if (navigator.onLine) {
      onlineBusy = true
      debounce = setTimeout(() => {
        inatAutocomplete(v, kind)
          .then((inat) => {
            if (mine !== seq) return
            results = dedupe([...local, ...inat, freeOption(v)])
            open = results.length > 0
          })
          .finally(() => {
            if (mine === seq) onlineBusy = false
          })
      }, 220)
    }
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open && results.length) open = true
      highlight = Math.min(results.length - 1, highlight + 1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      highlight = Math.max(-1, highlight - 1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (highlight >= 0 && highlight < results.length) pick(results[highlight])
      else if (q.trim().length >= 2) pick(freeOption(q)) // typed text as provisional
    } else if (e.key === 'Escape') {
      open = false
    }
  }

  function pick(m: SpeciesMatch) {
    onpick(m)
    highlight = -1
    if (clearOnPick) {
      // rapid entry: clear the box, keep focus for the next species
      q = ''
      results = []
      open = false
      seq++ // invalidate any in-flight iNat merge
      inputEl?.focus()
    } else {
      q = m.sci
      open = false
    }
  }

  function srcLabel(m: SpeciesMatch): string {
    if (m.source === 'inat') return 'iNat'
    if (m.source === 'local') return 'local DB'
    return 'use as typed'
  }
</script>

<div class="picker">
  <input
    bind:this={inputEl}
    type="text"
    value={q}
    {placeholder}
    autocomplete="off"
    autocapitalize="none"
    oninput={(e) => onInput(e.currentTarget.value)}
    onkeydown={onKeydown}
    onfocus={() => (open = results.length > 0)}
    onblur={() => setTimeout(() => (open = false), 180)}
  />
  {#if common && q === sci}
    <span class="muted" style="margin-left:2px">{common}</span>
  {/if}
  {#if onlineBusy}<span class="muted" style="margin-left:8px">searching iNat…</span>{/if}
  {#if open}
    <div class="suggest">
      {#each results as m, i (m.source + m.sci)}
        <button type="button" class={i === highlight ? 'hl' : ''} onclick={() => pick(m)}>
          <span>
            <span class="sci" style="font-weight:700">{m.sci}</span>
            {#if statusBadge(m.special_status)}
              <span class="tag status" style="margin-left:6px">{statusBadge(m.special_status)}</span>
            {/if}
          </span>
          <span class="cn">{m.common || (m.source === 'free' ? 'not matched — recorded as provisional' : '')}</span>
          <span class="src">{srcLabel(m)}{m.iconic ? ' · ' + m.iconic : ''}</span>
        </button>
      {/each}
    </div>
  {/if}
</div>
