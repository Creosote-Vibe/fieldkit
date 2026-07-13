<script lang="ts">
  import { onMount } from 'svelte'
  import { store, loadSurveys, currentSurvey, closeSurvey, refreshCountyNames } from './lib/store.svelte'
  import { requestPersistence, storageStatus, type StorageStatus } from './lib/storage'
  import { loadSpeciesDb } from './lib/speciesdb'
  import SurveyList from './components/SurveyList.svelte'
  import CaptureHome from './components/CaptureHome.svelte'
  import IosNotice from './components/IosNotice.svelte'

  let online = $state(navigator.onLine)
  let storage = $state<StorageStatus | null>(null)

  const survey = $derived(currentSurvey())

  onMount(() => {
    void (async () => {
      await loadSurveys()
      try {
        await requestPersistence()
      } catch {
        /* best effort */
      }
      storage = await storageStatus()
      // Seed the species-DB artifact if/when it ships (no-op until then). Fire and
      // forget — its seeding transaction commits independently of the returned
      // promise. The county dropdowns read the seeded countyRanks; poll briefly
      // (atomic reads, so [] until the seed commits, then 58) until they appear.
      void loadSpeciesDb()
      for (let i = 0; i < 40; i++) {
        await refreshCountyNames()
        if (store.counties.length) break
        await new Promise((r) => setTimeout(r, 250))
      }
    })()
    const on = () => (online = navigator.onLine)
    addEventListener('online', on)
    addEventListener('offline', on)
    // Flush a focused field's pending on-blur autosave before the app is
    // backgrounded/discarded — iOS can discard a standalone PWA under memory
    // pressure and relaunch it fresh. blur() fires the field's change handler,
    // which persists to IndexedDB.
    const flush = () => (document.activeElement as HTMLElement | null)?.blur?.()
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onHide)
    addEventListener('pagehide', flush)
    return () => {
      removeEventListener('online', on)
      removeEventListener('offline', on)
      document.removeEventListener('visibilitychange', onHide)
      removeEventListener('pagehide', flush)
    }
  })
</script>

<header class="masthead" class:incapture={store.currentId}>
  {#if store.currentId}
    <button onclick={closeSurvey}>‹ surveys</button>
  {:else}
    <span class="title">ELMT&nbsp;Fieldkit</span>
  {/if}
  <span class="spacer"></span>
  <span class="crumb">
    {online ? 'online' : 'OFFLINE'}
    {#if store.unexported > 0}· {store.unexported} unsaved{/if}
    {#if storage && !storage.persisted}· not&nbsp;persistent{/if}
  </span>
</header>

<IosNotice {storage} />

{#if store.unexported > 0}
  <div class="banner" style="margin:10px 12px 0">
    ⚠ {store.unexported} survey{store.unexported === 1 ? '' : 's'} not backed up. Export before you
    rely on them; storage can be cleared.
  </div>
{/if}

{#if store.currentId && survey}
  <CaptureHome />
{:else}
  <SurveyList />
{/if}
