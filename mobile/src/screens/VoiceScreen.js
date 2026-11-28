import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DeviceEventEmitter, Modal, NativeModules, Pressable, ScrollView, StatusBar, Text, useWindowDimensions, View } from 'react-native'
import { RTCView } from 'react-native-webrtc'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ear, Expand, PictureInPicture2, VolumeX, Headphones, HeadphoneOff, MessageSquare, Mic, MicOff, MonitorUp, MonitorX, PhoneOff, Shrink, SwitchCamera, Video, VideoOff, Volume2 } from 'lucide-react-native'
import { store, useApp, useLive } from '../lib/store'
import { channelType } from '../lib/group'
import { C } from '../ui/theme'
import { Avatar, Button, IconButton, s } from '../ui/kit'
import ProfileSheet from '../ui/ProfileSheet'

const D2Call = NativeModules.D2Call

/** Calls onDouble on a quick second tap, onSingle otherwise. */
function useTaps(onSingle, onDouble) {
  const last = useRef(0)
  const timer = useRef(null)
  return () => {
    const now = Date.now()
    if (now - last.current < 300) {
      clearTimeout(timer.current)
      last.current = 0
      onDouble?.()
    } else {
      last.current = now
      timer.current = setTimeout(() => onSingle?.(), 300)
    }
  }
}

