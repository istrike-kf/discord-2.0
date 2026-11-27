import { useEffect, useState, useSyncExternalStore } from 'react'
import { RESOLUTIONS } from '../lib/settings.js'
import { camConstraints, supported } from '../lib/media.js'
import { micError } from '../lib/errors.js'
import VolumeMeter from './VolumeMeter.jsx'
import ScreenOptions, { Toggle } from './ScreenOptions.jsx'
import { Video } from './Media.jsx'
import { XIcon } from './Icons.jsx'

const TABS = [
  { id: 'voz', label: 'Voz e áudio' },
  { id: 'camera', label: 'Câmera' },
  { id: 'tela', label: 'Compartilhar tela' },
]

const noop = () => () => {}

export default function SettingsModal({ tab, setTab, settings, update, devices, refreshDevices, getMic, micRef, call, notify, onClose }) {
  const snap = useSyncExternalStore(call ? call.subscribe : noop, call ? call.getSnapshot : () => null)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Configurações">
        <nav className="modal-nav">
          <h2>Configurações</h2>
          {TABS.map((t) => (
            <button key={t.id} className={`nav-item ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <section className="modal-body">
          <button className="icon-btn close" onClick={onClose} aria-label="Fechar">
            <XIcon />
          </button>
          {tab === 'voz' && <VoiceTab {...{ settings, update, devices, getMic, micRef, notify }} />}
          {tab === 'camera' && <CameraTab {...{ settings, update, devices, refreshDevices, call, snap, notify }} />}
          {tab === 'tela' && (
            <>
              <h3>Compartilhar tela</h3>
              {!supported.screen && (
                <div className="banner flat">Este aparelho não permite compartilhar a tela pelo navegador (é o caso do Android e do iPhone). Você ainda pode assistir a tela dos outros. Para transmitir, use o PC.</div>
              )}
              <ScreenOptions settings={settings} update={update} info={snap?.self.screenInfo} />
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function VoiceTab({ settings, update, devices, getMic, micRef, notify }) {
  const a = settings.audio
  const set = (patch) => update((p) => ({ ...p, audio: { ...p.audio, ...patch } }))
  const [testing, setTesting] = useState(false)

  useEffect(() => {
    getMic().catch((e) => notify(micError(e)))
    return () => micRef.current?.setLoopback(false)
  }, [getMic, micRef, notify])

  const toggleTest = () => {
    const next = !testing
    setTesting(next)
    micRef.current?.setLoopback(next, a.outputId)
  }

  return (
    <div className="stack">
      <h3>Voz e áudio</h3>
      <div className="grid2">
        <label className="field">
          <span>Microfone</span>
          <select value={a.inputId} onChange={(e) => set({ inputId: e.target.value })}>
            {!devices.audioinput.some((d) => d.id === 'default') && <option value="default">Padrão do sistema</option>}
            {devices.audioinput.map((d) => (
              <option key={d.id} value={d.id}>{d.id === 'default' ? `Padrão (${d.label.replace(/^Default - |^Padrão - /, '')})` : d.label}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Saída de áudio</span>
          <select value={a.outputId} disabled={!supported.setSinkId} onChange={(e) => set({ outputId: e.target.value })}>
            {!devices.audiooutput.some((d) => d.id === 'default') && <option value="default">Padrão do sistema</option>}
            {devices.audiooutput.map((d) => (
              <option key={d.id} value={d.id}>{d.label}</option>
            ))}
          </select>
          {!supported.setSinkId && <small className="muted">Este navegador não deixa escolher a saída.</small>}
        </label>
      </div>

      <label className="field">
        <span>Volume do microfone · {a.inputGain}%</span>
        <input type="range" min="0" max="200" step="5" value={a.inputGain} onChange={(e) => set({ inputGain: +e.target.value })} />
      </label>

      <div className="field">
        <span>Sensibilidade de entrada</span>
        <div className="segmented">
          {[
            ['off', 'Sempre ligado'],
            ['auto', 'Automática'],
            ['manual', 'Manual'],
          ].map(([v, l]) => (
            <button key={v} type="button" className={a.gateMode === v ? 'on' : ''} onClick={() => set({ gateMode: v })}>
              {l}
            </button>
          ))}
        </div>
        <VolumeMeter showThreshold={a.gateMode !== 'off'} mode={a.gateMode} />
        {a.gateMode === 'manual' && (
          <input type="range" min="-90" max="-10" step="1" value={a.gateThreshold} onChange={(e) => set({ gateThreshold: +e.target.value })} aria-label="Limite de sensibilidade" />
        )}
        <small className="muted">
          {a.gateMode === 'off' && 'O microfone transmite o tempo todo.'}
          {a.gateMode === 'auto' && 'Só transmite quando você fala, ajustando ao barulho do ambiente.'}
          {a.gateMode === 'manual' && `Só transmite acima de ${a.gateThreshold} dB. A barra fica verde quando abre.`}
        </small>
      </div>

      <div className="stack tight">
        <Toggle checked={a.noiseSuppression} onChange={(v) => set({ noiseSuppression: v })} label="Redução de ruído" hint="Tira ventilador, teclado e barulho de fundo." />
        <Toggle checked={a.echoCancellation} onChange={(v) => set({ echoCancellation: v })} label="Cancelamento de eco" hint="Desligue só se estiver de fone e quiser som mais natural." />
        <Toggle checked={a.autoGainControl} onChange={(v) => set({ autoGainControl: v })} label="Ganho automático" hint="Equaliza sua voz quando você se afasta ou chega perto." />
        <Toggle
          checked={a.voiceIsolation}
          disabled={!supported.voiceIsolation}
          onChange={(v) => set({ voiceIsolation: v })}
          label="Isolamento de voz (IA do sistema)"
          hint={supported.voiceIsolation ? 'Redução mais forte, feita pelo sistema operacional.' : 'Não suportado neste navegador/sistema.'}
        />
      </div>

      <label className="field">
        <span>Qualidade da voz</span>
        <select value={a.bitrate} onChange={(e) => set({ bitrate: +e.target.value })}>
          <option value={32}>32 kbps · economiza internet</option>
          <option value={64}>64 kbps · padrão</option>
          <option value={96}>96 kbps · alta</option>
          <option value={128}>128 kbps · máxima</option>
        </select>
      </label>

      <button type="button" className={`btn ${testing ? 'danger' : 'ghost'}`} onClick={toggleTest}>
        {testing ? 'Parar teste' : 'Testar microfone (ouvir minha voz)'}
      </button>
    </div>
  )
}

function CameraTab({ settings, update, devices, refreshDevices, call, snap, notify }) {
  const v = settings.video
  const set = (patch) => update((p) => ({ ...p, video: { ...p.video, ...patch } }))
  const liveCam = snap?.self.cam
  const [preview, setPreview] = useState(null)

  // Local preview when the camera is not already on in the call
  useEffect(() => {
    if (liveCam) return
    let stream
    let alive = true
    navigator.mediaDevices
      .getUserMedia(camConstraints(v))
      .then((s) => {
        if (!alive) return s.getTracks().forEach((t) => t.stop())
        stream = s
        setPreview(s)
        refreshDevices()
      })
      .catch((e) => notify(micError(e)))
    return () => {
      alive = false
      stream?.getTracks().forEach((t) => t.stop())
      setPreview(null)
    }
  }, [liveCam, v.deviceId, v.resolution, v.fps]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="stack">
      <h3>Câmera</h3>
      <div className="cam-preview">
        {liveCam || preview ? <Video stream={liveCam || preview} mirror={v.mirror} /> : <span className="muted">Abrindo câmera…</span>}
      </div>
      <small className="muted">
        A câmera começa desligada. {call ? 'Ligue pelo botão da câmera na barra de baixo.' : 'Na chamada, ligue pelo botão da câmera.'}
      </small>
      <div className="grid2">
        <label className="field">
          <span>Câmera</span>
          <select value={v.deviceId} onChange={(e) => set({ deviceId: e.target.value })}>
            <option value="">Padrão</option>
            {devices.videoinput.map((d) => (
              <option key={d.id} value={d.id}>{d.label}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Resolução</span>
          <select value={v.resolution} onChange={(e) => set({ resolution: e.target.value })}>
            {['360', '480', '720', '1080'].map((k) => (
              <option key={k} value={k}>{RESOLUTIONS[k].label}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Taxa de quadros</span>
          <select value={v.fps} onChange={(e) => set({ fps: +e.target.value })}>
            {[15, 24, 30, 60].map((f) => (
              <option key={f} value={f}>{f} fps</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Bitrate máximo</span>
          <select value={v.bitrate} onChange={(e) => set({ bitrate: +e.target.value })}>
            {[500, 1000, 1500, 2500, 4000].map((b) => (
              <option key={b} value={b}>{b >= 1000 ? `${b / 1000} Mbps`.replace('.', ',') : `${b} kbps`}</option>
            ))}
          </select>
        </label>
      </div>
      <Toggle checked={v.mirror} onChange={(m) => set({ mirror: m })} label="Espelhar minha imagem" hint="Só muda o que você vê; os outros te veem normal." />
    </div>
  )
}
