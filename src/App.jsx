import { useCallback, useEffect, useRef, useState } from 'react'
import { loadSettings, saveSettings } from './lib/settings.js'
import { MicPipeline } from './lib/media.js'
import { Call } from './lib/call.js'
import { GroupHub } from './lib/group.js'
import { createGroup, inviteLink, loadGroups, newChannel, parseInvite, saveGroups } from './lib/groups.js'
import { levelStore } from './lib/levelStore.js'
import { useDevices } from './lib/useDevices.js'
import { micError } from './lib/errors.js'
import { appOrigin, listenForLinks, nativeCall } from './lib/native.js'
import Home from './components/Home.jsx'
import GroupView from './components/GroupView.jsx'
import CallView from './components/CallView.jsx'
import SettingsModal from './components/SettingsModal.jsx'

function parseRoute() {
  const h = location.hash.slice(1)
  let m
  if ((m = h.match(/^\/g\/([a-z0-9]+)/))) return { page: 'group', id: m[1] }
  if (h.startsWith('/convite/')) return { page: 'invite', text: h }
  if (h && !h.startsWith('/')) return { page: 'home', room: decodeURIComponent(h) }
  return { page: 'home' }
}

const go = (hash) => {
  if (location.hash !== hash) location.hash = hash
}

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [groups, setGroups] = useState(loadGroups)
  const [route, setRoute] = useState(parseRoute)
  const [call, setCall] = useState(null)
  const [channelId, setChannelId] = useState(null)
  const [hub, setHub] = useState(null)
  const [settingsTab, setSettingsTab] = useState(null)
  const [toast, setToast] = useState(null)
  const [joining, setJoining] = useState(false)
  const [devices, refreshDevices] = useDevices()
  const micRef = useRef(null)
  const callRef = useRef(null)
  const settingsRef = useRef(settings)
  settingsRef.current = settings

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
    notify.t = setTimeout(() => setToast(null), 5000)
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
    callRef.current = null
    setCall(null)
    setChannelId(null)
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
      callRef.current = c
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

  // ---------- group hub (presence + channels) ----------
  const groupId = group?.id
  useEffect(() => {
    if (!groupId || !hasName) return
    const g = groups.find((x) => x.id === groupId)
    const h = new GroupHub(g, settingsRef.current.name, (channels) =>
      updateGroups((list) => list.map((x) => (x.id === groupId ? { ...x, channels } : x))),
    )
    h.join()
    setHub(h)
    return () => {
      h.leave()
      setHub(null)
      endCall()
    }
  }, [groupId, hasName]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    hub?.setMe({ name: settings.name })
  }, [hub, settings.name])

  // Mirror call state (mute, camera, screen) into the group presence
  useEffect(() => {
    if (!call || !hub) return
    const sync = () => {
      const { self } = call.getSnapshot()
      hub.setMe({ muted: self.muted || self.deafened, deafened: self.deafened, cam: !!self.cam, screen: !!self.screen })
    }
    sync()
    return call.subscribe(sync)
  }, [call, hub])

  const joinChannel = async (c) => {
    if (callRef.current) await endCall(false)
    const ok = await startCall(`${group.id}:${c.id}`, group.secret, `${group.name} · ${c.name}`)
    if (ok) {
      setChannelId(c.id)
      hub?.setMe({ channel: c.id })
    }
  }

  // "Desligar" button on the Android notification
  const hangupRef = useRef(null)
  useEffect(() => nativeCall.onHangup(() => hangupRef.current?.()), [])

  const leaveChannel = async () => {
    await endCall()
    hub?.setMe({ channel: null, muted: false, deafened: false, cam: false, screen: false })
  }

  hangupRef.current = () => (group ? leaveChannel() : endCall())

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
        group={group}
        hub={hub}
        call={call}
        channelId={channelId}
        settings={settings}
        update={update}
        invite={inviteLink(group)}
        onJoinChannel={joinChannel}
        onLeaveCall={leaveChannel}
        onBack={() => go('')}
        onAddChannel={(name) => hub.setChannels([...hub.getSnapshot().channels, newChannel(name)])}
        onRemoveChannel={(id) => hub.setChannels(hub.getSnapshot().channels.filter((c) => c.id !== id))}
        onLeaveGroup={() => {
          updateGroups((list) => list.filter((g) => g.id !== group.id))
          go('')
        }}
        openSettings={setSettingsTab}
        notify={notify}
      />
    )
  } else if (call && !group) {
    page = (
      <CallView
        call={call}
        settings={settings}
        update={update}
        title={call.roomId}
        link={`${appOrigin()}/#${encodeURIComponent(call.roomId)}`}
        headerExtra={<span className="brand-dot" />}
        onLeave={endCall}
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
          if (await startCall(room, password)) history.replaceState(null, '', `#${encodeURIComponent(room)}`)
        }}
        openSettings={setSettingsTab}
      />
    )
  }

  return (
    <>
      {page}
      {route.page === 'group' && !group && route.id && (
        <div className="toast" onClick={() => go('')}>Você não está nesse grupo. Peça um convite.</div>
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
