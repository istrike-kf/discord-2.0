import { joinRoom } from 'trystero'
import { RTCPeerConnection, mediaDevices } from 'react-native-webrtc'
import InCallManager from 'react-native-incall-manager'
import { APP_ID } from './config'
import { safePeerConnection } from './sdpfix'
import { deviceId as getDeviceId, instanceId } from './identity'
import { RES } from './settings'

const SafePC = safePeerConnection(RTCPeerConnection)
const SPEAKING_LEVEL = 0.02 // WebRTC audioLevel is linear 0..1

/**
 * One voice room, using the native WebRTC engine. Speaks exactly the same
 * protocol as the website (presence action, stream metadata), so phones and
 * PCs share the same calls.
 */
export class Call {
  constructor({ roomId, password, settings }) {
    this.roomId = roomId
    this.password = password
    this.settings = settings
    this.deviceId = getDeviceId()
    this.peers = new Map() // peerId -> { info, streams, volume, speaking }
    this.ignored = new Set()
    this.self = { muted: false, deafened: false, speaking: false, speaker: !!settings.audio.speakerDefault, cam: null, screen: null }
    this.status = 'connecting'
    this.error = null
    this.listeners = new Set()
    this.version = 0
    this.onReplaced = null
    this.snapshot = this.buildSnapshot()
  }

  // ---------- store ----------
  subscribe = (fn) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  getSnapshot = () => this.snapshot
  emit() {
    this.snapshot = this.buildSnapshot()
    this.listeners.forEach((fn) => fn())
  }
  buildSnapshot() {
    return {
      v: ++this.version,
      status: this.status,
      error: this.error,
      self: { ...this.self, name: this.settings.name },
      peers: [...this.peers.entries()].map(([id, p]) => ({
        id,
        did: p.info?.did,
        name: p.info?.name || 'Conectando…',
        muted: !!p.info?.muted,
        deafened: !!p.info?.deafened,
        cam: !!p.info?.cam && !!p.streams.cam,
        screen: !!p.info?.screen && !!p.streams.screen,
        screenAudio: !!p.info?.screenAudio && !!p.streams.screen?.getAudioTracks().length,
        screenMuted: !!p.screenMuted,
        speaking: p.speaking,
        streams: { ...p.streams },
        volume: p.volume,
      })),
    }
  }

  // ---------- lifecycle ----------
  async join() {
    const a = this.settings.audio
    this.mic = await mediaDevices.getUserMedia({
      audio: { echoCancellation: a.echoCancellation, noiseSuppression: a.noiseSuppression, autoGainControl: a.autoGainControl },
      video: false,
    })
    InCallManager.start({ media: 'audio' })
    InCallManager.setForceSpeakerphoneOn(this.self.speaker)
    InCallManager.setKeepScreenOn(true)

    this.joinedAt = Date.now()
    const room = joinRoom({ appId: APP_ID, password: this.password || undefined, identity: 'none', rtcPolyfill: SafePC }, this.roomId)
    this.room = room
    this.presence = room.makeAction('presence')

    this.presence.onMessage((info, { peerId }) => {
      if (this.ignored.has(peerId)) return
      this.peer(peerId).info = info
      this.dedupe(peerId, info)
      this.emit()
    })

    room.onPeerJoin(({ peerId }) => {
      if (this.ignored.has(peerId)) return
      this.peer(peerId)
      this.status = 'connected'
      this.error = null
      this.presence.send(this.presenceInfo(), { target: peerId }).catch(() => {})
      this.sendStreamsTo(peerId)
      this.emit()
    })

    room.onPeerLeave(({ peerId }) => {
      this.peers.delete(peerId)
      this.emit()
    })

    room.onPeerStream((stream, { peerId, metadata }) => {
      if (this.ignored.has(peerId)) return
      const type = metadata?.type || 'mic'
      const p = this.peer(peerId)
      p.streams[type] = stream
      this.applyPlayback(p)
      this.emit()
    })

    room.onError((err) => {
      if (err.code === 'peer-connect-failed') this.error = 'Não deu pra conectar direto com alguém (rede bloqueando). Tente outra rede ou o 4G.'
      else if (err.code === 'handshake-failed') this.error = 'A conexão com alguém do canal está demorando. Tentando de novo…'
      else if (err.code === 'relay-failed') this.error = 'Sem conexão com os servidores de sinalização. Verifique a internet.'
      else if (err.code !== 'decrypt-failed') this.error = /sdp|description/i.test(err.message || '') ? 'Deu um problema ao combinar o áudio com alguém do canal. Saia e entre de novo.' : err.message
      this.emit()
    })

    this.status = 'waiting'
    this.ticker = setInterval(() => this.pollLevels(), 400)
    this.paramTicker = setInterval(() => this.applySenderParams(), 3000)
    this.emit()
  }

