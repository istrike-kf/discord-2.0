import { RESOLUTIONS } from './settings.js'

export const supported = (() => {
  const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : null
  const c = md?.getSupportedConstraints?.() || {}
  return {
    voiceIsolation: !!c.voiceIsolation,
    setSinkId: typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype,
    screen: !!md?.getDisplayMedia,
  }
})()

export function micConstraints(a) {
  const audio = {
    noiseSuppression: a.noiseSuppression,
    echoCancellation: a.echoCancellation,
    autoGainControl: a.autoGainControl,
    channelCount: 1,
  }
  if (a.inputId && a.inputId !== 'default') audio.deviceId = { exact: a.inputId }
  if (supported.voiceIsolation) audio.voiceIsolation = a.voiceIsolation
  return { audio }
}

export function camConstraints(v) {
  const r = RESOLUTIONS[v.resolution]
  const video = { frameRate: { ideal: v.fps } }
  if (r?.w) {
    video.width = { ideal: r.w }
    video.height = { ideal: r.h }
  }
  if (v.deviceId) video.deviceId = { exact: v.deviceId }
  return { video }
}

export function screenVideoConstraints(s) {
  const r = RESOLUTIONS[s.resolution]
  const video = { frameRate: { ideal: s.fps, max: s.fps } }
  if (r?.w) {
    video.width = { max: r.w }
    video.height = { max: r.h }
  }
  return video
}

export function displayMediaOptions(s) {
  return {
    video: { ...screenVideoConstraints(s), displaySurface: s.surface, cursor: 'always' },
    audio: s.audio
      ? {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          suppressLocalAudioPlayback: false,
          // Chrome: keep the call's own voices out of the captured system audio
          restrictOwnAudio: true,
        }
      : false,
    systemAudio: s.audio ? 'include' : 'exclude',
    surfaceSwitching: 'include',
    selfBrowserSurface: 'exclude',
    monitorTypeSurfaces: 'include',
  }
}

export const SURFACE_LABEL = {
  monitor: 'Tela inteira',
  window: 'Janela',
  browser: 'Aba do navegador',
}

/**
 * Microphone → gain → noise gate (AudioWorklet) → output track.
 * The output track stays the same when the device or filters change,
 * so peers never need to renegotiate.
 */
export class MicPipeline {
  constructor() {
    this.ctx = null
    this.raw = null
    this.source = null
    this.onLevel = null
    this.loop = null
  }

  async init() {
    if (this.ctx) return
    this.ctx = new AudioContext({ latencyHint: 'interactive' })
    await this.ctx.audioWorklet.addModule('/gate-processor.js')
    this.input = this.ctx.createGain()
    this.gate = new AudioWorkletNode(this.ctx, 'noise-gate', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    })
    this.dest = this.ctx.createMediaStreamDestination()
    this.dest.channelCount = 1
    this.input.connect(this.gate).connect(this.dest)
    this.gate.port.onmessage = (e) => this.onLevel?.(e.data)
    this.track = this.dest.stream.getAudioTracks()[0]
    this.stream = new MediaStream([this.track])
  }

  async setSource(a) {
    await this.init()
    if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => {})
    let raw
    try {
      raw = await navigator.mediaDevices.getUserMedia(micConstraints(a))
    } catch (err) {
      // Saved device was unplugged: fall back to the default one
      if (a.inputId !== 'default') raw = await navigator.mediaDevices.getUserMedia(micConstraints({ ...a, inputId: 'default' }))
      else throw err
    }
    this.source?.disconnect()
    this.raw?.getTracks().forEach((t) => t.stop())
    this.raw = raw
    this.source = this.ctx.createMediaStreamSource(raw)
    this.source.connect(this.input)
    this.applyProcessing(a)
    this.sourceKey = sourceKey(a)
  }

  /** Re-open the mic only if something that needs a new capture changed. */
  async update(a) {
    if (!this.raw || sourceKey(a) !== this.sourceKey) await this.setSource(a)
    else this.applyProcessing(a)
  }

  applyProcessing(a) {
    if (!this.ctx) return
    this.input.gain.setTargetAtTime(a.inputGain / 100, this.ctx.currentTime, 0.02)
    this.gate.port.postMessage({ mode: a.gateMode, threshold: a.gateThreshold })
  }

  set muted(m) {
    if (this.track) this.track.enabled = !m
  }

  /** Play your own processed voice back to you. */
  setLoopback(on, sinkId) {
    if (on) {
      if (!this.loop) {
        this.loop = new Audio()
        this.loop.srcObject = this.stream
      }
      if (sinkId && this.loop.setSinkId) this.loop.setSinkId(sinkId === 'default' ? '' : sinkId).catch(() => {})
      this.loop.play().catch(() => {})
    } else if (this.loop) {
      this.loop.pause()
      this.loop.srcObject = null
      this.loop = null
    }
  }

  close() {
    this.setLoopback(false)
    this.raw?.getTracks().forEach((t) => t.stop())
    this.ctx?.close().catch(() => {})
    this.ctx = null
    this.raw = null
    this.source = null
  }
}

function sourceKey(a) {
  return [a.inputId, a.noiseSuppression, a.echoCancellation, a.autoGainControl, a.voiceIsolation].join('|')
}

/** Simple level meter for remote streams. */
export class LevelWatcher {
  constructor(ctx) {
    this.ctx = ctx
    this.nodes = new Map()
  }
  watch(id, stream) {
    this.unwatch(id)
    if (!this.ctx || !stream.getAudioTracks().length) return
    const src = this.ctx.createMediaStreamSource(stream)
    const an = this.ctx.createAnalyser()
    an.fftSize = 512
    src.connect(an)
    this.nodes.set(id, { src, an, buf: new Float32Array(an.fftSize) })
  }
  unwatch(id) {
    const n = this.nodes.get(id)
    if (n) n.src.disconnect()
    this.nodes.delete(id)
  }
  level(id) {
    const n = this.nodes.get(id)
    if (!n) return -100
    n.an.getFloatTimeDomainData(n.buf)
    let s = 0
    for (let i = 0; i < n.buf.length; i++) s += n.buf[i] * n.buf[i]
    const rms = Math.sqrt(s / n.buf.length)
    return rms > 1e-6 ? 20 * Math.log10(rms) : -100
  }
}
