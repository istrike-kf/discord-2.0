import { useEffect, useState } from 'react'

// Captures Chrome's install prompt so the app can offer its own "Instalar" button.
let deferred = null
const listeners = new Set()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e
    listeners.forEach((fn) => fn())
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    listeners.forEach((fn) => fn())
  })
}

const standalone = () => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true)
const isAndroid = () => /android/i.test(navigator.userAgent)

export function useInstall() {
  const [, force] = useState(0)
  useEffect(() => {
    const fn = () => force((n) => n + 1)
    listeners.add(fn)
    return () => listeners.delete(fn)
  }, [])
  return {
    installed: standalone(),
    canPrompt: !!deferred,
    android: isAndroid(),
    async install() {
      if (!deferred) return
      deferred.prompt()
      await deferred.userChoice.catch(() => {})
      deferred = null
      listeners.forEach((fn) => fn())
    },
  }
}
