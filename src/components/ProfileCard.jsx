import { useEffect } from 'react'
import Avatar, { STATUS } from './Avatar.jsx'
import { hue } from './Home.jsx'
import { XIcon } from './Icons.jsx'

/** Popup with someone's photo, name, status and "Sobre mim". */
export default function ProfileCard({ profile, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  if (!profile) return null
  const st = STATUS[profile.status] || STATUS.online
  const offline = profile.online === false
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="profile-card" role="dialog" aria-modal="true" aria-label={`Perfil de ${profile.name}`}>
        <div className="profile-banner" style={{ '--hue': hue(profile.name) }} />
        <button className="icon-btn close" onClick={onClose} aria-label="Fechar">
          <XIcon width="18" height="18" />
        </button>
        <div className="profile-body">
          <div className="profile-avatar">
            <Avatar name={profile.name} src={profile.avatar} size={88} status={offline ? null : profile.status || 'online'} />
          </div>
          <h2>
            {profile.name}
            {profile.self && <span className="muted"> (você)</span>}
          </h2>
          <div style={{ color: offline ? 'var(--muted)' : st.color }}>{offline ? 'Offline' : st.label}</div>
          {profile.bio && (
            <div className="profile-bio">
              <div className="section-label" style={{ padding: 0 }}>Sobre mim</div>
              <p>{profile.bio}</p>
            </div>
          )}
          {children}
        </div>
      </div>
    </div>
  )
}
