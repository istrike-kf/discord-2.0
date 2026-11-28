import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { deviceId } from '../lib/identity.js'
import { hue } from './Home.jsx'
import { HashIcon, SendIcon, TrashIcon } from './Icons.jsx'
import Avatar from './Avatar.jsx'

const fmtTime = (ts) => new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
function fmtDay(ts) {
  const d = new Date(ts)
  const today = new Date()
  const y = new Date(Date.now() - 864e5)
  if (d.toDateString() === today.toDateString()) return 'Hoje'
  if (d.toDateString() === y.toDateString()) return 'Ontem'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
}

// Turns URLs into links; everything else stays plain text (no HTML injection)
function Linkified({ text }) {
  const parts = text.split(/(https?:\/\/[^\s<]+)/g)
  return parts.map((p, i) =>
    /^https?:\/\//.test(p) ? (
      <a key={i} href={p} target="_blank" rel="noopener noreferrer">
        {p}
      </a>
    ) : (
      p
    ),
  )
}

export default function ChatView({ hub, channel, header, onProfile }) {
  const snap = useSyncExternalStore(hub.subscribe, hub.getSnapshot)
  const list = snap.messages[channel.id] || []
  const typing = (snap.typing[channel.id] || []).filter(Boolean)
  const [text, setText] = useState('')
  const scroller = useRef(null)
  const atBottom = useRef(true)
  const input = useRef(null)

  // Mark as read while this channel is on screen
  useEffect(() => {
    const mark = () => document.visibilityState === 'visible' && hub.markRead(channel.id)
    mark()
    document.addEventListener('visibilitychange', mark)
    return () => document.removeEventListener('visibilitychange', mark)
  }, [hub, channel.id, list.length])

  // Stick to the bottom when new messages arrive (unless reading old ones)
  useLayoutEffect(() => {
    const el = scroller.current
    if (el && atBottom.current) el.scrollTop = el.scrollHeight
  }, [list.length, channel.id])

  useEffect(() => {
    atBottom.current = true
    setText('')
    input.current?.focus({ preventScroll: true })
  }, [channel.id])

  const onScroll = () => {
    const el = scroller.current
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  const send = () => {
    if (!text.trim()) return
    hub.send(channel.id, text)
    setText('')
    atBottom.current = true
  }

  const autosize = (el) => {
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 200) + 'px'
  }

  let lastDay = ''
  let prev = null
  return (
    <div className="chat">
      {header}
      <div className="chat-scroll" ref={scroller} onScroll={onScroll}>
        <div className="chat-intro">
          <span className="chat-intro-icon">
            <HashIcon width="32" height="32" />
          </span>
          <h2>Bem-vindo a #{channel.name}!</h2>
          <p className="muted">Este é o começo do canal #{channel.name}. As mensagens vão direto entre vocês e ficam guardadas no aparelho de cada um.</p>
        </div>
        {list.map((m) => {
          const day = fmtDay(m.ts)
          const newDay = day !== lastDay
          lastDay = day
          const grouped = !newDay && prev && prev.did === m.did && m.ts - prev.ts < 5 * 60 * 1000
          prev = m
          const mine = m.did === deviceId
          return (
            <div key={m.id}>
              {newDay && (
                <div className="day-sep">
                  <span>{day}</span>
                </div>
              )}
              <div className={`msg ${grouped ? 'grouped' : ''}`}>
                {grouped ? (
                  <span className="msg-time-side">{fmtTime(m.ts)}</span>
                ) : (
                  <Avatar name={m.name} src={snap.profiles?.[m.did]?.avatar} size={40} onClick={() => onProfile?.(m.did, m.name)} />
                )}
                <div className="msg-body">
                  {!grouped && (
                    <div className="msg-head">
                      <strong className="clickable" onClick={() => onProfile?.(m.did, m.name)} style={{ color: `hsl(${hue(m.name)} 70% 72%)` }}>{m.name}</strong>
                      <span className="msg-time">{fmtTime(m.ts)}</span>
                    </div>
                  )}
                  <div className="msg-text">
                    <Linkified text={m.text} />
                  </div>
                </div>
                {mine && (
                  <button className="msg-del" onClick={() => confirm('Apagar esta mensagem para todo mundo?') && hub.deleteMessage(channel.id, m.id)} aria-label="Apagar mensagem" title="Apagar">
                    <TrashIcon width="16" height="16" />
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <textarea
          ref={input}
          rows={1}
          value={text}
          maxLength={2000}
          placeholder={`Conversar em #${channel.name}`}
          onChange={(e) => {
            setText(e.target.value)
            autosize(e.target)
            if (e.target.value) hub.sendTyping(channel.id)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
              e.target.style.height = 'auto'
            }
          }}
        />
        <button className="icon-btn plain send" disabled={!text.trim()} aria-label="Enviar">
          <SendIcon width="18" height="18" />
        </button>
      </form>
      <div className="typing">{typing.length > 0 && (typing.length === 1 ? `${typing[0]} está digitando…` : `${typing.join(', ')} estão digitando…`)}</div>
    </div>
  )
}
