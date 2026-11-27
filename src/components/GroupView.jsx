import { useState, useSyncExternalStore } from 'react'
import CallView from './CallView.jsx'
import { hue } from './Home.jsx'
import { GearIcon, HeadOffIcon, LinkIcon, MicOffIcon, VolumeIcon, XIcon } from './Icons.jsx'

export default function GroupView({ group, hub, call, channelId, settings, update, invite, onJoinChannel, onLeaveCall, onBack, onAddChannel, onRemoveChannel, onLeaveGroup, openSettings, notify }) {
  const snap = useSyncExternalStore(hub.subscribe, hub.getSnapshot)
  const [adding, setAdding] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const channels = snap.channels
  const current = channels.find((c) => c.id === channelId)
  const lobby = snap.members.filter((m) => !m.channel || !channels.some((c) => c.id === m.channel))

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(invite)
      notify('Convite copiado! Quem abrir esse link entra no grupo.')
    } catch {
      notify(invite)
    }
  }

  const sidebar = (
    <aside className={`sidebar ${drawer ? 'open' : ''}`}>
      <div className="side-head">
        <button className="icon-btn plain" onClick={onBack} aria-label="Voltar para os grupos" title="Seus grupos">
          ←
        </button>
        <strong className="side-title">{group.name}</strong>
        <button className="icon-btn plain drawer-close" onClick={() => setDrawer(false)} aria-label="Fechar">
          <XIcon width="18" height="18" />
        </button>
      </div>

      <button className="btn primary sm invite" onClick={copyInvite}>
        <LinkIcon width="16" height="16" /> Convidar amigos
      </button>

      <div className="side-section">
        <div className="side-label">
          <span>Canais de voz</span>
          <button className="icon-btn plain small" onClick={() => setShowAdd(!showAdd)} aria-label="Criar canal" title="Criar canal">
            +
          </button>
        </div>
        {showAdd && (
          <form
            className="add-channel"
            onSubmit={(e) => {
              e.preventDefault()
              if (adding.trim()) {
                onAddChannel(adding)
                setAdding('')
                setShowAdd(false)
              }
            }}
          >
            <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="Nome do canal" maxLength={40} autoFocus />
          </form>
        )}
        {channels.map((c) => {
          const inside = snap.members.filter((m) => m.channel === c.id)
          return (
            <div key={c.id} className="channel-wrap">
              <div className={`channel ${c.id === channelId ? 'on' : ''}`}>
                <button
                  className="channel-btn"
                  onClick={() => {
                    setDrawer(false)
                    if (c.id !== channelId) onJoinChannel(c)
                  }}
                >
                  <VolumeIcon width="17" height="17" />
                  <span>{c.name}</span>
                </button>
                {channels.length > 1 && inside.length === 0 && (
                  <button className="channel-del" onClick={() => confirm(`Apagar o canal "${c.name}" para todo mundo?`) && onRemoveChannel(c.id)} aria-label={`Apagar canal ${c.name}`} title="Apagar canal">
                    <XIcon width="14" height="14" />
                  </button>
                )}
              </div>
              {inside.map((m) => (
                <Member key={m.uid} m={m} />
              ))}
            </div>
          )
        })}
      </div>

      <div className="side-section">
        <div className="side-label">
          <span>Online fora de canal · {lobby.length}</span>
        </div>
        {lobby.map((m) => (
          <Member key={m.uid} m={m} />
        ))}
      </div>

      <div className="side-foot">
        <span className="member-avatar" style={{ '--hue': hue(settings.name) }}>{settings.name.charAt(0).toUpperCase()}</span>
        <strong className="grow ellipsis">{settings.name}</strong>
        <button className="icon-btn plain" onClick={() => openSettings('voz')} aria-label="Configurações" title="Configurações">
          <GearIcon width="18" height="18" />
        </button>
      </div>
      <button className="link-btn" onClick={() => confirm(`Sair do grupo "${group.name}"? Você vai precisar de um convite pra voltar.`) && onLeaveGroup()}>
        Sair do grupo
      </button>
    </aside>
  )

  const menuBtn = (
    <button className="btn ghost sm drawer-btn" onClick={() => setDrawer(true)}>
      ☰ Canais
    </button>
  )

  return (
    <div className={`group-layout ${call ? 'in-call' : ''}`}>
      {sidebar}
      {drawer && <div className="drawer-backdrop" onClick={() => setDrawer(false)} />}
      <section className="group-main">
        {call ? (
          <CallView
            call={call}
            settings={settings}
            update={update}
            title={current ? current.name : 'Canal'}
            link={invite}
            linkLabel="Convidar"
            headerExtra={menuBtn}
            onLeave={onLeaveCall}
            openSettings={openSettings}
            notify={notify}
          />
        ) : (
          <div className="welcome">
            <span className="group-avatar xl" style={{ '--hue': hue(group.name) }}>{group.name.charAt(0).toUpperCase()}</span>
            <h2>{group.name}</h2>
            <p className="muted">{snap.members.length} {snap.members.length === 1 ? 'pessoa online' : 'pessoas online'}. Escolha um canal de voz para entrar.</p>
            <div className="welcome-channels">
              {channels.map((c) => (
                <button key={c.id} className="btn ghost" onClick={() => onJoinChannel(c)}>
                  <VolumeIcon width="17" height="17" /> {c.name}
                  {snap.members.filter((m) => m.channel === c.id).length > 0 && <span className="pill">{snap.members.filter((m) => m.channel === c.id).length}</span>}
                </button>
              ))}
            </div>
            <button className="btn primary" onClick={copyInvite}>
              <LinkIcon /> Copiar convite do grupo
            </button>
          </div>
        )}
      </section>
    </div>
  )
}

function Member({ m }) {
  return (
    <div className="member">
      <span className="member-avatar" style={{ '--hue': hue(m.name) }}>{(m.name || '?').charAt(0).toUpperCase()}</span>
      <span className="ellipsis grow">
        {m.name}
        {m.self && <span className="muted"> (você)</span>}
      </span>
      {m.screen && <span className="live-badge">AO VIVO</span>}
      {m.muted && <MicOffIcon width="14" height="14" className="tile-icon" />}
      {m.deafened && <HeadOffIcon width="14" height="14" className="tile-icon" />}
    </div>
  )
}
