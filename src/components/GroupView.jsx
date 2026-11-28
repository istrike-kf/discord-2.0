import { useEffect, useState, useSyncExternalStore } from 'react'
import CallView from './CallView.jsx'
import ChatView from './ChatView.jsx'
import Avatar from './Avatar.jsx'
import ProfileCard from './ProfileCard.jsx'
import { hue } from './Home.jsx'
import { channelType } from '../lib/group.js'
import { sounds } from '../lib/sounds.js'
import {
  ChevronIcon, GearIcon, HashIcon, HeadIcon, HeadOffIcon, HomeIcon, LinkIcon, MenuIcon,
  MicIcon, MicOffIcon, PencilIcon, PhoneOffIcon, PlusIcon, UsersIcon, VolumeIcon, XIcon,
} from './Icons.jsx'

const noop = () => () => {}
const nullSnap = () => null

export default function GroupView(props) {
  const { groups, group, hub, voiceHub, call, voice, viewId, settings, update, invite, onSelect, onJoinVoice, onLeaveCall, onAddChannel, onRemoveChannel, onLeaveGroup, onHome, onOpenGroup, openSettings, notify } = props
  const snap = useSyncExternalStore(hub.subscribe, hub.getSnapshot)
  const callSnap = useSyncExternalStore(call ? call.subscribe : noop, call ? call.getSnapshot : nullSnap)
  const [drawer, setDrawer] = useState(false)
  const [showMembers, setShowMembers] = useState(() => window.innerWidth > 1100)
  const [adding, setAdding] = useState(null) // 'text' | 'voice' | null
  const [newName, setNewName] = useState('')
  const [menu, setMenu] = useState(false)
  const [fold, setFold] = useState({})
  const [tip, setTip] = useState(null)
  const railTip = (e) => {
    const b = e.target.closest('[data-tip]')
    if (!b) return setTip(null)
    const r = b.getBoundingClientRect()
    setTip({ text: b.dataset.tip, y: r.top + r.height / 2 })
  }
  const [profile, setProfile] = useState(null)

  const channels = snap.channels
  const text = channels.filter((c) => channelType(c) === 'text')
  const voiceChannels = channels.filter((c) => channelType(c) === 'voice')
  const view = channels.find((c) => c.id === viewId) || text[0]
  const inThisGroup = voice && voice.gid === group.id
  const voiceChannel = inThisGroup ? channels.find((c) => c.id === voice.chId) : null

  // Who is talking right now (from the call I am in), by device
  const speaking = new Set()
  if (callSnap && inThisGroup) {
    if (callSnap.self.speaking) speaking.add('self')
    for (const p of callSnap.peers) if (p.speaking && p.did) speaking.add(p.did)
  }

  useEffect(() => setDrawer(false), [viewId])

  const copyInvite = async () => {
    setMenu(false)
    try {
      await navigator.clipboard.writeText(invite)
      notify('Convite copiado! Quem abrir esse link entra no grupo.')
    } catch {
      notify(invite)
    }
  }

  const showProfile = (m) => setProfile({ ...(snap.profiles?.[m.did] || {}), ...m, online: true })
  const showProfileByDid = (did, fallbackName) => {
    const live = snap.members.find((x) => x.did === did)
    setProfile({ name: fallbackName, ...(snap.profiles?.[did] || {}), ...(live || {}), online: !!live })
  }
  const renameChannel = (c) => {
    const n = prompt(`Novo nome para "${c.name}":`, c.name)
    if (!n || !n.trim()) return
    const clean = channelType(c) === 'text' ? n.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 40) : n.trim().slice(0, 40)
    hub.setChannels(snap.channels.map((x) => (x.id === c.id ? { ...x, name: clean } : x)))
  }

  const submitChannel = (e) => {
    e.preventDefault()
    if (newName.trim()) onAddChannel(newName, adding)
    setAdding(null)
    setNewName('')
  }

  const menuBtn = (
    <button className="icon-btn plain drawer-btn" onClick={() => setDrawer(true)} aria-label="Abrir canais">
      <MenuIcon width="20" height="20" />
    </button>
  )

  const headerTools = (
    <div className="head-tools">
      <button className="icon-btn plain" onClick={copyInvite} title="Convidar amigos" aria-label="Convidar amigos">
        <LinkIcon width="18" height="18" />
      </button>
      <button className={`icon-btn plain members-toggle ${showMembers ? 'on' : ''}`} onClick={() => setShowMembers(!showMembers)} title="Membros" aria-label="Mostrar membros">
        <UsersIcon width="18" height="18" />
      </button>
    </div>
  )

  const self = callSnap?.self
  const toggleMute = () => {
    if (!call) return
    call.setMuted(!self.muted)
    ;(self.muted ? sounds.unmute : sounds.mute)()
  }
  const toggleDeaf = () => {
    if (!call) return
    call.setDeafened(!self.deafened)
    ;(self.deafened ? sounds.unmute : sounds.mute)()
  }

  return (
    <div className={`shell ${drawer ? 'drawer-open' : ''} ${showMembers ? 'with-members' : ''}`}>
      {/* ---------- groups rail ---------- */}
      <nav className="rail" aria-label="Grupos" onMouseOver={railTip} onMouseLeave={() => setTip(null)} onScroll={() => setTip(null)}>
        {tip && <div className="rail-tip" style={{ top: tip.y }}>{tip.text}</div>}
        <button className="rail-btn rail-home" onClick={onHome} data-tip="Início" aria-label="Início">
          <HomeIcon />
        </button>
        <div className="rail-sep" />
        {groups.map((g) => (
          <button key={g.id} className={`rail-btn ${g.id === group.id ? 'on' : ''}`} onClick={() => onOpenGroup(g)} data-tip={g.name} aria-label={g.name} style={{ '--hue': hue(g.name) }}>
            <span className="rail-pill" />
            {g.name.charAt(0).toUpperCase()}
            {voice?.gid === g.id && <span className="rail-voice" title="Você está numa chamada aqui" />}
          </button>
        ))}
        <button className="rail-btn add" onClick={onHome} data-tip="Criar ou entrar num grupo" aria-label="Criar ou entrar num grupo">
          <PlusIcon />
        </button>
      </nav>

      {/* ---------- channels ---------- */}
      <aside className="channels" aria-label="Canais">
        <div className="group-head">
          <button className="group-head-btn" onClick={() => setMenu(!menu)} aria-expanded={menu}>
            <strong className="ellipsis">{group.name}</strong>
            {menu ? <XIcon width="16" height="16" /> : <ChevronIcon width="16" height="16" />}
          </button>
          {menu && (
            <div className="group-menu" role="menu">
              <button onClick={copyInvite}>
                <LinkIcon width="16" height="16" /> Convidar amigos
              </button>
              <button onClick={() => (setAdding('text'), setMenu(false))}>
                <HashIcon width="16" height="16" /> Criar canal de texto
              </button>
              <button onClick={() => (setAdding('voice'), setMenu(false))}>
                <VolumeIcon width="16" height="16" /> Criar canal de voz
              </button>
              <button className="danger" onClick={() => (setMenu(false), confirm(`Sair do grupo "${group.name}"? Você vai precisar de um convite pra voltar.`) && onLeaveGroup())}>
                Sair do grupo
              </button>
            </div>
          )}
        </div>

        <div className="channel-scroll">
          <Section title="Canais de texto" open={!fold.text} onToggle={() => setFold({ ...fold, text: !fold.text })} onAdd={() => setAdding('text')} />
          {adding === 'text' && <NewChannel kind="text" value={newName} onChange={setNewName} onSubmit={submitChannel} onCancel={() => setAdding(null)} />}
          {!fold.text && text.map((c) => (
            <ChannelRow key={c.id} c={c} on={view?.id === c.id} unread={snap.unread[c.id]} icon={<HashIcon width="18" height="18" />} onClick={() => onSelect(c)} canDelete={text.length > 1} onDelete={() => onRemoveChannel(c.id)} onRename={() => renameChannel(c)} />
          ))}

          <Section title="Canais de voz" open={!fold.voice} onToggle={() => setFold({ ...fold, voice: !fold.voice })} onAdd={() => setAdding('voice')} />
          {adding === 'voice' && <NewChannel kind="voice" value={newName} onChange={setNewName} onSubmit={submitChannel} onCancel={() => setAdding(null)} />}
          {!fold.voice && voiceChannels.map((c) => {
            const inside = snap.members.filter((m) => m.channel === c.id)
            return (
              <div key={c.id}>
                <ChannelRow
                  c={c}
                  on={view?.id === c.id}
                  icon={<VolumeIcon width="18" height="18" />}
                  onClick={() => (voice?.gid === group.id && voice.chId === c.id ? onSelect(c) : onJoinVoice(c))}
                  canDelete={voiceChannels.length > 1 && inside.length === 0}
                  onDelete={() => onRemoveChannel(c.id)}
                  onRename={() => renameChannel(c)}
                />
                {inside.map((m) => (
                  <div key={m.uid} className={`voice-member ${speaking.has(m.self ? 'self' : m.did) ? 'speaking' : ''}`} onClick={() => showProfile(m)}>
                    <Avatar name={m.name} src={m.avatar} size={24} speaking={speaking.has(m.self ? 'self' : m.did)} />
                    <span className="ellipsis grow">{m.name}</span>
                    {m.screen && <span className="live-badge">AO VIVO</span>}
                    {m.muted && <MicOffIcon width="14" height="14" className="tile-icon" />}
                    {m.deafened && <HeadOffIcon width="14" height="14" className="tile-icon" />}
                  </div>
                ))}
              </div>
            )
          })}
        </div>

        {call && voice && (
          <div className="voice-panel">
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="voice-ok">Voz conectada</div>
              <button className="voice-where ellipsis" onClick={() => (inThisGroup ? onSelect(voiceChannel) : onOpenGroup(groups.find((g) => g.id === voice.gid)))}>
                {voice.label}
              </button>
            </div>
            <button className="icon-btn plain danger-hover" onClick={onLeaveCall} title="Desconectar" aria-label="Desconectar da voz">
              <PhoneOffIcon width="18" height="18" />
            </button>
          </div>
        )}

        <div className="user-panel">
          <Avatar name={settings.name} src={settings.profile.avatar} size={32} status={settings.profile.status} onClick={() => openSettings('perfil')} title="Meu perfil" />
          <div className="grow ellipsis">
            <strong className="ellipsis">{settings.name}</strong>
            <div className="muted small">{call ? (self?.muted || self?.deafened ? 'Microfone desligado' : 'Em chamada') : 'Online'}</div>
          </div>
          <button className={`icon-btn plain ${self?.muted || self?.deafened ? 'off' : ''}`} onClick={toggleMute} disabled={!call} title={self?.muted ? 'Ativar microfone' : 'Silenciar'} aria-label="Silenciar">
            {self?.muted || self?.deafened ? <MicOffIcon width="18" height="18" /> : <MicIcon width="18" height="18" />}
          </button>
          <button className={`icon-btn plain ${self?.deafened ? 'off' : ''}`} onClick={toggleDeaf} disabled={!call} title={self?.deafened ? 'Voltar a ouvir' : 'Ensurdecer'} aria-label="Ensurdecer">
            {self?.deafened ? <HeadOffIcon width="18" height="18" /> : <HeadIcon width="18" height="18" />}
          </button>
          <button className="icon-btn plain" onClick={() => openSettings('voz')} title="Configurações" aria-label="Configurações">
            <GearIcon width="18" height="18" />
          </button>
        </div>
      </aside>

      {drawer && <div className="drawer-backdrop" onClick={() => setDrawer(false)} />}

      {/* ---------- main ---------- */}
      <main className="main">
        {view && channelType(view) === 'text' && (
          <ChatView
            hub={hub}
            channel={view}
            onProfile={showProfileByDid}
            header={
              <header className="main-head">
                {menuBtn}
                <HashIcon width="20" height="20" className="muted" />
                <strong className="ellipsis">{view.name}</strong>
                {headerTools}
              </header>
            }
          />
        )}
        {view && channelType(view) === 'voice' && call && inThisGroup && voice.chId === view.id && (
          <CallView
            call={call}
            profiles={snap.profiles}
            settings={settings}
            update={update}
            title={view.name}
            link={invite}
            linkLabel="Convidar"
            headerExtra={
              <>
                {menuBtn}
                <VolumeIcon width="20" height="20" className="muted" />
              </>
            }
            onLeave={onLeaveCall}
            openSettings={openSettings}
            notify={notify}
          />
        )}
        {view && channelType(view) === 'voice' && !(call && inThisGroup && voice.chId === view.id) && (
          <div className="voice-lobby">
            <header className="main-head">
              {menuBtn}
              <VolumeIcon width="20" height="20" className="muted" />
              <strong>{view.name}</strong>
            </header>
            <div className="welcome">
              <h2>{view.name}</h2>
              <p className="muted">{snap.members.filter((m) => m.channel === view.id).length || 'Ninguém'} no canal agora.</p>
              <button className="btn primary" onClick={() => onJoinVoice(view)}>
                Entrar na chamada
              </button>
            </div>
          </div>
        )}
      </main>

      {/* ---------- members ---------- */}
      {showMembers && <MemberList members={snap.members} channels={channels} onClose={() => setShowMembers(false)} onProfile={showProfile} />}
      <ProfileCard profile={profile} onClose={() => setProfile(null)} />
    </div>
  )
}

