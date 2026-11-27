import { useState } from 'react'
import { GearIcon, LinkIcon } from './Icons.jsx'
import { useInstall } from '../lib/useInstall.js'
import { APK_URL, isNative } from '../lib/native.js'

const WORDS = ['lula', 'jaca', 'capivara', 'tatu', 'boto', 'arara', 'mico', 'sabia', 'tucano', 'quati', 'pipoca', 'coxinha']
const randomRoom = () => `${WORDS[Math.floor(Math.random() * WORDS.length)]}-${Math.random().toString(36).slice(2, 6)}`

export default function Home({ name, setName, groups, onOpenGroup, onCreateGroup, onJoinInvite, onQuickRoom, openSettings, joining, initialRoom }) {
  const [groupName, setGroupName] = useState('')
  const [invite, setInvite] = useState('')
  const [room, setRoom] = useState(initialRoom || randomRoom())
  const [password, setPassword] = useState('')
  const [quick, setQuick] = useState(!!initialRoom)
  const needName = !name.trim()
  const app = useInstall()

  return (
    <main className="home">
      <div className="home-inner">
        <header className="brand">
          <span className="brand-dot" />
          <h1>Discord 2.0</h1>
          <button className="btn ghost sm push" onClick={() => openSettings('voz')}>
            <GearIcon /> Áudio e vídeo
          </button>
        </header>

        {!isNative && app.android && (
          <div className="install-banner">
            <img src="/icons/icon-192.png" alt="" width="40" height="40" style={{ borderRadius: 10 }} />
            <p>
              <strong>App para Android</strong>
              <br />
              <span className="muted">Baixe o APK, abra o arquivo e toque em “Instalar”.</span>
            </p>
            <a className="btn primary sm" href={APK_URL}>
              Baixar
            </a>
          </div>
        )}
        {!isNative && !app.android && !app.installed && app.canPrompt && (
          <div className="install-banner">
            <img src="/icons/icon-192.png" alt="" width="40" height="40" style={{ borderRadius: 10 }} />
            <p>
              <strong>Instale o app</strong>
              <br />
              <span className="muted">Fica no seu computador e abre numa janela própria.</span>
            </p>
            <button className="btn primary sm" onClick={app.install}>
              Instalar
            </button>
          </div>
        )}

        <section className="card pad stack">
          <label className="field">
            <span>Seu nome</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Como os outros vão te ver" maxLength={32} autoFocus={needName} />
          </label>
        </section>

        <section className="stack">
          <h2 className="section-title">Seus grupos</h2>
          {groups.length === 0 && <p className="muted">Você ainda não está em nenhum grupo. Crie um ou cole um convite.</p>}
          <div className="group-list">
            {groups.map((g) => (
              <button key={g.id} className="group-card" onClick={() => onOpenGroup(g)} disabled={needName} title={needName ? 'Coloque seu nome primeiro' : ''}>
                <span className="group-avatar" style={{ '--hue': hue(g.name) }}>{g.name.charAt(0).toUpperCase()}</span>
                <span className="group-meta">
                  <strong>{g.name}</strong>
                  <span className="muted small">{g.channels.length} canais de voz</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <div className="grid2">
          <form
            className="card pad stack"
            onSubmit={(e) => {
              e.preventDefault()
              if (groupName.trim()) onCreateGroup(groupName)
            }}
          >
            <h3>Criar grupo</h3>
            <input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Nome do grupo" maxLength={40} />
            <button className="btn primary" disabled={needName || !groupName.trim()}>Criar</button>
          </form>

          <form
            className="card pad stack"
            onSubmit={(e) => {
              e.preventDefault()
              if (onJoinInvite(invite)) setInvite('')
            }}
          >
            <h3>Entrar com convite</h3>
            <input value={invite} onChange={(e) => setInvite(e.target.value)} placeholder="Cole o link de convite aqui" />
            <button className="btn ghost" disabled={needName || !invite.trim()}>
              <LinkIcon /> Entrar no grupo
            </button>
          </form>
        </div>

        <section className="card pad stack">
          <button type="button" className="disclosure" onClick={() => setQuick(!quick)} aria-expanded={quick}>
            <h3>Chamada rápida sem grupo</h3>
            <span className="muted">{quick ? '−' : '+'}</span>
          </button>
          {quick && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                if (room.trim()) onQuickRoom({ room: room.trim().toLowerCase(), password })
              }}
            >
              <div className="grid2">
                <label className="field">
                  <span>Sala</span>
                  <input value={room} onChange={(e) => setRoom(e.target.value)} maxLength={64} />
                </label>
                <label className="field">
                  <span>Senha (opcional)</span>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" />
                </label>
              </div>
              <small className="muted">Quem entrar com o mesmo nome de sala cai na mesma chamada.</small>
              <button className="btn primary" disabled={needName || joining}>{joining ? 'Entrando…' : 'Entrar na sala'}</button>
            </form>
          )}
        </section>
      </div>
    </main>
  )
}

export function hue(name = '') {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}
