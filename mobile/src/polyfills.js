// Runs before anything else: gives Hermes the browser APIs the P2P library expects.
import 'react-native-get-random-values'
import 'fast-text-encoding'
import { AppState, NativeModules } from 'react-native'
import { registerGlobals } from 'react-native-webrtc'
import { subtle, setNativeP256, setPbkdf2 } from './lib/subtle'

registerGlobals()

const c = global.crypto || (global.crypto = {})
if (!c.subtle) c.subtle = subtle
if (!c.randomUUID) {
  c.randomUUID = () => {
    const b = c.getRandomValues(new Uint8Array(16))
    b[6] = (b[6] & 0x0f) | 0x40
    b[8] = (b[8] & 0x3f) | 0x80
    const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
  }
}

const toB64 = (bytes) => {
  let s = ''
  for (const x of bytes) s += String.fromCharCode(x)
  return btoa(s)
}
const fromB64 = (b64) => {
  const s = atob(b64)
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}
// 600k-iteration PBKDF2 runs in Kotlin; JS would take far too long
const N = NativeModules.D2Crypto
setPbkdf2(async (pw, salt, iterations, bytes) => fromB64(await N.pbkdf2(toB64(pw), toB64(salt), iterations, bytes)))
// P-256 keys, signatures and key agreement run in Kotlin (Android's BoringSSL)
setNativeP256({
  generate: async () => {
    const r = await N.p256Generate()
    return { d: fromB64(r.d), pub: fromB64(r.pub) }
  },
  sign: async (d, msg) => fromB64(await N.p256Sign(toB64(d), toB64(msg))),
  verify: (pub, sig, msg) => N.p256Verify(toB64(pub), toB64(sig), toB64(msg)),
  ecdh: async (d, pub) => fromB64(await N.p256Ecdh(toB64(d), toB64(pub))),
})

if (typeof global.Event === 'undefined') {
  global.Event = class Event {
    constructor(type) {
      this.type = type
    }
  }
}
if (typeof AbortSignal !== 'undefined' && !AbortSignal.any) {
  AbortSignal.any = (signals) => {
    const ctrl = new AbortController()
    for (const s of signals) {
      if (s.aborted) {
        ctrl.abort(s.reason)
        break
      }
      s.addEventListener('abort', () => ctrl.abort(s.reason), { once: true })
    }
    return ctrl.signal
  }
}
if (!Promise.withResolvers) {
  Promise.withResolvers = function () {
    let resolve, reject
    const promise = new this((res, rej) => {
      resolve = res
      reject = rej
    })
    return { promise, resolve, reject }
  }
}

// React Native defines `window`, so the P2P library thinks it is in a browser and
// calls the global addEventListener (for 'online', 'beforeunload'…). Provide it.
if (typeof global.addEventListener !== 'function') {
  const listeners = new Map()
  global.addEventListener = (type, fn, opts) => {
    if (typeof fn !== 'function') return
    if (!listeners.has(type)) listeners.set(type, new Set())
    listeners.get(type).add(fn)
    opts?.signal?.addEventListener?.('abort', () => listeners.get(type)?.delete(fn), { once: true })
  }
  global.removeEventListener = (type, fn) => listeners.get(type)?.delete(fn)
  global.dispatchEvent = (event) => {
    for (const fn of listeners.get(event.type) || []) {
      try {
        fn(event)
      } catch {}
    }
    return true
  }
  // Coming back from the background: tell the library to reconnect its relays
  AppState.addEventListener('change', (state) => {
    if (state === 'active') global.dispatchEvent(new global.Event('online'))
  })
}