function Section({ title, open, onToggle, onAdd }) {
  return (
    <div className="section-label">
      <button className={`section-toggle ${open ? 'open' : ''}`} onClick={onToggle} aria-expanded={open}>
        <ChevronIcon width="12" height="12" />
        {title}
      </button>
      <button className="icon-btn plain tiny" onClick={onAdd} aria-label={`Criar ${title.toLowerCase()}`} title="Criar canal">
        <PlusIcon width="16" height="16" />
      </button>
    </div>
  )
}

function ChannelRow({ c, on, unread, icon, onClick, canDelete, onDelete, onRename }) {
  return (
    <div className={`channel-row ${on ? 'on' : ''} ${unread ? 'unread' : ''}`}>
      <button className="channel-link" onClick={onClick}>
        <span className="channel-icon">{icon}</span>
        <span className="ellipsis grow">{c.name}</span>
        {unread > 0 && <span className="badge">{unread > 99 ? '99+' : unread}</span>}
      </button>
      <button className="channel-del" onClick={onRename} aria-label={`Renomear canal ${c.name}`} title="Renomear canal">
        <PencilIcon width="14" height="14" />
      </button>
      {canDelete && (
        <button className="channel-del" onClick={() => confirm(`Apagar o canal "${c.name}" para todo mundo?`) && onDelete()} aria-label={`Apagar canal ${c.name}`} title="Apagar canal">
          <XIcon width="14" height="14" />
        </button>
      )}
    </div>
  )
}

