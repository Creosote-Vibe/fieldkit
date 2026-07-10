// Persistent-storage guardrail. On Android Chrome persist() is granted heuristically
// (no prompt); once persistent the origin is exempt from silent storage-pressure
// eviction. Backed up by the export-early discipline — see .planning/research.

export interface StorageStatus {
  supported: boolean
  persisted: boolean
  usageBytes: number
  quotaBytes: number
}

/** Ask the browser to make our storage persistent. Idempotent. Returns granted state. */
export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}

export async function storageStatus(): Promise<StorageStatus> {
  const supported = !!navigator.storage?.estimate
  const persisted = (await navigator.storage?.persisted?.()) ?? false
  const est = supported ? await navigator.storage.estimate() : {}
  return {
    supported,
    persisted,
    usageBytes: est.usage ?? 0,
    quotaBytes: est.quota ?? 0,
  }
}

export function fmtBytes(n: number): string {
  if (!n) return '0 B'
  const u = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)))
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`
}
