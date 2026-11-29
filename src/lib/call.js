import { joinRoom } from 'trystero'
import { safePeerConnection } from './sdpfix.js'

const SafePC = typeof RTCPeerConnection !== 'undefined' ? safePeerConnection(RTCPeerConnection) : undefined
import { LevelWatcher, camConstraints, displayMediaOptions, screenVideoConstraints } from './media.js'

import { APP_ID } from './config.js'
import { deviceId, instanceId } from './identity.js'
const SPEAKING_DB = -48

/**
 * One voice room. Media goes peer-to-peer (WebRTC mesh);
 * Trystero only uses public Nostr relays for the initial handshake.
 */
export class Call {
  constructor({ roomId, password, mic, settings }) {
    this.roomId = roomId
    this.password = password
    this.mic = mic
    this.settings = settings
    this.peers = new Map() // peerId -> { info, streams: {mic, cam, screen}, volume, screenVolume, speaking }
    this.self = { muted: false, deafened: false, speaking: false, cam: null, screen: null, screenInfo: null }
    this.status = 'connecting'
    this.error = null
    this.listeners = new Set()
    this.version = 0
    this.snapshot = this.buildSnapshot()
    this.levels = new LevelWatcher(mic.ctx)
    this.ignored = new Set() // peerIds that are stale copies of someone already here
    this.onReplaced = null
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
        screenAudio: !!p.info?.screenAudio,
        speaking: p.speaking,
        streams: { ...p.streams },
        volume: p.volume,
        screenVolume: p.screenVolume,
      })),
    }
  }

  // ---------- lifecycle ----------
  async join() {
    this.joinedAt = Date.now()
    const room = joinRoom(
      { appId: APP_ID, password: this.password || undefined, identity: 'none', rtcPolyfill: SafePC },
      this.roomId,
    )
    this.room = room
    const presence = room.makeAction('presence')
    this.presence = presence

    presence.onMessage((info, { peerId }) => {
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
      presence.send(this.presenceInfo(), { target: peerId }).catch(() => {})
      this.sendStreamsTo(peerId)
      this.emit()
    })

    room.onPeerLeave(({ peerId }) => {
      this.levels.unwatch(peerId)
      this.peers.delete(peerId)
      this.emit()
    })

    room.onPeerStream((stream, { peerId, metadata }) => {
      if (this.ignored.has(peerId)) return
      const type = metadata?.type || 'mic'
      const p = this.peer(peerId)
      p.streams[type] = stream
      if (type === 'mic') this.levels.watch(peerId, stream)
      const drop = () => {
        if (!stream.getTracks().some((t) => t.readyState === 'live')) {
          if (p.streams[type] === stream) delete p.streams[type]
          this.emit()
        }
      }
      stream.addEventListener('removetrack', drop)
      stream.getTracks().forEach((t) => t.addEventListener('ended', drop))
      this.emit()
    })

    room.onError((err) => {
      if (err.code === 'peer-connect-failed') {
        this.error = 'Não deu pra conectar direto com alguém da sala (rede bloqueando P2P). Um servidor TURN resolve isso.'
      } else if (err.code === 'handshake-failed') {
        // the library keeps retrying; only explain what is happening
        this.error = 'A conexão com alguém do canal está demorando. Tentando de novo…'
      } else if (err.code === 'decrypt-failed') {
        this.error = 'Alguém tentou entrar com a senha errada.'
      } else if (err.code === 'relay-failed') {
        this.error = 'Não consegui falar com os servidores de sinalização. Verifique sua internet.'
      } else {
        this.error = /sdp|description/i.test(err.message || '') ? 'Deu um problema ao combinar o áudio com alguém do canal. Saia e entre de novo.' : err.message
      }
      this.emit()
    })

    // Closing the tab/app: leave right away so friends don't keep a "ghost" of us
    this.onPageHide = () => this.room?.leave().catch(() => {})
    window.addEventListener('pagehide', this.onPageHide)

    this.status = 'waiting'
    this.ticker = setInterval(() => this.tick(), 120)
    this.paramTicker = setInterval(() => this.applySenderParams(), 3000)
    this.emit()
  }

  async leave() {
    window.removeEventListener('pagehide', this.onPageHide)
    clearInterval(this.ticker)
    clearInterval(this.paramTicker)
    this.stopCam()
    this.stopScreen()
    await this.room?.leave().catch(() => {})
    this.peers.clear()
    this.status = 'left'
    this.emit()
  }

  /**
   * The same person can show up twice: an old copy that never said goodbye
   * (app closed, phone killed the tab) or two copies open at once.
   * Keep only the newest copy of each device.
   */
  dedupe(peerId, info) {
    if (!info?.did) return
    if (info.did === deviceId) {
      // Another copy of me (other tab / installed app + browser)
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
    this.levels.unwatch(id)
    this.peers.delete(id)
  }

  peer(id) {
    if (!this.peers.has(id)) this.peers.set(id, { info: null, streams: {}, volume: 1, screenVolume: 1, speaking: false })
    return this.peers.get(id)
  }

  presenceInfo() {
    return {
      did: deviceId,
      iid: instanceId,
      at: this.joinedAt,
      name: this.settings.name || 'Sem nome',
      muted: this.self.muted || this.self.deafened,
      deafened: this.self.deafened,
      cam: !!this.self.cam,
      screen: !!this.self.screen,
      screenAudio: !!this.self.screenInfo?.audio,
    }
  }

  broadcast() {
    this.presence?.send(this.presenceInfo()).catch(() => {})
    this.emit()
  }

  sendStreamsTo(peerId) {
    const target = peerId ? { target: peerId } : {}
    this.room.addStream(this.mic.stream, { ...target, metadata: { type: 'mic' } }).catch(() => {})
    if (this.self.cam) this.room.addStream(this.self.cam, { ...target, metadata: { type: 'cam' } }).catch(() => {})
    if (this.self.screen) this.room.addStream(this.self.screen, { ...target, metadata: { type: 'screen' } }).catch(() => {})
    setTimeout(() => this.applySenderParams(), 1500)
  }

  tick() {
    let changed = false
    for (const [id, p] of this.peers) {
      const speaking = !p.info?.muted && this.levels.level(id) > SPEAKING_DB
      if (speaking !== p.speaking) {
        p.speaking = speaking
        changed = true
      }
    }
    if (changed) this.emit()
  }

  setSelfSpeaking(open) {
    const speaking = open && !this.self.muted && !this.self.deafened
    if (speaking !== this.self.speaking) {
      this.self.speaking = speaking
      this.emit()
    }
  }

  // ---------- controls ----------
  setMuted(m) {
    this.self.muted = m
    if (!m && this.self.deafened) this.self.deafened = false
    this.mic.muted = this.self.muted || this.self.deafened
    this.broadcast()
  }

  setDeafened(d) {
    this.self.deafened = d
    this.mic.muted = this.self.muted || d
    this.broadcast()
  }

  setPeerVolume(id, v, kind = 'volume') {
    const p = this.peers.get(id)
    if (!p) return
    p[kind] = v
    this.emit()
  }

  updateSettings(settings) {
    this.settings = settings
    this.applySenderParams()
    const vt = this.self.screen?.getVideoTracks()[0]
    if (vt) {
      vt.contentHint = settings.screen.optimize === 'motion' ? 'motion' : 'detail'
      vt.applyConstraints(screenVideoConstraints(settings.screen)).catch(() => {})
      this.refreshScreenInfo()
    }
    const ct = this.self.cam?.getVideoTracks()[0]
    if (ct) {
      const want = settings.video.deviceId
      if (want && ct.getSettings().deviceId !== want) this.restartCam()
      else ct.applyConstraints(camConstraints(settings.video).video).catch(() => {})
    }
    this.broadcast()
  }

  // ---------- camera ----------
  async startCam() {
    if (this.self.cam) return
    const stream = await navigator.mediaDevices.getUserMedia(camConstraints(this.settings.video))
    this.self.cam = stream
    if (this.room) await this.room.addStream(stream, { metadata: { type: 'cam' } }).catch(() => {})
    setTimeout(() => this.applySenderParams(), 1500)
    this.broadcast()
  }

  stopCam() {
    const s = this.self.cam
    if (!s) return
    try {
      this.room?.removeStream(s)
    } catch {}
    s.getTracks().forEach((t) => t.stop())
    this.self.cam = null
    this.broadcast()
  }

  async restartCam() {
    this.stopCam()
    await this.startCam().catch(() => {})
  }

  // ---------- screen ----------
  async startScreen() {
    const s = this.settings.screen
    const stream = await navigator.mediaDevices.getDisplayMedia(displayMediaOptions(s))
    if (this.self.screen) this.stopScreen(false)
    const vt = stream.getVideoTracks()[0]
    vt.contentHint = s.optimize === 'motion' ? 'motion' : 'detail'
    vt.addEventListener('ended', () => {
      if (this.self.screen === stream) this.stopScreen()
    })
    this.self.screen = stream
    this.refreshScreenInfo()
    if (this.room) await this.room.addStream(stream, { metadata: { type: 'screen' } }).catch(() => {})
    setTimeout(() => this.applySenderParams(), 1500)
    this.broadcast()
  }

  refreshScreenInfo() {
    const stream = this.self.screen
    if (!stream) return
    const vt = stream.getVideoTracks()[0]
    const st = vt.getSettings()
    this.self.screenInfo = {
      surface: st.displaySurface || 'monitor',
      label: vt.label,
      audio: stream.getAudioTracks().length > 0,
      width: st.width,
      height: st.height,
      fps: Math.round(st.frameRate || 0),
    }
  }

  stopScreen(notify = true) {
    const s = this.self.screen
    if (!s) return
    try {
      this.room?.removeStream(s)
    } catch {}
    s.getTracks().forEach((t) => t.stop())
    this.self.screen = null
    this.self.screenInfo = null
    if (notify) this.broadcast()
  }

  // ---------- bitrate / quality on the wire ----------
  applySenderParams() {
    if (!this.room) return
    const { audio, video, screen } = this.settings
    const micTrack = this.mic.track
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
        let pref = null
        if (t === micTrack) want = { maxBitrate: audio.bitrate * 1000 }
        else if (camTrack && t === camTrack) want = { maxBitrate: video.bitrate * 1000, maxFramerate: video.fps }
        else if (scrTrack && t === scrTrack) {
          want = { maxFramerate: screen.fps }
          if (screen.bitrate) want.maxBitrate = screen.bitrate * 1000
          pref = screen.optimize === 'motion' ? 'maintain-framerate' : 'maintain-resolution'
        }
        if (!want) continue
        const p = sender.getParameters()
        if (!p.encodings?.length) continue
        const enc = p.encodings[0]
        let changed = false
        for (const k of ['maxBitrate', 'maxFramerate']) {
          if (enc[k] !== want[k]) {
            if (want[k] === undefined) delete enc[k]
            else enc[k] = want[k]
            changed = true
          }
        }
        if (pref && p.degradationPreference !== pref) {
          p.degradationPreference = pref
          changed = true
        }
        if (changed) {
          sender.setParameters(p).catch(() => {
            delete p.degradationPreference
            sender.setParameters(p).catch(() => {})
          })
        }
      }
    }
  }
}
