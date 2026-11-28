import { useCallback, useEffect, useRef, useState } from 'react'
import { loadSettings, saveSettings } from './lib/settings.js'
import { MicPipeline } from './lib/media.js'
import { Call } from './lib/call.js'
import { GroupHub } from './lib/group.js'
import { createGroup, inviteLink, loadGroups, newChannel, parseInvite, saveGroups } from './lib/groups.js'
import { levelStore } from './lib/levelStore.js'
import { useDevices } from './lib/useDevices.js'
import { micError } from './lib/errors.js'
import { announceCallStart, onTakeover } from './lib/identity.js'
import { sounds } from './lib/sounds.js'
import { appOrigin, listenForLinks, nativeCall } from './lib/native.js'
import Home from './components/Home.jsx'
import GroupView from './components/GroupView.jsx'
import CallView, { CallAudio } from './components/CallView.jsx'
import SettingsModal from './components/SettingsModal.jsx'
import { PhoneOffIcon } from './components/Icons.jsx'

function parseRoute() {
  const h = location.hash.slice(1)
  let m
  if ((m = h.match(/^\/g\/([a-z0-9]+)(?:\/([a-z0-9-]+))?/))) return { page: 'group', id: m[1], ch: m[2] || null }
  if (h.startsWith('/convite/')) return { page: 'invite', text: h }
  if (h && !h.startsWith('/')) return { page: 'home', room: decodeURIComponent(h) }
  return { page: 'home' }
}

// What other people see about me
const profileOf = (st) => ({ name: st.name, avatar: st.profile.avatar, bio: st.profile.bio, status: st.profile.status })