export default function VoiceScreen({ navigation }) {
  const { call, voice, groups, settings } = useApp()
  const snap = useLive(call)
  const hubSnap = useLive(voice ? store.hub(voice.gid) : null)
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const landscape = width > height
  const [focus, setFocus] = useState(null) // which shared screen / camera is on the stage
  const [full, setFull] = useState(false) // stage in full screen
  const [person, setPerson] = useState(null)
  const [pip, setPip] = useState(false) // app is showing as a floating window

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('D2Pip', (e) => {
      setPip(!!e?.active)
      if (e?.active) setFull(false) // the full screen dialog is not part of the PiP window
    })
    return () => sub.remove()
  }, [])

  useLayoutEffect(() => {
    navigation.setOptions({ title: voice ? `🔊 ${voice.label.split(' / ')[0]}` : 'Chamada', headerShown: !landscape && !pip })
  }, [navigation, voice, landscape, pip])

  // Leaving full screen (or this screen) gives rotation back to the phone
  useEffect(() => {
    D2Call?.setImmersive(full)
    D2Call?.setOrientation(full ? 'landscape' : 'auto')
  }, [full])
  useEffect(
    () => () => {
      D2Call?.setImmersive(false)
      D2Call?.setOrientation('auto')
      D2Call?.setPip(false, 16, 9)
    },
    [],
  )

  // Leaving the app while watching someone's screen turns it into a floating window (PiP)
  const watching = !!snap && (!!snap.self.screen || snap.peers.some((p) => p.screen))
  useEffect(() => {
    D2Call?.setPip(watching, 16, 9)
  }, [watching])

  if (!call || !snap || !voice) {
    return (
      <View style={[s.screen, { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }]}>
        <Text style={s.text}>Você não está em nenhuma chamada.</Text>
        <Button title="Voltar" kind="ghost" onPress={() => navigation.goBack()} />
      </View>
    )
  }

  const { self, peers } = snap
  const group = groups.find((g) => g.id === voice.gid)
  const textChannel = group?.channels.find((c) => channelType(c) === 'text')
  const profileOf = (did) => hubSnap?.profiles?.[did] || hubSnap?.members?.find((m) => m.did === did) || {}

  // Everything that can go on the stage: shared screens first, then cameras
  const streams = []
  if (self.screen) streams.push({ key: 'screen:self', name: 'Sua tela', stream: self.screen, live: true })
  for (const p of peers) if (p.screen) streams.push({ key: `screen:${p.id}`, name: `Tela de ${p.name}`, stream: p.streams.screen, live: true, peerId: p.id, audio: p.screenAudio, muted: p.screenMuted })
  for (const p of peers) if (p.cam) streams.push({ key: `cam:${p.id}`, name: p.name, stream: p.streams.cam })
  if (self.cam) streams.push({ key: 'cam:self', name: 'Sua câmera', stream: self.cam, mirror: self.camFacing !== 'environment' })
  const stage = streams.find((x) => x.key === focus) || streams.find((x) => x.live) || null

  const people = [
    { key: 'self', name: `${self.name}`, me: true, avatar: settings.profile.avatar, speaking: self.speaking, muted: self.muted || self.deafened, cam: self.cam, mirror: self.camFacing !== 'environment', camKey: 'cam:self' },
    ...peers.map((p) => ({ key: p.id, peer: p, name: p.name, avatar: profileOf(p.did).avatar, speaking: p.speaking, muted: p.muted, cam: p.cam ? p.streams.cam : null, camKey: `cam:${p.id}` })),
  ]

  const guard = (fn) => async () => {
    try {
      await fn()
    } catch (e) {
      if (!/cancel|denied|NotAllowed/i.test(String(e?.message || e))) store.notify(String(e?.message || e))
    }
  }
  const toggleCam = guard(async () => {
    if (self.cam) return call.stopCam()
    if (!(await store.ensurePermissions(['cam']))) return store.notify('Sem permissão de câmera.')
    await call.startCam()
  })
  const toggleScreen = guard(async () => (self.screen ? call.stopScreen() : call.startScreen()))
  const leave = async () => {
    setFull(false)
    await store.leaveCall()
    navigation.goBack()
  }

  const openPerson = (t) => {
    if (t.me) return setPerson({ name: settings.name, ...settings.profile, self: true })
    setPerson({ ...profileOf(t.peer.did), name: t.peer.name, peerId: t.peer.id })
  }

  // ---------- pieces ----------
  const btn = landscape ? 44 : 52
  const ic = landscape ? 20 : 22
  const controls = (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: landscape ? 'nowrap' : 'wrap',
        justifyContent: 'center',
        gap: landscape ? 10 : 12,
        paddingTop: landscape ? 8 : 14,
        paddingBottom: (landscape ? 8 : 14) + insets.bottom,
        paddingLeft: 12 + insets.left,
        paddingRight: 12 + insets.right,
        backgroundColor: C.bg3,
      }}
    >
      <IconButton size={btn} label="Microfone" onPress={() => call.setMuted(!self.muted)} icon={self.muted || self.deafened ? <MicOff color={C.red} size={ic} /> : <Mic color="#fff" size={ic} />} />
      <IconButton size={btn} label="Ensurdecer" onPress={() => call.setDeafened(!self.deafened)} icon={self.deafened ? <HeadphoneOff color={C.red} size={ic} /> : <Headphones color="#fff" size={ic} />} />
      <IconButton size={btn} label={self.speaker ? 'Usar fone do celular' : 'Usar alto-falante'} active={self.speaker} onPress={() => call.setSpeaker(!self.speaker)} icon={self.speaker ? <Volume2 color="#fff" size={ic} /> : <Ear color="#fff" size={ic} />} />
      <IconButton size={btn} label="Câmera" active={!!self.cam} onPress={toggleCam} icon={self.cam ? <Video color="#fff" size={ic} /> : <VideoOff color="#fff" size={ic} />} />
      {self.cam && <IconButton size={btn} label="Trocar câmera" onPress={() => call.flipCam()} icon={<SwitchCamera color="#fff" size={ic} />} />}
      <IconButton size={btn} label="Compartilhar tela" active={!!self.screen} onPress={toggleScreen} icon={self.screen ? <MonitorX color="#fff" size={ic} /> : <MonitorUp color="#fff" size={ic} />} />
      {textChannel && <IconButton size={btn} label="Chat" onPress={() => navigation.navigate('Chat', { gid: voice.gid, chId: textChannel.id })} icon={<MessageSquare color="#fff" size={ic} />} />}
      <IconButton size={btn} label="Desconectar" danger onPress={leave} icon={<PhoneOff color="#fff" size={ic} />} />
    </View>
  )

  const stageView = stage ? (
    <Stage item={stage} onFull={() => setFull(true)} landscape={landscape} onSound={stage.peerId ? () => call.setScreenMuted(stage.peerId, !stage.muted) : null}>
      {streams.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingTop: 8 }}>
          {streams.map((x) => (
            <Pressable key={x.key} onPress={() => setFocus(x.key)} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: x.key === stage.key ? C.accent : C.panel2 }}>
              <Text style={{ color: '#fff', fontSize: 12.5 }}>{x.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </Stage>
  ) : null

  const tileFor = (t, size) => (
    <PersonTile
      key={t.key}
      t={t}
      size={size}
      onPress={() => (t.cam ? setFocus(t.camKey) : openPerson(t))}
      onLongPress={() => openPerson(t)}
    />
  )

  let body
  if (stage && landscape) {
    // stage on the left, people in a column on the right
    body = (
      <View style={{ flex: 1, flexDirection: 'row', paddingLeft: 8 + insets.left, paddingRight: 8 + insets.right, paddingTop: 8 + insets.top, gap: 8 }}>
        <View style={{ flex: 1 }}>{stageView}</View>
        <ScrollView style={{ width: 120, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>
          {people.map((t) => tileFor(t, 112))}
        </ScrollView>
      </View>
    )
  } else if (stage) {
    // stage on top, a row of people below
    body = (
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }}>
        {stageView}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {people.map((t) => tileFor(t, 104))}
        </ScrollView>
      </ScrollView>
    )
  } else {
    // only people: a grid that fills the space
    const cols = landscape ? Math.min(4, Math.max(2, people.length)) : people.length > 2 ? 2 : 1
    const usable = width - insets.left - insets.right - 24 - (cols - 1) * 10
    const w = usable / cols
    body = (
      <ScrollView contentContainerStyle={{ padding: 12, paddingLeft: 12 + insets.left, paddingRight: 12 + insets.right, paddingTop: 12 + (landscape ? insets.top : 0), flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {people.map((t) => (
          <PersonTile key={t.key} t={t} width={w} height={landscape ? Math.min(w * 0.75, height * 0.6) : cols > 1 ? w : Math.min(w * 0.62, 320)} onPress={() => openPerson(t)} />
        ))}
        {peers.length === 0 && <Text style={[s.hint, { width: '100%', textAlign: 'center', marginTop: 8 }]}>Esperando alguém entrar no canal…</Text>}
      </ScrollView>
    )
  }

  if (pip && stage) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <RTCView streamURL={stage.stream.toURL()} objectFit="contain" mirror={!!stage.mirror} style={{ flex: 1 }} />
      </View>
    )
  }

  return (
    <View style={s.screen}>
      {snap.error ? <Text style={{ color: '#fff', backgroundColor: 'rgba(240,71,91,0.3)', padding: 10, margin: 12, borderRadius: 10 }}>{snap.error}</Text> : null}
      {body}
      {controls}

      {/* full screen stage */}
      <Modal visible={full && !!stage} animationType="fade" onRequestClose={() => setFull(false)} supportedOrientations={['portrait', 'landscape']} statusBarTranslucent navigationBarTranslucent>
        <StatusBar hidden />
        {stage && <FullStage item={stage} onClose={() => setFull(false)} />}
      </Modal>

      <ProfileSheet profile={person} onClose={() => setPerson(null)}>
        {person?.peerId ? (
          <View style={{ gap: 8 }}>
            <Text style={{ color: C.muted, fontSize: 12, fontWeight: '700' }}>VOLUME</Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {[0, 0.5, 1, 1.5, 2].map((v) => {
                const cur = peers.find((p) => p.id === person.peerId)?.volume ?? 1
                return (
                  <Pressable key={v} onPress={() => call.setPeerVolume(person.peerId, v)} style={{ paddingVertical: 9, paddingHorizontal: 13, borderRadius: 10, backgroundColor: cur === v ? C.accent : C.panel2 }}>
                    <Text style={{ color: '#fff', fontWeight: '700' }}>{v === 0 ? 'Mudo' : `${v * 100}%`}</Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
        ) : null}
      </ProfileSheet>
    </View>
  )
}

function SoundBadge({ item, onSound }) {
  if (!item.peerId) return null
  if (!item.audio) return <Text style={noSound}>🔇 sem som</Text>
  return (
    <Pressable onPress={onSound} hitSlop={8} accessibilityLabel={item.muted ? 'Ligar o som da tela' : 'Desligar o som da tela'} style={soundBtn}>
      {item.muted ? <VolumeX color={C.red} size={18} /> : <Volume2 color="#fff" size={18} />}
    </Pressable>
  )
}

function Stage({ item, onFull, landscape, onSound, children }) {
  const tap = useTaps(null, onFull)
  return (
    <View style={landscape ? { flex: 1 } : null}>
      <Pressable onPress={tap} style={{ width: '100%', ...(landscape ? { flex: 1 } : { aspectRatio: 16 / 9 }), backgroundColor: '#000', borderRadius: 14, overflow: 'hidden' }}>
        <RTCView streamURL={item.stream.toURL()} objectFit="contain" mirror={!!item.mirror} style={{ flex: 1 }} />
        <View style={label}>
          {item.live && <Text style={liveBadge}>AO VIVO</Text>}
          <Text style={{ color: '#fff', fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>
            {item.name}
          </Text>
          <SoundBadge item={item} onSound={onSound} />
        </View>
        <Pressable onPress={() => D2Call?.enterPip()} hitSlop={8} accessibilityLabel="Janela flutuante" style={{ position: 'absolute', top: 8, right: 54, width: 38, height: 38, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
          <PictureInPicture2 color="#fff" size={19} />
        </Pressable>
        <Pressable onPress={onFull} hitSlop={8} accessibilityLabel="Tela cheia" style={{ position: 'absolute', top: 8, right: 8, width: 38, height: 38, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
          <Expand color="#fff" size={20} />
        </Pressable>
      </Pressable>
      {children}
    </View>
  )
}

function FullStage({ item, onClose }) {
  const [chrome, setChrome] = useState(true)
  const tap = useTaps(() => setChrome((v) => !v), onClose)
  useEffect(() => {
    const t = setTimeout(() => setChrome(false), 3000)
    return () => clearTimeout(t)
  }, [])
  return (
    <Pressable onPress={tap} style={{ flex: 1, backgroundColor: '#000' }}>
      <RTCView streamURL={item.stream.toURL()} objectFit="contain" mirror={!!item.mirror} style={{ flex: 1 }} />
      {chrome && (
        <>
          <View style={[label, { left: 16, bottom: 16 }]}>
            {item.live && <Text style={liveBadge}>AO VIVO</Text>}
            <Text style={{ color: '#fff', fontWeight: '600' }}>{item.name}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12 }}> · toque duas vezes para sair</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Sair da tela cheia" style={{ position: 'absolute', top: 16, right: 16, width: 44, height: 44, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' }}>
            <Shrink color="#fff" size={22} />
          </Pressable>
        </>
      )}
    </Pressable>
  )
}

function PersonTile({ t, size, width, height, onPress, onLongPress }) {
  const w = width ?? size
  const h = height ?? size
  const small = Math.min(w, h) < 140
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={{ width: w, height: h, borderRadius: 14, overflow: 'hidden', backgroundColor: C.panel, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: t.speaking ? C.green : 'transparent' }}
    >
      {t.cam ? (
        <RTCView streamURL={t.cam.toURL()} objectFit="cover" mirror={!!(t.me && t.mirror)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      ) : (
        <Avatar name={t.name} uri={t.avatar} size={Math.max(40, Math.min(96, Math.min(w, h) * 0.45))} />
      )}
      <View style={[label, small && { left: 5, bottom: 5, right: 5 }]}>
        <Text style={{ color: '#fff', fontWeight: '600', fontSize: small ? 11.5 : 13, flexShrink: 1 }} numberOfLines={1}>
          {t.me ? `${t.name} (você)` : t.name}
        </Text>
        {t.muted && <MicOff color={C.red} size={small ? 12 : 14} />}
      </View>
    </Pressable>
  )
}

const noSound = { color: '#fff', backgroundColor: 'rgba(0,0,0,0.6)', fontSize: 11, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' }
const soundBtn = { width: 32, height: 32, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' }
const label = { position: 'absolute', left: 8, bottom: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }
const liveBadge = { color: '#fff', backgroundColor: C.red, fontSize: 10, fontWeight: '800', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }
