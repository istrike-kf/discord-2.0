import { storage } from './storage'

const KEY = 'd2-settings-native-v1'
export const DEFAULTS = {
  name: '',
  profile: { avatar: null, bio: '', status: 'online' },
  audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true, bitrate: 64, speakerDefault: true },
  video: { resolution: '720', fps: 30, bitrate: 1500, facing: 'user' },
  screen: { resolution: '720', fps: 15, bitrate: 2500 },
}
export const RES = { '360': [640, 360], '480': [854, 480], '720': [1280, 720], '1080': [1920, 1080] }

export function loadSettings() {
  const s = storage.get(KEY, {})
  return { ...DEFAULTS, ...s, profile: { ...DEFAULTS.profile, ...s.profile }, audio: { ...DEFAULTS.audio, ...s.audio }, video: { ...DEFAULTS.video, ...s.video }, screen: { ...DEFAULTS.screen, ...s.screen } }
}
export const saveSettings = (s) => storage.set(KEY, s)