const go = (hash) => {
  if (location.hash !== hash) location.hash = hash
}

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [groups, setGroups] = useState(loadGroups)
  const [route, setRoute] = useState(parseRoute)
  const [call, setCall] = useState(null)
  const [voice, setVoice] = useState(null) // { gid, chId, label } when the call belongs to a group
  const [, setHubTick] = useState(0)
  const [settingsTab, setSettingsTab] = useState(null)
  const [toast, setToast] = useState(null)
  const [joining, setJoining] = useState(false)
  const [devices, refreshDevices] = useDevices()
  const micRef = useRef(null)
  const callRef = useRef(null)
  const voiceRef = useRef(null)
  const hubsRef = useRef(new Map())
  const joiningRef = useRef(false)
  const settingsRef = useRef(settings)
  const groupsRef = useRef(groups)
  const routeRef = useRef(route)
  settingsRef.current = settings
  groupsRef.current = groups
  routeRef.current = route
  voiceRef.current = voice

  const update = useCallback((fn) => {
    setSettings((prev) => {
      const next = fn(prev)
      saveSettings(next)
      return next
    })
  }, [])

  const updateGroups = useCallback((fn) => {
    setGroups((prev) => {
      const next = fn(prev)
      saveGroups(next)
      return next
    })
  }, [])

  const notify = useCallback((msg) => {
    setToast(msg)
    clearTimeout(notify.t)
    notify.t = setTimeout(() => setToast(null), Math.max(5000, String(msg).length * 70))
  }, [])

  // ---------- routing ----------
  useEffect(() => {
    const onHash = () => setRoute(parseRoute())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // Invite links tapped on the phone open inside the app
  useEffect(() => {
    let off = () => {}
    listenForLinks((hash) => {
      location.hash = hash
    }).then((fn) => (off = fn))
    return () => off()
  }, [])

  // Invite links: save the group and open it
  useEffect(() => {
    if (route.page !== 'invite') return
    const g = parseInvite(route.text)
    if (!g) {
      notify('Esse convite não é válido.')
      go('')
      return
    }
    updateGroups((list) => (list.some((x) => x.id === g.id) ? list : [...list, g]))
    go(`/g/${g.id}`)
  }, [route, notify, updateGroups])

  const group = route.page === 'group' ? groups.find((g) => g.id === route.id) : null
  const hasName = !!settings.name.trim()

  // ---------- microphone ----------
  const getMic = useCallback(async () => {
    if (!micRef.current) {
      const m = new MicPipeline()
      m.onLevel = (d) => {
        const a = settingsRef.current.audio
        const thr = a.gateMode === 'off' ? -50 : d.threshold
        levelStore.set(d)
        callRef.current?.setSelfSpeaking(d.level > thr)
      }
      micRef.current = m
    }
    await micRef.current.update(settingsRef.current.audio)
    refreshDevices()
    return micRef.current
  }, [refreshDevices])

  useEffect(() => {
    micRef.current?.update(settings.audio).catch((e) => notify(micError(e)))
  }, [settings.audio, notify])

  useEffect(() => {
    call?.updateSettings(settings)
  }, [settings, call])

  // ---------- calls ----------
  const endCall = useCallback(async (releaseMic = true) => {
    const c = callRef.current
    const v = voiceRef.current
    callRef.current = null
    voiceRef.current = null
    setCall(null)
    setVoice(null)
    if (v) hubsRef.current.get(v.gid)?.setMe({ channel: null, muted: false, deafened: false, cam: false, screen: false })
    if (c) await c.leave()
    nativeCall.stop()
    if (releaseMic) {
      micRef.current?.close()
      micRef.current = null
    }
  }, [])

  const startCall = async (roomId, password, title = roomId) => {
    setJoining(true)
    try {
      const mic = await getMic()
      const c = new Call({ roomId, password, mic, settings: settingsRef.current })
      // Another copy of this app joined a call: this copy steps out
      c.onReplaced = () => {
        if (callRef.current !== c) return
        endCall()
        notify('Você entrou na chamada em outra janela, então esta saiu.')
      }
      callRef.current = c
      announceCallStart()
      await c.join()
      setCall(c)
      nativeCall.start(title)
      return true
    } catch (e) {
      callRef.current = null
      notify(micError(e))
      return false
    } finally {
      setJoining(false)
    }
  }

  // A second tab/window of the app started a call: hang up here
  useEffect(
    () =>
      onTakeover(() => {
        if (!callRef.current) return
        endCall()
        notify('Você entrou na chamada em outra janela, então esta saiu.')
      }),
    [endCall, notify],
  )

  // Sounds when people enter or leave my call
  useEffect(() => {
    if (!call) return
    let ids = null
    return call.subscribe(() => {
      const now = new Set(call.getSnapshot().peers.map((p) => p.id))
      if (ids) {
        if ([...now].some((id) => !ids.has(id))) sounds.someoneJoined()
        else if ([...ids].some((id) => !now.has(id))) sounds.someoneLeft()
      }
      ids = now
    })
  }, [call])

  // ---------- group hubs (presence, channels, chat) ----------
  // One hub for the group on screen and one for the group of my call (often the same)
  const viewGid = group?.id
  const voiceGid = voice?.gid
  useEffect(() => {
    const hubs = hubsRef.current
    const need = new Set(hasName ? [viewGid, voiceGid].filter(Boolean) : [])
    for (const [gid, h] of hubs) {
      if (!need.has(gid)) {
        h.leave()
        hubs.delete(gid)
      }
    }
    for (const gid of need) {
      if (hubs.has(gid)) continue
      const g = groupsRef.current.find((x) => x.id === gid)
      if (!g) continue
      const h = new GroupHub(g, profileOf(settingsRef.current), (channels) => updateGroups((list) => list.map((x) => (x.id === gid ? { ...x, channels } : x))))
      h.join()
      h.onMessage((m) => {
        const r = routeRef.current
        const looking = document.visibilityState === 'visible' && r.page === 'group' && r.id === gid && (r.ch === m.ch || (!r.ch && m.ch === h.getSnapshot().channels.find((c) => c.type === 'text')?.id))
        if (!looking) sounds.message()
      })
      hubs.set(gid, h)
    }
    setHubTick((t) => t + 1)
  }, [viewGid, voiceGid, hasName, updateGroups])

  useEffect(
    () => () => {
      for (const h of hubsRef.current.values()) h.leave()
      hubsRef.current.clear()
    },
    [],
  )

  const hub = viewGid ? hubsRef.current.get(viewGid) : null
  const voiceHub = voiceGid ? hubsRef.current.get(voiceGid) : null

  useEffect(() => {
    for (const h of hubsRef.current.values()) h.setMe(profileOf(settings))
  }, [settings.name, settings.profile, hub, voiceHub]) // eslint-disable-line react-hooks/exhaustive-deps

  // Mirror call state (mute, camera, screen) into the group presence
  useEffect(() => {
    if (!call || !voiceHub) return
    const sync = () => {
      const { self } = call.getSnapshot()
      voiceHub.setMe({ muted: self.muted || self.deafened, deafened: self.deafened, cam: !!self.cam, screen: !!self.screen })
    }
    sync()
    return call.subscribe(sync)
  }, [call, voiceHub])

  const joinVoice = async (g, c) => {
    if (joiningRef.current) return // ignore double clicks while connecting
    if (voiceRef.current?.gid === g.id && voiceRef.current.chId === c.id) {
      go(`/g/${g.id}/${c.id}`)
      return
    }
    joiningRef.current = true
    try {
      if (callRef.current) await endCall(false)
      const ok = await startCall(`${g.id}:${c.id}`, g.secret, `${g.name} · ${c.name}`)
      if (!ok) return
      const v = { gid: g.id, chId: c.id, label: `${c.name} / ${g.name}` }
      voiceRef.current = v
      setVoice(v)
      hubsRef.current.get(g.id)?.setMe({ channel: c.id })
      sounds.join()
      go(`/g/${g.id}/${c.id}`)
    } finally {
      joiningRef.current = false
    }
  }

  const leaveCall = async () => {
    sounds.leave()
    await endCall()
  }

  // "Desligar" button on the Android notification
  const hangupRef = useRef(null)
  hangupRef.current = leaveCall
  useEffect(() => nativeCall.onHangup(() => hangupRef.current?.()), [])

  // ---------- render ----------
  const closeSettings = () => {
    setSettingsTab(null)
    micRef.current?.setLoopback(false)
    if (!callRef.current && micRef.current) {
      micRef.current.close()
      micRef.current = null
    }
  }

  let page
  if (group && hasName && hub) {
    page = (
      <GroupView
        groups={groups}
        group={group}
        hub={hub}
        voiceHub={voiceHub}
        call={call}
        voice={voice}
        viewId={route.ch}
        settings={settings}
        update={update}
        invite={inviteLink(group)}
        onSelect={(c) => go(`/g/${group.id}/${c.id}`)}
        onJoinVoice={(c) => joinVoice(group, c)}
        onLeaveCall={leaveCall}
        onAddChannel={(name, type) => {
          const c = newChannel(name, type)
          hub.setChannels([...hub.getSnapshot().channels, c])
          if (type === 'text') go(`/g/${group.id}/${c.id}`)
        }}
        onRemoveChannel={(id) => hub.setChannels(hub.getSnapshot().channels.filter((c) => c.id !== id))}
        onLeaveGroup={() => {
          if (voice?.gid === group.id) leaveCall()
          updateGroups((list) => list.filter((g) => g.id !== group.id))
          go('')
        }}
        onHome={() => go('')}
        onOpenGroup={(g) => go(`/g/${g.id}`)}
        openSettings={setSettingsTab}
        notify={notify}
      />
    )
  } else if (call && !voice) {
    page = (
      <CallView
        call={call}
        settings={settings}
        update={update}
        title={call.roomId}
        link={`${appOrigin()}/#${encodeURIComponent(call.roomId)}`}
        headerExtra={<span className="brand-dot" />}
        onLeave={leaveCall}
        openSettings={setSettingsTab}
        notify={notify}
      />
    )
  } else {
    page = (
      <Home
        name={settings.name}
        setName={(name) => update((s) => ({ ...s, name }))}
        groups={groups}
        joining={joining}
        initialRoom={route.room}
        onOpenGroup={(g) => go(`/g/${g.id}`)}
        onCreateGroup={(name) => {
          const g = createGroup(name)
          updateGroups((list) => [...list, g])
          go(`/g/${g.id}`)
        }}
        onJoinInvite={(text) => {
          const g = parseInvite(text)
          if (!g) {
            notify('Não reconheci esse convite. Cole o link inteiro.')
            return false
          }
          updateGroups((list) => (list.some((x) => x.id === g.id) ? list : [...list, g]))
          go(`/g/${g.id}`)
          return true
        }}
        onQuickRoom={async ({ room, password }) => {
          if (joiningRef.current) return
          joiningRef.current = true
          try {
            if (await startCall(room, password)) {
              sounds.join()
              history.replaceState(null, '', `#${encodeURIComponent(room)}`)
            }
          } finally {
            joiningRef.current = false
          }
        }}
        openSettings={setSettingsTab}
      />
    )
  }

  const onHome = !(group && hasName && hub) && !(call && !voice)

  return (
    <>
      {page}
      {call && <CallAudio call={call} settings={settings} />}
      {call && voice && onHome && (
        <div className="voice-bar">
          <span className="voice-ok">Voz conectada</span>
          <button className="link-btn" onClick={() => go(`/g/${voice.gid}/${voice.chId}`)}>
            {voice.label}
          </button>
          <button className="icon-btn plain danger-hover" onClick={leaveCall} aria-label="Desconectar da voz" title="Desconectar">
            <PhoneOffIcon width="18" height="18" />
          </button>
        </div>
      )}
      {route.page === 'group' && !group && route.id && (
        <div className="toast" onClick={() => go('')}>
          Você não está nesse grupo. Peça um convite.
        </div>
      )}
      {route.page === 'group' && group && !hasName && <div className="toast">Coloque seu nome para entrar em “{group.name}”.</div>}
      {settingsTab && (
        <SettingsModal
          tab={settingsTab}
          setTab={setSettingsTab}
          settings={settings}
          update={update}
          devices={devices}
          refreshDevices={refreshDevices}
          getMic={getMic}
          micRef={micRef}
          call={call}
          notify={notify}
          onClose={closeSettings}
        />
      )}
      {toast && (
        <div className="toast" role="status" onClick={() => setToast(null)}>
          {toast}
        </div>
      )}
    </>
  )
}
