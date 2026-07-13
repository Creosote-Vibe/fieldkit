<script lang="ts">
  import { isIOS, isStandalone } from '../lib/ios'
  import type { StorageStatus } from '../lib/storage'

  let { storage }: { storage: StorageStatus | null } = $props()

  // iOS device + standalone state don't change within a session, so read once.
  const ios = isIOS()
  const standalone = isStandalone()

  const DISMISS_KEY = 'fk_ios_install_dismissed'
  let dismissed = $state(false)
  try {
    dismissed = localStorage.getItem(DISMISS_KEY) === '1'
  } catch {
    /* private mode: treat as not dismissed */
  }

  function dismiss() {
    dismissed = true
    try {
      localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      /* private mode: dismissal just won't persist */
    }
  }
</script>

{#if ios && !standalone && !dismissed}
  <!-- In a Safari tab: iOS has no install prompt, in-tab storage is evictable, and
       records entered here do NOT carry into the installed app (separate store). So
       steer install BEFORE any real collection. -->
  <div
    class="banner"
    style="margin:10px 12px 0;background:var(--green-soft);color:var(--ink);border-color:var(--green)"
  >
    <div style="display:flex;gap:8px;align-items:flex-start">
      <div style="flex:1">
        <strong>Add Fieldkit to your Home Screen before collecting.</strong>
        <p class="muted" style="margin:4px 0 0;color:var(--ink)">
          In the Safari browser, iPhone can clear your saved records after about a week
          without opening the app, and records entered here do not carry over once you
          install. Tap the Share button, then Add to Home Screen, and start your survey
          from the app icon.
        </p>
      </div>
      <button type="button" class="mini ghost" onclick={dismiss} aria-label="dismiss">✕</button>
    </div>
  </div>
{:else if ios && standalone && storage && !storage.persisted}
  <!-- Installed, but the browser did not grant persistent storage (persist() is the
       real eviction exemption on iOS 17+, not install alone). Push export discipline. -->
  <div class="banner" style="margin:10px 12px 0">
    ⚠ Offline storage is not marked protected on this device. Export your surveys before
    leaving the field, and do not rely on them staying on the phone.
  </div>
{/if}
