import { joinRoom } from 'trystero'
import { RTCPeerConnection } from 'react-native-webrtc'
import { APP_ID } from './config'
import { deviceId as getDeviceId, instanceId } from './identity'
import { storage } from './storage'

export const DEFAULT_TEXT = { id: 'chat-geral', name: 'geral', type: 'text' }
const MAX_PER_CHANNEL = 300
const MAX_TEXT = 2000
const SYNC_COUNT = 150

export const channelType = (c) => c.type || 'voice'

/** Every group has at least one text channel; it has a fixed id so all members agree. */
export function withDefaults(channels) {
  const list = Array.isArray(channels) ? channels.filter((c) => c && c.id && c.name) : []
  return list.some((c) => channelType(c) === 'text') ? list : [DEFAULT_TEXT, ...list]
}

const chatKey = (gid) => `d2-chat-${gid}`
const readKey = (gid) => `d2-read-${gid}`

const load = (key, fallback) => storage.get(key, fallback)
const save = (key, value) => storage.set(key, value)

const validMsg = (m) =>
  m && typeof m.id === 'string' && typeof m.ch === 'string' && typeof m.text === 'string' && typeof m.ts === 'number' && m.text.length <= MAX_TEXT

/**
 * Everything about a group that is not the voice call itself:
 * who is online and where, the shared list of channels, and text chat.
 * Everything travels peer to peer; chat history is kept in each member's
 * browser and exchanged when people meet online.
 */
export class GroupHub {
  constructor(group, profile, onChannels) {
    const pr = typeof profile === 'string' ? { name: profile } : profile || {}
    this.deviceId = getDeviceId()
    this.group = group
    this.onChannels = onChannels
    this.joinedAt = Date.now()
    this.me = { name: pr.name || 'Sem nome', avatar: pr.avatar || null, bio: pr.bio || '', status: pr.status || 'online', did: this.deviceId, iid: instanceId, at: this.joinedAt, channel: null, muted: false, deafened: false, cam: false, screen: false }
    this.listeners = new Set()
    this.msgListeners = new Set()
    this.selfId = null
    this.messages = load(chatKey(group.id), {}) // { [channelId]: Message[] }
    this.read = load(readKey(group.id), {}) // { [channelId]: timestamp }
    this.profiles = load(`d2-profiles-${group.id}`, {}) // { [deviceId]: { name, avatar, bio, status } } — people seen before
    this.typing = {} // { [channelId]: { [did]: { name, until } } }
    this.snapshot = this.build([])
  }

  subscribe = (fn) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  getSnapshot = () => this.snapshot

  /** Called for every new message from someone else: (message) => void */
  onMessage(fn) {
    this.msgListeners.add(fn)
    return () => this.msgListeners.delete(fn)
  }

  build(members) {
    const channels = withDefaults(this.channels?.get() || this.group.channels)
    const unread = {}
    for (const c of channels) {
      const last = this.read[c.id] || 0
      unread[c.id] = (this.messages[c.id] || []).filter((m) => m.ts > last && m.did !== this.deviceId).length
    }
    const now = Date.now()
    const typing = {}
    for (const [ch, who] of Object.entries(this.typing)) {
      typing[ch] = Object.values(who).filter((t) => t.until > now).map((t) => t.name)
    }
    return { members, channels, messages: this.messages, unread, typing, profiles: this.profiles }
  }

  emit() {
    let members = []
    if (this.members) {
      const all = this.members.getAll()
      const byDevice = new Map()
      for (const [uid, v] of Object.entries(all)) {
        const meta = this.members.getMeta(uid)
        const self = uid === this.selfId
        if (!self && meta && (!meta.online || meta.removed)) continue
        if (!self && v?.did === this.deviceId) continue // another copy of me
        const m = { uid, ...v, self }
        const key = v?.did || uid
        const prev = byDevice.get(key)
        // Same device seen twice (ghost copy): keep the newest
        if (!prev || (m.at || 0) > (prev.at || 0) || m.self) byDevice.set(key, m)
      }
      members = [...byDevice.values()]
      if (this.selfId && !members.some((m) => m.self)) members.push({ uid: this.selfId, ...this.me, self: true })
    }
    this.rememberProfiles(members)
    this.snapshot = this.build(members)
    this.listeners.forEach((fn) => fn())
  }

  rememberProfiles(members) {
    let changed = false
    for (const m of members) {
      if (!m.did) continue
      const prev = this.profiles[m.did]
      const next = { name: String(m.name || '?').slice(0, 40), avatar: typeof m.avatar === 'string' && m.avatar.startsWith('data:image/') ? m.avatar : null, bio: String(m.bio || '').slice(0, 190), status: m.status || 'online' }
      if (!prev || prev.name !== next.name || prev.avatar !== next.avatar || prev.bio !== next.bio || prev.status !== next.status) {
        this.profiles = { ...this.profiles, [m.did]: next }
        changed = true
      }
    }
    if (changed) save(`d2-profiles-${this.group.id}`, this.profiles)
  }

