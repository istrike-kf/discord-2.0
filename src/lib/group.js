import { joinRoom } from 'trystero'
import { APP_ID } from './config.js'

/**
 * The "lobby" of a group: who is online, which voice channel each person is in,
 * and the shared list of channels. Separate from the voice call itself.
 */
export class GroupHub {
  constructor(group, name, onChannels) {
    this.group = group
    this.onChannels = onChannels
    this.me = { name: name || 'Sem nome', channel: null, muted: false, deafened: false, cam: false, screen: false }
    this.listeners = new Set()
    this.selfId = null
    this.snapshot = { members: [], channels: group.channels }
  }

  subscribe = (fn) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  getSnapshot = () => this.snapshot

  emit() {
    const all = this.members.getAll()
    const members = Object.entries(all)
      .filter(([uid]) => {
        const meta = this.members.getMeta(uid)
        return uid === this.selfId || !meta || (meta.online && !meta.removed)
      })
      .map(([uid, v]) => ({ uid, ...v, self: uid === this.selfId }))
    if (this.selfId && !members.some((m) => m.self)) members.push({ uid: this.selfId, ...this.me, self: true })
    this.snapshot = { members, channels: this.channels.get() || this.group.channels }
    this.listeners.forEach((fn) => fn())
  }

  join() {
    const room = joinRoom({ appId: APP_ID, password: this.group.secret, identity: 'none' }, `g:${this.group.id}`)
    this.room = room
    this.members = room.makeUserState('member', this.me)
    this.channels = room.makeState('channels', this.group.channels)
    this.members.onChange(() => this.emit())
    this.channels.onChange((list) => {
      if (Array.isArray(list) && list.length) this.onChannels?.(list)
      this.emit()
    })
    room.onUserLeave(() => this.emit())
    room.getSelf().then((s) => {
      this.selfId = s.userId
      this.emit()
    })
    this.members.set(this.me).catch(() => {})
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
    this.channels.set(list).catch(() => {})
    this.onChannels?.(list)
    this.emit()
  }

  leave() {
    this.room?.leave().catch(() => {})
    this.listeners.clear()
  }
}