  async leave() {
    clearInterval(this.ticker)
    clearInterval(this.paramTicker)
    this.stopCam(false)
    this.stopScreen(false)
    await this.room?.leave().catch(() => {})
    this.mic?.getTracks().forEach((t) => t.stop())
    this.mic?.release?.()
    InCallManager.setKeepScreenOn(false)
    InCallManager.stop()
    this.peers.clear()
    this.status = 'left'
    this.emit()
  }

  peer(id) {
    if (!this.peers.has(id)) this.peers.set(id, { info: null, streams: {}, volume: 1, speaking: false })
    return this.peers.get(id)
  }

  /** Keep only the newest copy of each device (ghosts from closed/reopened apps). */
  dedupe(peerId, info) {
    if (!info?.did) return
    if (info.did === this.deviceId) {
      this.dropPeer(peerId)
      if ((info.at || 0) > this.joinedAt) this.onReplaced?.()
      return
    }
    for (const [id, q] of this.peers) {
      if (id === peerId || q.info?.did !== info.did || q.info.iid === info.iid) continue
      if ((q.info.at || 0) <= (info.at || 0)) this.dropPeer(id)
      else this.dropPeer(peerId)
    }
  }

  dropPeer(id) {
    this.ignored.add(id)
    const p = this.peers.get(id)
    p && Object.values(p.streams).forEach((s) => s.getAudioTracks().forEach((t) => (t.enabled = false)))
    this.peers.delete(id)
  }

  presenceInfo() {
    return {
      did: this.deviceId,
      iid: instanceId,
      at: this.joinedAt,
      name: this.settings.name || 'Sem nome',
      muted: this.self.muted || this.self.deafened,
      deafened: this.self.deafened,
      cam: !!this.self.cam,
      screen: !!this.self.screen,
      screenAudio: false,
    }
  }

  broadcast() {
    this.presence?.send(this.presenceInfo()).catch(() => {})
    this.emit()
  }

  sendStreamsTo(peerId) {
    const target = { target: peerId }
    this.room.addStream(this.mic, { ...target, metadata: { type: 'mic' } }).catch(() => {})
    if (this.self.cam) this.room.addStream(this.self.cam, { ...target, metadata: { type: 'cam' } }).catch(() => {})
    if (this.self.screen) this.room.addStream(this.self.screen, { ...target, metadata: { type: 'screen' } }).catch(() => {})
    setTimeout(() => this.applySenderParams(), 1500)
  }

  // Remote audio plays by itself in native WebRTC; we control it per track
  applyPlayback(p) {
    for (const [type, s] of Object.entries(p.streams)) {
      for (const t of s.getAudioTracks()) {
        // screen sound can be muted on its own, separately from the voice
        t.enabled = !this.self.deafened && !(type === 'screen' && p.screenMuted)
        try {
          t._setVolume?.(Math.max(0, Math.min(10, p.volume * 1)))
        } catch {}
      }
    }
  }

  // Who is talking: audio levels from the WebRTC stats
  async pollLevels() {
    if (!this.room) return
    let changed = false
    let selfLevel = 0
    const peers = this.room.getPeers()
    await Promise.all(
      Object.entries(peers).map(async ([id, info]) => {
        const pc = info.connection
        const p = this.peers.get(id)
        if (!pc || !p) return
        try {
          const stats = await pc.getStats()
          let level = 0
          stats.forEach((r) => {
            if (r.type === 'inbound-rtp' && r.kind === 'audio' && typeof r.audioLevel === 'number') level = Math.max(level, r.audioLevel)
            if (r.type === 'media-source' && r.kind === 'audio' && typeof r.audioLevel === 'number') selfLevel = Math.max(selfLevel, r.audioLevel)
          })
          const speaking = !p.info?.muted && level > SPEAKING_LEVEL
          if (speaking !== p.speaking) {
            p.speaking = speaking
            changed = true
          }
        } catch {}
      }),
    )
    const me = !this.self.muted && !this.self.deafened && selfLevel > SPEAKING_LEVEL
    if (me !== this.self.speaking) {
      this.self.speaking = me
      changed = true
    }
    if (changed) this.emit()
  }

