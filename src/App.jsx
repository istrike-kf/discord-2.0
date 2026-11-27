import { useCallback, useEffect, useRef, useState } from 'react'
import { loadSettings, saveSettings } from './lib/settings.js'
import { MicPipeline } from './lib/media.js'
import { Call } from './lib/call.js'
import { levelStore } from './lib/levelStore.js'
import { useDevices } from './lib/useDevices.js'
import { micError } from './lib/errors.js'
import Lobby from './components/Lobby.jsx'
import CallView from './components/CallView.jsx'
import SettingsModal from './components/SettingsModal.jsx'

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [call, setCall] = useState(null)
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

  const notify = useCallback((msg) => {
    setToast(msg)
    clearTimeout(notify.t)
    notify.t = setTimeout(() => setToast(null), 5000)
  }, [])

  const getMic = useCallback(async () => {
    if (!micRef.current) {
      const m = new MicPipeline()
      m.onLevel = (d) => {
        const a = settingsRef.current.audio
        const thr = a.gateMode === 'off' ? -50 : d.threshold
        levelStore.set({ ...d, threshold: d.threshold })
        callRef.current?.setSelfSpeaking(d.level > thr)
      }
      micRef.current = m
    }
    await micRef.current.update(settingsRef.current.audio)
    refreshDevices()
    return micRef.current
  }, [refreshDevices])

  const releaseMicIfIdle = useCallback(() => {
    if (!callRef.current && micRef.current) {
      micRef.current.close()
      micRef.current = null
    }
  }, [])

  // Apply audio changes live (device, filters, gain, gate)
  useEffect(() => {
    micRef.current?.update(settings.audio).catch((e) => notify(micError(e)))
  }, [settings.audio, notify])

  useEffect(() => {
    call?.updateSettings(settings)
  }, [settings, call])

  const join = async ({ name, room, password }) => {
    setJoining(true)
    try {
      update((s) => ({ ...s, name }))
      const mic = await getMic()
      const c = new Call({ roomId: room, password, mic, settings: { ...settingsRef.current, name } })
      callRef.current = c
      await c.join()
      history.replaceState(null, '', `#${encodeURIComponent(room)}`)
      setCall(c)
    } catch (e) {
      callRef.current = null
      notify(micError(e))
    } finally {
      setJoining(false)
    }
  }

  const leave = async () => {
    await callRef.current?.leave()
    callRef.current = null
    setCall(null)
    micRef.current?.close()
    micRef.current = null
  }

  const closeSettings = () => {
    setSettingsTab(null)
    micRef.current?.setLoopback(false)
    releaseMicIfIdle()
  }

  return (
    <>
      {call ? (
        <CallView call={call} settings={settings} roomId={call.roomId} onLeave={leave} openSettings={setSettingsTab} notify={notify} update={update} />
      ) : (
        <Lobby settings={settings} joining={joining} onJoin={join} openSettings={setSettingsTab} />
      )}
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
