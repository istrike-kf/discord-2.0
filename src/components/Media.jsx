import { useEffect, useRef } from 'react'

export function Video({ stream, mirror, className = '', fit = 'cover' }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (el && el.srcObject !== stream) el.srcObject = stream || null
  }, [stream])
  return <video ref={ref} className={`video ${mirror ? 'mirror' : ''} ${className}`} style={{ objectFit: fit }} autoPlay playsInline muted />
}

export function RemoteAudio({ stream, volume = 1, muted, sinkId }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (el.srcObject !== stream) el.srcObject = stream || null
    el.play().catch(() => {})
  }, [stream])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.volume = Math.max(0, Math.min(1, volume))
    el.muted = !!muted
  }, [volume, muted])
  useEffect(() => {
    const el = ref.current
    if (el?.setSinkId && sinkId) el.setSinkId(sinkId === 'default' ? '' : sinkId).catch(() => {})
  }, [sinkId])
  return <audio ref={ref} autoPlay />
}
