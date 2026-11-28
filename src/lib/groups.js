// Groups live in each member's browser. The invite link carries everything
// needed to join (id, secret, name, channels) inside the URL hash, which is
// never sent to any server.
import { appOrigin } from './native.js'

const KEY = 'd2-groups-v1'

const rand = (n) => {
  const a = new Uint8Array(n)
  crypto.getRandomValues(a)
  return [...a].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('')
}

export function loadGroups() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function saveGroups(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {}
}

export function newChannel(name, type = 'voice') {
  const clean = name.trim().slice(0, 40)
  return { id: rand(6), name: type === 'text' ? clean.toLowerCase().replace(/\s+/g, '-') : clean, type }
}

export function createGroup(name) {
  return {
    id: rand(10),
    secret: rand(24),
    name: name.trim().slice(0, 40),
    channels: [
      { id: 'chat-geral', name: 'geral', type: 'text' },
      { id: 'geral', name: 'Geral', type: 'voice' },
      { id: 'jogos', name: 'Jogos', type: 'voice' },
    ],
    createdAt: Date.now(),
  }
}

const b64 = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64 = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))

export function inviteLink(g) {
  const payload = b64(JSON.stringify({ i: g.id, s: g.secret, n: g.name, c: g.channels }))
  return `${appOrigin()}/#/convite/${payload}`
}

export function parseInvite(text) {
  const m = String(text).match(/convite\/([A-Za-z0-9_-]+)/)
  if (!m) return null
  try {
    const d = JSON.parse(unb64(m[1]))
    if (!d.i || !d.s || !d.n) return null
    return { id: d.i, secret: d.s, name: d.n, channels: Array.isArray(d.c) && d.c.length ? d.c : [{ id: 'geral', name: 'Geral' }], createdAt: Date.now() }
  } catch {
    return null
  }
}
