import type { GpsFix } from './types'

/** One high-accuracy fix. Rejects (Error) on denial/timeout. Datum is always WGS84.
 *  A cold high-accuracy fix under tree canopy or in a canyon — routine for these
 *  surveys — can exceed the default timeout on iOS, so a lone TIMEOUT is retried
 *  once with a longer budget. Permission denials are not retried. */
export async function getFix(opts?: PositionOptions): Promise<GpsFix> {
  const base: PositionOptions = {
    enableHighAccuracy: true,
    timeout: 20000,
    maximumAge: 0,
    ...opts,
  }
  let err: unknown
  try {
    return await getFixOnce(base)
  } catch (e) {
    err = e
    if ((e as GeolocationPositionError)?.code === 3 /* TIMEOUT */) {
      try {
        return await getFixOnce({ ...base, timeout: 30000 })
      } catch (e2) {
        err = e2
      }
    }
  }
  throw new Error((err as { message?: string })?.message || 'Could not get a GPS fix')
}

function getFixOnce(opts: PositionOptions): Promise<GpsFix> {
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
      reject, // pass the raw GeolocationPositionError so getFix can inspect .code
      opts,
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
