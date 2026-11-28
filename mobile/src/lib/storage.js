import { createAsyncStorage } from '@react-native-async-storage/async-storage'

// Loaded once at startup, then read synchronously like localStorage
const db = createAsyncStorage('discord2')
const cache = new Map()

export async function loadStorage() {
  const keys = await db.getAllKeys()
  const values = await db.getMany(keys)
  for (const k of keys) if (values[k] != null) cache.set(k, values[k])
}

export const storage = {
  get(key, fallback) {
    const v = cache.get(key)
    if (v == null) return fallback
    try {
      return JSON.parse(v)
    } catch {
      return fallback
    }
  },
  set(key, value) {
    const s = JSON.stringify(value)
    cache.set(key, s)
    db.setItem(key, s).catch(() => {})
  },
  remove(key) {
    cache.delete(key)
    db.removeItem(key).catch(() => {})
  },
}
