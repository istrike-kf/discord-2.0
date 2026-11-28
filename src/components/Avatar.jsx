import { hue } from './Home.jsx'

export const STATUS = {
  online: { label: 'Disponível', color: 'var(--green)' },
  idle: { label: 'Ausente', color: '#f0b232' },
  dnd: { label: 'Não perturbe', color: 'var(--red)' },
}

/** Round photo (or initial on a colored circle) with an optional status dot. */
export default function Avatar({ name = '?', src, size = 32, status, speaking, className = '', onClick, title }) {
  const style = { '--hue': hue(name), width: size, height: size, fontSize: Math.round(size * 0.42) }
  return (
    <span className={`av ${speaking ? 'speaking' : ''} ${onClick ? 'clickable' : ''} ${className}`} style={style} onClick={onClick} title={title}>
      {src ? <img src={src} alt="" draggable="false" /> : (name || '?').trim().charAt(0).toUpperCase()}
      {status && STATUS[status] && <span className="av-dot" style={{ background: STATUS[status].color }} />}
    </span>
  )
}
