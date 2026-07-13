// iOS-specific detection. iOS Safari is the only browser engine (WebKit) on
// iPhone/iPad, and its PWA behavior differs from Android/Chrome enough to warrant a
// few targeted UI affordances: install guidance (iOS has no install prompt), a
// storage-eviction warning (in-tab storage can be cleared and does not migrate on
// install), and a wake-lock caveat (screen keep-awake silently no-ops in a
// standalone PWA on iOS 17.0-18.3). See .planning/research/ios-*.

/** True on iPhone/iPad/iPod, including iPadOS 13+ which reports a desktop (Mac) UA
 *  but is distinguishable by touch support on a "Mac" platform. */
export function isIOS(): boolean {
  const ua = navigator.userAgent
  if (/iPad|iPhone|iPod/.test(ua)) return true
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
}

/** True when running as an installed Home-Screen web app (standalone display),
 *  false in a normal Safari browser tab. */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return (
    nav.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches
  )
}
