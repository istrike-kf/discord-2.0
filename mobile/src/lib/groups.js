import { storage } from './storage'
import { PUBLIC_URL } from './config'

// Same group/invite format as the website
const KEY = 'd2-groups-v1'
const rand = (n) => {
  const a = new Uint8Array(n)
  crypto.getRandomValues(a)
  return [...a].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('')
}

export const loadGroups = () => {
  const list = storage.get(KEY, [])
  return Array.isArray(list) ? list : []
}
export const saveGroups = (list) => storage.set(KEY, list)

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

// UTF-8 safe base64url (same bytes as the website's btoa(unescape(encodeURIComponent(s))))
const b64u = (str) => {
  let bin = ''
  for (const b of new TextEncoder().encode(str)) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const unb64u = (s) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

export function inviteLink(g) {
  return `${PUBLIC_URL}/#/convite/${b64u(JSON.stringify({ i: g.id, s: g.secret, n: g.name, c: g.channels }))}`
}

export function parseInvite(text) {
  const m = String(text).match(/convite\/([A-Za-z0-9_-]+)/)
  if (!m) return null
  try {
    const d = JSON.parse(unb64u(m[1]))
    if (!d.i || !d.s || !d.n) return null
    return { id: d.i, secret: d.s, name: d.n, channels: Array.isArray(d.c) && d.c.length ? d.c : [{ id: 'geral', name: 'Geral' }], createdAt: Date.now() }
  } catch {
    return null
  }
}
