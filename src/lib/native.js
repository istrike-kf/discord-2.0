import { Capacitor, registerPlugin } from '@capacitor/core'

export const isNative = Capacitor.isNativePlatform()
export const PUBLIC_URL = 'https://discord-2-0-livid.vercel.app'
export const APK_URL = 'https://github.com/istrike-kf/discord-2.0/releases/latest/download/discord-2.0.apk'

// Links shared with friends must point at the public site, never at the app's local origin.
export const appOrigin = () => (isNative ? PUBLIC_URL : location.origin)

const Call = registerPlugin('Call')

export const nativeCall = {
  async start(title) {
    if (!isNative) return null
    try {
      return await Call.start({ title: `Em chamada · ${title}`, text: 'Toque para voltar à chamada' })
    } catch {
      return null
    }
  },
  async stop() {
    if (isNative) await Call.stop().catch(() => {})
  },
  async setSpeaker(on) {
    if (!isNative) return null
    return Call.setSpeaker({ on }).catch(() => null)
  },
  onHangup(fn) {
    if (!isNative) return () => {}
    const h = Call.addListener('hangup', fn)
    return () => h.then((x) => x.remove())
  },
}

/** Opens invite links (https://…/#/convite/…) that launched or were sent to the app. */
export async function listenForLinks(onHash) {
  if (!isNative) return () => {}
  const { App } = await import('@capacitor/app')
  const apply = (url) => {
    const i = url ? url.indexOf('#') : -1
    if (i >= 0) onHash(url.slice(i))
  }
  App.getLaunchUrl().then((r) => apply(r?.url)).catch(() => {})
  const h = await App.addListener('appUrlOpen', (e) => apply(e.url))
  return () => h.remove()
}
