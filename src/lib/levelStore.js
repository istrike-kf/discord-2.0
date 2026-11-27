// Tiny external store so the mic meter can update ~20×/s without re-rendering the app.
let state = { level: -100, open: false, threshold: -50 }
const listeners = new Set()

export const levelStore = {
  get: () => state,
  set(next) {
    state = next
    listeners.forEach((fn) => fn())
  },
  subscribe(fn) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
}
