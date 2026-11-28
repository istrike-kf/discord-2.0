// deviceId: same for every tab/window of this browser or app install.
// instanceId: unique per open copy of the app.
// Peers use them to drop "ghost" copies of the same person.
const rand = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

function stored(key) {
  try {
    let v = localStorage.getItem(key)
    if (!v) {
      v = rand()
      localStorage.setItem(key, v)
    }
    return v
  } catch {
    return rand()
  }
}

export const deviceId = stored('d2-device')
export const instanceId = rand()

/**
 * Only one copy of the app may be in a call at a time.
 * When a new copy joins a call, every other open copy is told to hang up.
 */
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('d2-instances') : null
const takeoverListeners = new Set()
channel?.addEventListener('message', (e) => {
  if (e.data?.type === 'call-start' && e.data.iid !== instanceId) takeoverListeners.forEach((fn) => fn())
})

export function announceCallStart() {
  channel?.postMessage({ type: 'call-start', iid: instanceId })
}

export function onTakeover(fn) {
  takeoverListeners.add(fn)
  return () => takeoverListeners.delete(fn)
}