function NewChannel({ kind, value, onChange, onSubmit, onCancel }) {
  return (
    <form className="new-channel" onSubmit={onSubmit}>
      <span className="channel-icon">{kind === 'text' ? <HashIcon width="16" height="16" /> : <VolumeIcon width="16" height="16" />}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={kind === 'text' ? 'novo-canal' : 'Novo canal de voz'} maxLength={40} autoFocus onKeyDown={(e) => e.key === 'Escape' && onCancel()} />
    </form>
  )
}

function MemberList({ members, channels, onClose, onProfile }) {
  const inVoice = members.filter((m) => m.channel && channels.some((c) => c.id === m.channel))
  const online = members.filter((m) => !inVoice.includes(m))
  const where = (m) => channels.find((c) => c.id === m.channel)?.name
  const row = (m) => (
    <div key={m.uid} className="member-row" onClick={() => onProfile(m)}>
      <Avatar name={m.name} src={m.avatar} size={32} status={m.status || 'online'} />
      <div className="ellipsis">
        <span className="ellipsis">
          {m.name}
          {m.self && <span className="muted"> (você)</span>}
        </span>
        {m.bio && !m.channel && <div className="muted small ellipsis">{m.bio}</div>}
        {m.channel && where(m) && (
          <div className="muted small ellipsis">
            🔊 {where(m)}
            {m.screen ? ' · ao vivo' : ''}
          </div>
        )}
      </div>
    </div>
  )
  return (
    <aside className="members" aria-label="Membros">
      <button className="icon-btn plain members-close" onClick={onClose} aria-label="Fechar membros">
        <XIcon width="18" height="18" />
      </button>
      {inVoice.length > 0 && <div className="section-label">Em chamada — {inVoice.length}</div>}
      {inVoice.map(row)}
      <div className="section-label">Online — {online.length}</div>
      {online.map(row)}
    </aside>
  )
}
