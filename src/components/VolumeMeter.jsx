import { useSyncExternalStore } from 'react'
import { levelStore } from '../lib/levelStore.js'

const pct = (db) => Math.max(0, Math.min(100, ((db + 100) / 100) * 100))

export default function VolumeMeter({ showThreshold, mode }) {
  const { level, open, threshold } = useSyncExternalStore(levelStore.subscribe, levelStore.get)
  const active = mode === 'off' ? level > -50 : open
  return (
    <div className="meter" aria-label="Nível do microfone">
      <div className={`meter-fill ${active ? 'on' : ''}`} style={{ width: `${pct(level)}%` }} />
      {showThreshold && <div className="meter-thr" style={{ left: `${pct(threshold)}%` }} />}
    </div>
  )
}
