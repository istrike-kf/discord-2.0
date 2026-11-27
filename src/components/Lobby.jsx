import { useState } from 'react'
import { GearIcon } from './Icons.jsx'

const WORDS = ['lula', 'jaca', 'capivara', 'tatu', 'boto', 'arara', 'mico', 'sabia', 'tucano', 'quati', 'pipoca', 'coxinha']
const randomRoom = () => `${WORDS[Math.floor(Math.random() * WORDS.length)]}-${Math.random().toString(36).slice(2, 6)}`

export default function Lobby({ settings, joining, onJoin, openSettings }) {
  const fromHash = decodeURIComponent(location.hash.slice(1))
  const [name, setName] = useState(settings.name)
  const [room, setRoom] = useState(fromHash || randomRoom())
  const [password, setPassword] = useState('')

  const submit = (e) => {
    e.preventDefault()
    if (!name.trim() || !room.trim()) return
    onJoin({ name: name.trim(), room: room.trim().toLowerCase(), password })
  }

  return (
    <main className="lobby">
      <form className="card lobby-card" onSubmit={submit}>
        <div className="brand">
          <span className="brand-dot" />
          <h1>Discord 2.0</h1>
        </div>
        <p className="muted">Chamada de voz e compartilhamento de tela direto entre vocês, sem servidor no meio.</p>

        <label className="field">
          <span>Seu nome</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Como os outros vão te ver" maxLength={32} required autoFocus={!settings.name} />
        </label>

        <label className="field">
          <span>Sala</span>
          <input value={room} onChange={(e) => setRoom(e.target.value)} placeholder="nome-da-sala" maxLength={64} required />
          <small className="muted">Quem entrar com o mesmo nome de sala cai na mesma chamada.</small>
        </label>

        <label className="field">
          <span>Senha da sala <em className="muted">(opcional)</em></span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Só entra quem souber" autoComplete="off" />
        </label>

        <div className="row gap">
          <button type="button" className="btn ghost" onClick={() => openSettings('voz')}>
            <GearIcon /> Configurar áudio e vídeo
          </button>
          <button type="submit" className="btn primary grow" disabled={joining}>
            {joining ? 'Entrando…' : 'Entrar na sala'}
          </button>
        </div>
      </form>
    </main>
  )
}
