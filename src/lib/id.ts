export const uid = (): string =>
  crypto.randomUUID?.() ??
  'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36)

export const nowISO = (): string => new Date().toISOString()

/** YYYY-MM-DD in local time, for the visit-date default. */
export const today = (): string => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
