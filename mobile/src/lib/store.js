import { useSyncExternalStore } from 'react'
import { DeviceEventEmitter, NativeModules, PermissionsAndroid, Platform } from 'react-native'
import { loadStorage } from './storage'
import { loadSettings, saveSettings } from './settings'
import { createGroup, loadGroups, parseInvite, saveGroups } from './groups'
import { GroupHub } from './group'
import { Call } from './call'

const D2Call = NativeModules.D2Call

/**
 * App-wide state: settings, groups, the live group hubs and the current call.
 * Screens read it with useApp() and call the methods below.
 */
class AppStore {
  state = { ready: false, settings: null, groups: [], call: null, voice: null, joining: false, toast: null }
  listeners = new Set()
  hubs = new Map() // gid -> { hub, refs }

  subscribe = (fn) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  getSnapshot = () => this.state
  set(patch) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((fn) => fn())
  }

  async init() {
    await loadStorage()
    this.set({ ready: true, settings: loadSettings(), groups: loadGroups() })
    DeviceEventEmitter.addListener('D2Hangup', () => this.leaveCall())
  }

  notify(msg) {
    this.set({ toast: msg })
    clearTimeout(this.toastTimer)
    this.toastTimer = setTimeout(() => this.set({ toast: null }), 4000)
  }

  // ---------- settings ----------
  /** What other people see about me. */
  profile(settings = this.state.settings) {
    return { name: settings.name, avatar: settings.profile.avatar, bio: settings.profile.bio, status: settings.profile.status }
  }

  updateSettings(fn) {
    const prev = this.state.settings
    const next = fn(prev)
    saveSettings(next)
    this.set({ settings: next })
    this.state.call?.updateSettings(next)
    if (next.name !== prev?.name || next.profile !== prev?.profile) {
      for (const { hub } of this.hubs.values()) hub.setMe(this.profile(next))
    }
  }

  // ---------- groups ----------
  setGroups(fn) {
    const next = fn(this.state.groups)
    saveGroups(next)
    this.set({ groups: next })
  }
  createGroup(name) {
    const g = createGroup(name)
    this.setGroups((l) => [...l, g])
    return g
  }
  joinInvite(text) {
    const g = parseInvite(text)
    if (!g) return null
    this.setGroups((l) => (l.some((x) => x.id === g.id) ? l : [...l, g]))
    return g
  }
  leaveGroup(gid) {
    if (this.state.voice?.gid === gid) this.leaveCall()
    this.setGroups((l) => l.filter((g) => g.id !== gid))
  }
  group(gid) {
    return this.state.groups.find((g) => g.id === gid)
  }

  /** Keeps a group's hub alive while something uses it; returns the hub. */
  acquireHub(gid) {
    let entry = this.hubs.get(gid)
    if (!entry) {
      const g = this.group(gid)
      if (!g) return null
      const hub = new GroupHub(g, this.profile(), (channels) => this.setGroups((l) => l.map((x) => (x.id === gid ? { ...x, channels } : x))))
      hub.join()
      entry = { hub, refs: 0 }
      this.hubs.set(gid, entry)
    }
    entry.refs++
    return entry.hub
  }
  releaseHub(gid) {
    const entry = this.hubs.get(gid)
    if (!entry) return
    entry.refs--
    // Keep it a moment so quick back-and-forth navigation doesn't reconnect
    setTimeout(() => {
      if (entry.refs <= 0 && this.hubs.get(gid) === entry) {
        entry.hub.leave()
        this.hubs.delete(gid)
      }
    }, 15000)
  }
  hub(gid) {
    return this.hubs.get(gid)?.hub || null
  }

  // ---------- voice ----------
  async ensurePermissions(kinds) {
    if (Platform.OS !== 'android') return true
    const map = { mic: PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, cam: PermissionsAndroid.PERMISSIONS.CAMERA }
    const wanted = kinds.map((k) => map[k])
    if (Platform.Version >= 31) wanted.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT)
    const res = await PermissionsAndroid.requestMultiple(wanted)
    return kinds.every((k) => res[map[k]] === PermissionsAndroid.RESULTS.GRANTED)
  }

  async joinVoice(gid, channel) {
    if (this.state.joining) return false
    const v = this.state.voice
    if (v && v.gid === gid && v.chId === channel.id) return true
    const g = this.group(gid)
    if (!g) return false
    this.set({ joining: true })
    try {
      if (!(await this.ensurePermissions(['mic']))) {
        this.notify('Sem permissão de microfone. Libere nas configurações do Android.')
        return false
      }
      if (this.state.call) await this.endCall()
      const call = new Call({ roomId: `${g.id}:${channel.id}`, password: g.secret, settings: this.state.settings })
      call.onReplaced = () => {
        this.endCall()
        this.notify('Você entrou nessa chamada em outro aparelho/janela.')
      }
      await call.join()
      const hub = this.acquireHub(gid)
      hub?.setMe({ channel: channel.id, muted: false, deafened: false, cam: false, screen: false })
      this.callSync = call.subscribe(() => {
        const { self } = call.getSnapshot()
        hub?.setMe({ muted: self.muted || self.deafened, deafened: self.deafened, cam: !!self.cam, screen: !!self.screen })
      })
      this.set({ call, voice: { gid, chId: channel.id, label: `${channel.name} / ${g.name}` } })
      D2Call?.start(`Em chamada · ${channel.name}`, `${g.name} — toque para voltar`)
      return true
    } catch (e) {
      this.notify(e?.message || 'Não deu pra entrar na chamada.')
      return false
    } finally {
      this.set({ joining: false })
    }
  }

  async endCall() {
    const { call, voice } = this.state
    this.set({ call: null, voice: null })
    this.callSync?.()
    this.callSync = null
    if (voice) {
      this.hub(voice.gid)?.setMe({ channel: null, muted: false, deafened: false, cam: false, screen: false })
      this.releaseHub(voice.gid)
    }
    D2Call?.stop()
    await call?.leave()
  }

  leaveCall = () => this.endCall()
}

export const store = new AppStore()

export function useApp() {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}

const noop = () => () => {}
const none = () => null
/** Subscribe to any object with subscribe/getSnapshot (hub, call). */
export function useLive(obj) {
  return useSyncExternalStore(obj ? obj.subscribe : noop, obj ? obj.getSnapshot : none)
}
