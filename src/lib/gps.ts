import type { GpsFix } from './types'

/** One high-accuracy fix. Rejects on denial/timeout. Datum is always WGS84. */
export function getFix(opts?: PositionOptions): Promise<GpsFix> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation not available on this device'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          lat: p.coords.latitude,
          lon: p.coords.longitude,
          accuracy_m: p.coords.accuracy ?? null,
          datum: 'WGS84',
          captured_at: new Date(p.timestamp).toISOString(),
          source: 'phone',
        }),
      (e) => reject(new Error(e.message || 'Could not get a GPS fix')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0, ...opts },
    )
  })
}

// Keep the screen awake during active capture (GPS stops when the screen sleeps).
let sentinel: WakeLockSentinel | null = null
export async function keepAwake(on: boolean): Promise<void> {
  try {
    if (on && !sentinel && 'wakeLock' in navigator) {
      sentinel = await navigator.wakeLock.request('screen')
      sentinel.addEventListener('release', () => (sentinel = null))
    } else if (!on && sentinel) {
      await sentinel.release()
      sentinel = null
    }
  } catch {
    /* wake lock is best-effort */
  }
}

export function fmtFix(g: GpsFix | null): string {
  if (!g) return '—'
  const acc = g.accuracy_m != null ? ` ±${Math.round(g.accuracy_m)} m` : ''
  return `${g.lat.toFixed(5)}, ${g.lon.toFixed(5)}${acc}`
}
