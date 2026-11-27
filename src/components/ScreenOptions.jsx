import { RESOLUTIONS } from '../lib/settings.js'
import { SURFACE_LABEL } from '../lib/media.js'

const SURFACES = [
  { id: 'monitor', title: 'Tela inteira', desc: 'Um monitor inteiro' },
  { id: 'window', title: 'Janela', desc: 'Só um programa' },
  { id: 'browser', title: 'Aba', desc: 'Uma aba do navegador' },
]

const BITRATES = [
  { v: 0, label: 'Automático' },
  { v: 2500, label: '2,5 Mbps' },
  { v: 5000, label: '5 Mbps' },
  { v: 8000, label: '8 Mbps' },
  { v: 12000, label: '12 Mbps' },
]

export default function ScreenOptions({ settings, update, info }) {
  const s = settings.screen
  const set = (patch) => update((p) => ({ ...p, screen: { ...p.screen, ...patch } }))

  return (
    <div className="stack">
      {info && (
        <div className="live-info">
          <span className="live-badge">AO VIVO</span>
          <div>
            <strong>{SURFACE_LABEL[info.surface] || 'Compartilhando'}</strong>
            {info.label && !/^(screen|window|web-contents-media-stream):/.test(info.label) && <span className="muted"> · {info.label}</span>}
            <div className="muted small">
              {info.width}×{info.height} · {info.fps} fps · {info.audio ? 'com áudio' : 'sem áudio'}
            </div>
          </div>
        </div>
      )}

      <fieldset className="field">
        <legend>O que você quer compartilhar</legend>
        <div className="choice-grid">
          {SURFACES.map((o) => (
            <button key={o.id} type="button" className={`choice ${s.surface === o.id ? 'on' : ''}`} onClick={() => set({ surface: o.id })} aria-pressed={s.surface === o.id}>
              <strong>{o.title}</strong>
              <span className="muted small">{o.desc}</span>
            </button>
          ))}
        </div>
        <small className="muted">
          O navegador abre a lista já nessa aba e você escolhe qual tela, janela ou aba exata. Por segurança, só o navegador pode mostrar essa lista.
        </small>
      </fieldset>

      <div className="grid2">
        <label className="field">
          <span>Resolução</span>
          <select value={s.resolution} onChange={(e) => set({ resolution: e.target.value })}>
            {['720', '1080', '1440', 'source'].map((k) => (
              <option key={k} value={k}>{RESOLUTIONS[k].label}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Taxa de quadros</span>
          <select value={s.fps} onChange={(e) => set({ fps: +e.target.value })}>
            {[5, 15, 30, 60].map((f) => (
              <option key={f} value={f}>{f} fps</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Bitrate máximo</span>
          <select value={s.bitrate} onChange={(e) => set({ bitrate: +e.target.value })}>
            {BITRATES.map((b) => (
              <option key={b.v} value={b.v}>{b.label}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Otimizar para</span>
          <select value={s.optimize} onChange={(e) => set({ optimize: e.target.value })}>
            <option value="motion">Movimento (jogos, vídeos)</option>
            <option value="detail">Nitidez (texto, código)</option>
          </select>
        </label>
      </div>

      <Toggle
        checked={s.audio}
        onChange={(v) => set({ audio: v })}
        label="Compartilhar o áudio da tela"
        hint="Funciona com aba do navegador (Chrome/Edge) e tela inteira no Windows. Em janela avulsa ou no macOS o navegador não deixa capturar o som."
      />
      {info && <small className="muted">Resolução, fps e bitrate mudam na hora. Para ligar ou desligar o áudio, troque o que está compartilhando.</small>}
    </div>
  )
}

export function Toggle({ checked, onChange, label, hint, disabled }) {
  return (
    <label className={`toggle ${disabled ? 'disabled' : ''}`}>
      <div>
        <span>{label}</span>
        {hint && <small className="muted">{hint}</small>}
      </div>
      <input type="checkbox" role="switch" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}
