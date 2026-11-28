import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { micError } from '../lib/errors.js'
import { SURFACE_LABEL, supported } from '../lib/media.js'
import { isNative, nativeCall } from '../lib/native.js'
import ScreenOptions from './ScreenOptions.jsx'
import Avatar from './Avatar.jsx'
import { RemoteAudio, Video } from './Media.jsx'
import {
  CamIcon, CamOffIcon, ExpandIcon, GearIcon, HeadIcon, HeadOffIcon, LinkIcon,
  MicIcon, MicOffIcon, PhoneOffIcon, ScreenIcon, ScreenOffIcon, VolumeIcon, XIcon,
} from './Icons.jsx'

export default function CallView({ call, profiles, settings, update, title, link, linkLabel = 'Copiar link', headerExtra, onLeave, openSettings, notify }) {
  const snap = useSyncExternalStore(call.subscribe, call.getSnapshot)
  const { self, peers } = snap
  const [focus, setFocus] = useState(null)
  const [goLive, setGoLive] = useState(false)
  const [speaker, setSpeaker] = useState(true)
  const seenScreens = useRef(new Set())

  const tiles = useMemo(() => {
    const list = []
    if (self.screen) list.push({ key: 'screen:self', kind: 'screen', isSelf: true, name: settings.name, stream: self.screen, info: self.screenInfo })
    for (const p of peers) {
      if (p.screen) list.push({ key: `screen:${p.id}`, kind: 'screen', peer: p, name: p.name, stream: p.streams.screen })
    }
    list.push({ key: 'user:self', kind: 'user', isSelf: true, avatar: settings.profile?.avatar, name: settings.name, speaking: self.speaking, muted: self.muted || self.deafened, deafened: self.deafened, stream: self.cam })
    for (const p of peers) {
      list.push({ key: `user:${p.id}`, kind: 'user', peer: p, avatar: profiles?.[p.did]?.avatar, name: p.name, speaking: p.speaking, muted: p.muted, deafened: p.deafened, stream: p.cam ? p.streams.cam : null })
    }
    return list
  }, [self, peers, settings.name, settings.profile, profiles])

  // Auto-focus a screen share when someone starts one
  useEffect(() => {
    for (const t of tiles) {
      if (t.kind === 'screen' && !t.isSelf && !seenScreens.current.has(t.key)) {
        seenScreens.current.add(t.key)
        if (!focus) setFocus(t.key)
      }
    }
    for (const k of seenScreens.current) if (!tiles.some((t) => t.key === k)) seenScreens.current.delete(k)
    if (focus && !tiles.some((t) => t.key === focus)) setFocus(null)
  }, [tiles, focus])

  // Keep the phone/PC screen awake while in a call
  useEffect(() => {
    let lock = null
    const take = () => {
      if (document.visibilityState === 'visible' && navigator.wakeLock) {
        navigator.wakeLock.request('screen').then((l) => (lock = l)).catch(() => {})
      }
    }
    take()
    document.addEventListener('visibilitychange', take)
    return () => {
      document.removeEventListener('visibilitychange', take)
      lock?.release().catch(() => {})
    }
  }, [])

  const focused = tiles.find((t) => t.key === focus)
  const others = tiles.filter((t) => t.key !== focus)

  const copyLink = async () => {
    const url = link
    try {
      await navigator.clipboard.writeText(url)
      notify('Link copiado! Manda pros seus amigos.')
    } catch {
      notify(url)
    }
  }

  const toggleCam = async () => {
    try {
      if (self.cam) call.stopCam()
      else await call.startCam()
    } catch (e) {
      notify(micError(e))
    }
  }

  const startScreen = async () => {
    try {
      await call.startScreen()
      setGoLive(false)
      const info = call.getSnapshot().self.screenInfo
      if (settings.screen.audio && info && !info.audio) {
        notify(
          info.surface === 'window'
            ? 'Compartilhando sem som: o Chrome não captura o som de uma janela. Para mandar o som, escolha "Tela inteira" (Windows) ou uma aba, e ligue "Compartilhar áudio do sistema/da guia" na lista do Chrome.'
            : 'Compartilhando sem som. Na lista do Chrome, ligue "Compartilhar áudio do sistema" (tela inteira) ou "Compartilhar áudio da guia" (aba).',
        )
      }
    } catch (e) {
      if (e?.name !== 'NotAllowedError' && e?.name !== 'AbortError') notify(micError(e))
    }
  }

  const status =
    peers.length === 0
      ? 'Esperando alguém entrar no canal.'
      : `${peers.length + 1} pessoas na chamada`

  return (
    <div className="call">
      <header className="call-head">
        <div className="room-name">
          {headerExtra}
          <strong>{title}</strong>
          <span className="muted small">{status}</span>
        </div>
        <button className="btn ghost sm" onClick={copyLink}>
          <LinkIcon /> {linkLabel}
        </button>
      </header>

      {snap.error && <div className="banner">{snap.error}</div>}

      <main className={`stage ${focused ? 'has-focus' : ''}`}>
        {focused && (
          <div className="focus-area">
            <Tile t={focused} big settings={settings} call={call} onClick={() => setFocus(null)} onStopScreen={() => call.stopScreen()} onSwapScreen={startScreen} />
          </div>
        )}
        <div className={focused ? 'strip' : `grid n${Math.min(others.length, 9)}`}>
          {others.map((t) => (
            <Tile key={t.key} t={t} settings={settings} call={call} onClick={() => setFocus(t.key)} onStopScreen={() => call.stopScreen()} onSwapScreen={startScreen} />
          ))}
        </div>
      </main>

      <footer className="controls">
        <CtrlBtn on={!self.muted && !self.deafened} onClick={() => call.setMuted(!self.muted)} label={self.muted ? 'Ativar microfone' : 'Silenciar'} icon={self.muted || self.deafened ? <MicOffIcon /> : <MicIcon />} />
        <CtrlBtn on={!self.deafened} onClick={() => call.setDeafened(!self.deafened)} label={self.deafened ? 'Voltar a ouvir' : 'Ensurdecer'} icon={self.deafened ? <HeadOffIcon /> : <HeadIcon />} />
        <CtrlBtn on accent={!!self.cam} onClick={toggleCam} label={self.cam ? 'Desligar câmera' : 'Ligar câmera'} icon={self.cam ? <CamIcon /> : <CamOffIcon />} />
        {supported.screen && <CtrlBtn
          on
          accent={!!self.screen}
          onClick={() => (self.screen ? call.stopScreen() : setGoLive(true))}
          label={self.screen ? 'Parar de compartilhar' : 'Compartilhar tela'}
          icon={self.screen ? <ScreenOffIcon /> : <ScreenIcon />}
        />}
        {isNative && (
          <CtrlBtn
            on
            accent={speaker}
            onClick={async () => {
              const r = await nativeCall.setSpeaker(!speaker)
              setSpeaker(r ? r.speaker : !speaker)
            }}
            label={speaker ? 'Usar o fone do celular' : 'Usar o alto-falante'}
            icon={<VolumeIcon />}
          />
        )}
        <CtrlBtn on onClick={() => openSettings('voz')} label="Configurações" icon={<GearIcon />} />
        <button className="ctrl leave" onClick={onLeave} title="Sair da chamada" aria-label="Sair da chamada">
          <PhoneOffIcon />
        </button>
      </footer>

      {goLive && (
        <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setGoLive(false)}>
          <div className="modal small-modal" role="dialog" aria-modal="true" aria-label="Compartilhar tela">
            <section className="modal-body">
              <button className="icon-btn close" onClick={() => setGoLive(false)} aria-label="Fechar">
                <XIcon />
              </button>
              <h3>Compartilhar tela</h3>
              <ScreenOptions settings={settings} update={update} />
              <button className="btn primary" onClick={startScreen}>
                <ScreenIcon /> Escolher o que compartilhar
              </button>
            </section>
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Plays everyone's voice and screen sound. Lives outside CallView so the call
 * keeps playing while you look at a text channel.
 */
export function CallAudio({ call, settings }) {
  const { self, peers } = useSyncExternalStore(call.subscribe, call.getSnapshot)
  return (
    <div hidden>
      {peers.map((p) => (
        <div key={p.id}>
          {p.streams.mic && <RemoteAudio stream={p.streams.mic} volume={p.volume} muted={self.deafened} sinkId={settings.audio.outputId} />}
          {p.screen && p.screenAudio && <RemoteAudio stream={p.streams.screen} volume={p.screenVolume} muted={self.deafened} sinkId={settings.audio.outputId} />}
        </div>
      ))}
    </div>
  )
}

function CtrlBtn({ on, accent, onClick, label, icon }) {
  return (
    <button className={`ctrl ${on ? '' : 'off'} ${accent ? 'accent' : ''}`} onClick={onClick} title={label} aria-label={label}>
      {icon}
    </button>
  )
}

function Tile({ t, big, settings, call, onClick, onStopScreen, onSwapScreen }) {
  const ref = useRef(null)
  const isScreen = t.kind === 'screen'
  const p = t.peer

  const fullscreen = (e) => {
    e.stopPropagation()
    ref.current?.requestFullscreen?.().catch(() => {})
  }

  return (
    <div ref={ref} className={`tile ${isScreen ? 'screen' : ''} ${t.speaking ? 'speaking' : ''} ${big ? 'big' : ''}`} onClick={onClick}>
      {t.stream ? (
        <Video stream={t.stream} mirror={!isScreen && t.isSelf && settings.video.mirror} fit={isScreen ? 'contain' : 'cover'} />
      ) : (
        <Avatar name={t.name} src={t.avatar} size={big ? 120 : 88} className="tile-avatar" />
      )}

      <div className="tile-label">
        {isScreen && <span className="live-badge">AO VIVO</span>}
        {isScreen && !(t.isSelf ? t.info?.audio : p?.screenAudio) && <span className="chip" title="Essa tela está sendo compartilhada sem som">🔇 sem som</span>}
        <span className="tile-name">
          {isScreen ? (t.isSelf ? 'Sua tela' : `Tela de ${t.name}`) : t.isSelf ? `${t.name} (você)` : t.name}
        </span>
        {!isScreen && t.muted && <MicOffIcon className="tile-icon" width="16" height="16" />}
        {!isScreen && t.deafened && <HeadOffIcon className="tile-icon" width="16" height="16" />}
      </div>

      <div className="tile-tools" onClick={(e) => e.stopPropagation()}>
        {isScreen && t.isSelf && (
          <>
            {t.info && <span className="chip">{SURFACE_LABEL[t.info.surface]} · {t.info.height}p{t.info.fps ? `${t.info.fps}` : ''}{t.info.audio ? ' · áudio' : ''}</span>}
            <button className="chip-btn" onClick={onSwapScreen}>Trocar</button>
            <button className="chip-btn danger" onClick={onStopScreen}>Parar</button>
          </>
        )}
        {p && !isScreen && <VolumeSlider value={p.volume} onChange={(v) => call.setPeerVolume(p.id, v)} label={`Volume de ${t.name}`} />}
        {p && isScreen && p.screenAudio && <VolumeSlider value={p.screenVolume} onChange={(v) => call.setPeerVolume(p.id, v, 'screenVolume')} label="Volume da transmissão" />}
        {t.stream && (
          <button className="icon-btn" onClick={fullscreen} aria-label="Tela cheia" title="Tela cheia">
            <ExpandIcon width="16" height="16" />
          </button>
        )}
      </div>
    </div>
  )
}

function VolumeSlider({ value, onChange, label }) {
  return (
    <label className="vol" title={label}>
      <VolumeIcon width="16" height="16" />
      <input type="range" min="0" max="1" step="0.05" value={value} onChange={(e) => onChange(+e.target.value)} aria-label={label} />
    </label>
  )
}

function hue(name = '') {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}