  // ---------- controls ----------
  setMuted(m) {
    this.self.muted = m
    if (!m && this.self.deafened) this.self.deafened = false
    this.syncMic()
    this.broadcast()
  }

  setDeafened(d) {
    this.self.deafened = d
    this.syncMic()
    for (const p of this.peers.values()) this.applyPlayback(p)
    this.broadcast()
  }

  syncMic() {
    const on = !(this.self.muted || this.self.deafened)
    this.mic?.getAudioTracks().forEach((t) => (t.enabled = on))
  }

  setSpeaker(on) {
    this.self.speaker = on
    InCallManager.setForceSpeakerphoneOn(on)
    this.emit()
  }

  setScreenMuted(id, muted) {
    const p = this.peers.get(id)
    if (!p) return
    p.screenMuted = muted
    this.applyPlayback(p)
    this.emit()
  }

  setPeerVolume(id, v) {
    const p = this.peers.get(id)
    if (!p) return
    p.volume = v
    this.applyPlayback(p)
    this.emit()
  }

  updateSettings(settings) {
    this.settings = settings
    this.applySenderParams()
    this.broadcast()
  }

  // ---------- camera ----------
  async startCam() {
    if (this.self.cam) return
    const v = this.settings.video
    const [w, h] = RES[v.resolution] || RES['720']
    const stream = await mediaDevices.getUserMedia({ audio: false, video: { facingMode: v.facing, width: w, height: h, frameRate: v.fps } })
    this.self.cam = stream
    this.self.camFacing = v.facing
    await this.room.addStream(stream, { metadata: { type: 'cam' } }).catch(() => {})
    setTimeout(() => this.applySenderParams(), 1500)
    this.broadcast()
  }

  flipCam() {
    const t = this.self.cam?.getVideoTracks()[0]
    if (!t) return
    t._switchCamera?.()
    this.self.camFacing = this.self.camFacing === 'user' ? 'environment' : 'user'
    this.emit()
  }

  stopCam(notify = true) {
    const s = this.self.cam
    if (!s) return
    try {
      this.room?.removeStream(s)
    } catch {}
    s.getTracks().forEach((t) => t.stop())
    s.release?.()
    this.self.cam = null
    if (notify) this.broadcast()
  }

  // ---------- screen ----------
  async startScreen() {
    if (this.self.screen) return
    const stream = await mediaDevices.getDisplayMedia()
    const vt = stream.getVideoTracks()[0]
    if (vt) vt.onended = () => this.self.screen === stream && this.stopScreen()
    this.self.screen = stream
    await this.room.addStream(stream, { metadata: { type: 'screen' } }).catch(() => {})
    setTimeout(() => this.applySenderParams(), 1500)
    this.broadcast()
  }

  stopScreen(notify = true) {
    const s = this.self.screen
    if (!s) return
    try {
      this.room?.removeStream(s)
    } catch {}
    s.getTracks().forEach((t) => t.stop())
    s.release?.()
    this.self.screen = null
    if (notify) this.broadcast()
  }

  // ---------- bitrate on the wire ----------
  applySenderParams() {
    if (!this.room) return
    const { audio, video, screen } = this.settings
    const micTrack = this.mic?.getAudioTracks()[0]
    const camTrack = this.self.cam?.getVideoTracks()[0]
    const scrTrack = this.self.screen?.getVideoTracks()[0]
    const peers = this.room.getPeers()
    for (const id in peers) {
      const pc = peers[id].connection
      if (!pc) continue
      for (const sender of pc.getSenders()) {
        const t = sender.track
        if (!t) continue
        let want = null
        if (micTrack && t.id === micTrack.id) want = { maxBitrate: audio.bitrate * 1000 }
        else if (camTrack && t.id === camTrack.id) want = { maxBitrate: video.bitrate * 1000, maxFramerate: video.fps }
        else if (scrTrack && t.id === scrTrack.id) want = { maxBitrate: screen.bitrate * 1000, maxFramerate: screen.fps }
        if (!want) continue
        try {
          const p = sender.getParameters()
          if (!p.encodings?.length) continue
          const enc = p.encodings[0]
          if (enc.maxBitrate === want.maxBitrate && enc.maxFramerate === want.maxFramerate) continue
          Object.assign(enc, want)
          sender.setParameters(p).catch(() => {})
        } catch {}
      }
    }
  }
}