  join() {
    const room = joinRoom({ appId: APP_ID, password: this.group.secret, identity: 'none', rtcPolyfill: RTCPeerConnection }, `g:${this.group.id}`)
    this.room = room
    this.members = room.makeUserState('member', this.me, { maxBytes: 32768 })
    this.channels = room.makeState('channels', this.group.channels)
    this.members.onChange(() => this.emit())
    this.channels.onChange((list) => {
      if (Array.isArray(list) && list.length) this.onChannels?.(list)
      this.emit()
    })
    room.onUserLeave(() => this.emit())
    // Diagnostics (visible in `adb logcat -s ReactNativeJS`)
    const tag = `[hub ${this.group.id.slice(0, 4)}]`
    room.onPeerJoin(({ peerId }) => console.log(tag, 'peer join', peerId))
    room.onPeerLeave(({ peerId }) => console.log(tag, 'peer leave', peerId))
    room.onError((e) => console.log(tag, 'room error', e.code, e.message))
    this.members.onChange((v, ctx) => console.log(tag, 'member', ctx?.self ? 'self' : 'remote', v?.name, ctx?.online))
    room.getSelf().then((s) => {
      this.selfId = s.userId
      this.emit()
    })

    // ---- chat ----
    this.msgAction = room.makeAction('msg')
    this.syncAction = room.makeAction('sync')
    this.delAction = room.makeAction('del')
    this.typingAction = room.makeAction('typing')

    this.msgAction.onMessage((m) => {
      console.log('[hub] msg', m?.name, validMsg(m))
      if (!validMsg(m)) return
      if (this.addMessages([m])) this.msgListeners.forEach((fn) => fn(m))
    })
    this.syncAction.onMessage((list) => {
      console.log('[hub] sync', Array.isArray(list) ? list.length : typeof list)
      if (Array.isArray(list)) this.addMessages(list.filter(validMsg))
    })
    this.delAction.onMessage((d) => this.removeMessage(d?.ch, d?.id, d?.did))
    this.typingAction.onMessage((t) => {
      if (!t || typeof t.ch !== 'string' || t.did === this.deviceId) return
      this.typing[t.ch] = { ...(this.typing[t.ch] || {}), [t.did]: { name: String(t.name).slice(0, 40), until: Date.now() + 4000 } }
      this.emit()
      setTimeout(() => this.emit(), 4100)
    })
    // When someone comes online, trade recent history so both sides catch up
    room.onPeerJoin(({ peerId }) => {
      const recent = Object.values(this.messages).flatMap((list) => list.slice(-SYNC_COUNT))
      if (recent.length) this.syncAction.send(recent, { target: peerId }).catch(() => {})
    })
    // Bad connections drop messages: every so often, resend the last few minutes.
    // Receivers ignore what they already have (same id).
    this.resync = setInterval(() => {
      if (!Object.keys(this.room.getPeers()).length) return
      const since = Date.now() - 10 * 60 * 1000
      const fresh = Object.values(this.messages).flatMap((list) => list.filter((m) => m.ts > since).slice(-30))
      if (fresh.length) this.syncAction.send(fresh).catch(() => {})
    }, 20000)

    this.members.set(this.me).catch(() => {})
    this.emit()
  }

  addMessages(list) {
    // Always build new arrays: screens only re-render when the data is a new object
    const next = { ...this.messages }
    const touched = new Set()
    let added = false
    for (const m of list) {
      if (!touched.has(m.ch)) {
        next[m.ch] = [...(next[m.ch] || [])]
        touched.add(m.ch)
      }
      const arr = next[m.ch]
      if (arr.some((x) => x.id === m.id)) continue
      arr.push({ id: m.id, ch: m.ch, did: String(m.did || ''), name: String(m.name || '?').slice(0, 40), text: m.text, ts: Math.min(m.ts, Date.now() + 60000) })
      added = true
    }
    if (!added) return false
    for (const ch of touched) {
      next[ch].sort((a, b) => a.ts - b.ts)
      if (next[ch].length > MAX_PER_CHANNEL) next[ch] = next[ch].slice(-MAX_PER_CHANNEL)
    }
    this.messages = next
    save(chatKey(this.group.id), this.messages)
    this.emit()
    return true
  }

  removeMessage(ch, id, did) {
    const arr = this.messages[ch]
    if (!arr) return
    const m = arr.find((x) => x.id === id)
    if (!m || m.did !== did) return // only the author can delete
    this.messages = { ...this.messages, [ch]: arr.filter((x) => x.id !== id) }
    save(chatKey(this.group.id), this.messages)
    this.emit()
  }

  send(ch, text) {
    const t = text.trim().slice(0, MAX_TEXT)
    if (!t) return
    const m = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, ch, did: this.deviceId, name: this.me.name, text: t, ts: Date.now() }
    this.addMessages([m])
    this.markRead(ch)
    this.msgAction?.send(m).catch(() => {})
  }

  deleteMessage(ch, id) {
    this.removeMessage(ch, id, this.deviceId)
    this.delAction?.send({ ch, id, did: this.deviceId }).catch(() => {})
  }

  sendTyping(ch) {
    const now = Date.now()
    if (this.lastTyping && now - this.lastTyping < 2500) return
    this.lastTyping = now
    this.typingAction?.send({ ch, did: this.deviceId, name: this.me.name }).catch(() => {})
  }

  markRead(ch) {
    const last = (this.messages[ch] || []).at(-1)?.ts || Date.now()
    if ((this.read[ch] || 0) >= last) return
    this.read = { ...this.read, [ch]: last }
    save(readKey(this.group.id), this.read)
    this.emit()
  }

  setMe(patch) {
    const next = { ...this.me, ...patch }
    if (JSON.stringify(next) === JSON.stringify(this.me)) return
    this.me = next
    this.members?.set(next).catch(() => {})
    this.emit()
  }

  setChannels(list) {
    this.channels?.set(list).catch(() => {})
    this.onChannels?.(list)
    this.emit()
  }

  leave() {
    clearInterval(this.resync)
    this.room?.leave().catch(() => {})
    this.listeners.clear()
    this.msgListeners.clear()
  }
}
