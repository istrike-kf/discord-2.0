import { useCallback, useEffect, useState } from 'react'

export function useDevices() {
  const [devices, setDevices] = useState({ audioinput: [], audiooutput: [], videoinput: [] })
  const refresh = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    const list = await navigator.mediaDevices.enumerateDevices()
    const out = { audioinput: [], audiooutput: [], videoinput: [] }
    let n = { audioinput: 0, audiooutput: 0, videoinput: 0 }
    for (const d of list) {
      if (!out[d.kind] || !d.deviceId) continue
      n[d.kind]++
      out[d.kind].push({ id: d.deviceId, label: d.label || `${KIND[d.kind]} ${n[d.kind]}` })
    }
    setDevices(out)
  }, [])
  useEffect(() => {
    refresh()
    navigator.mediaDevices?.addEventListener('devicechange', refresh)
    return () => navigator.mediaDevices?.removeEventListener('devicechange', refresh)
  }, [refresh])
  return [devices, refresh]
}

const KIND = { audioinput: 'Microfone', audiooutput: 'Saída', videoinput: 'Câmera' }
