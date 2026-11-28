// The website. The Android app is a separate native project (mobile/).
export const PUBLIC_URL = 'https://discord-2-0-livid.vercel.app'
export const APK_URL = 'https://github.com/istrike-kf/discord-2.0/releases/latest/download/discord-2.0.apk'
export const isNative = false
export const appOrigin = () => location.origin

// Kept as no-ops so the web code stays the same
export const nativeCall = {
  start: async () => null,
  stop: async () => {},
  setSpeaker: async () => null,
  onHangup: () => () => {},
}
export const listenForLinks = async () => () => {}
