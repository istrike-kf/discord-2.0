const KEY = 'd2-settings-v1'

export const DEFAULTS = {
  name: '',
  profile: { avatar: null, bio: '', status: 'online' },
  audio: {
    inputId: 'default',
    outputId: 'default',
    noiseSuppression: true,
    echoCancellation: true,
    autoGainControl: true,
    voiceIsolation: false,
    inputGain: 100, // %
    gateMode: 'auto', // 'off' | 'auto' | 'manual'
    gateThreshold: -50, // dB
    bitrate: 64, // kbps
  },
  video: {
    deviceId: '',
    resolution: '720',
    fps: 30,
    mirror: true,
    bitrate: 1500, // kbps
  },
  screen: {
    surface: 'monitor', // 'monitor' | 'window' | 'browser'
    resolution: '1080',
    fps: 30,
    bitrate: 0, // kbps, 0 = automático
    optimize: 'motion', // 'motion' | 'detail'
    audio: true,
  },
}

export const RESOLUTIONS = {
  '360': { w: 640, h: 360, label: '360p' },
  '480': { w: 854, h: 480, label: '480p' },
  '720': { w: 1280, h: 720, label: '720p' },
  '1080': { w: 1920, h: 1080, label: '1080p' },
  '1440': { w: 2560, h: 1440, label: '1440p' },
  source: { label: 'Original' },
}

export function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}')
    return {
      ...DEFAULTS,
      ...saved,
      profile: { ...DEFAULTS.profile, ...saved.profile },
      audio: { ...DEFAULTS.audio, ...saved.audio },
      video: { ...DEFAULTS.video, ...saved.video },
      screen: { ...DEFAULTS.screen, ...saved.screen },
    }
  } catch {
    return DEFAULTS
  }
}

export function saveSettings(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {}
}
