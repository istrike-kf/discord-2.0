import { useLayoutEffect, useState } from 'react'
import { Dimensions, FlatList, Modal, Pressable, Text, View } from 'react-native'
import { RTCView } from 'react-native-webrtc'
import { Headphones, HeadphoneOff, MessageSquare, Mic, MicOff, MonitorUp, MonitorX, PhoneOff, SwitchCamera, Video, VideoOff, Volume2, Ear } from 'lucide-react-native'
import { store, useApp, useLive } from '../lib/store'
import { channelType } from '../lib/group'
import { C } from '../ui/theme'
import { Avatar, Button, IconButton, s } from '../ui/kit'

export default function VoiceScreen({ navigation }) {
  const { call, voice, groups } = useApp()
  const snap = useLive(call)
  const [focus, setFocus] = useState(null) // screen stream shown full size
  const [volumeFor, setVolumeFor] = useState(null)

  useLayoutEffect(() => {
    navigation.setOptions({ title: voice ? `🔊 ${voice.label.split(' / ')[0]}` : 'Chamada' })
  }, [navigation, voice])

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

  const screens = []
  if (self.screen) screens.push({ key: 'screen:self', name: 'Sua tela', stream: self.screen })
  for (const p of peers) if (p.screen) screens.push({ key: `screen:${p.id}`, name: `Tela de ${p.name}`, stream: p.streams.screen })
  const big = screens.find((x) => x.key === focus) || screens[0]

  const tiles = [
    { key: 'self', name: `${self.name} (você)`, speaking: self.speaking, muted: self.muted || self.deafened, stream: self.cam, mirror: self.camFacing !== 'environment' },
    ...peers.map((p) => ({ key: p.id, peer: p, name: p.name, speaking: p.speaking, muted: p.muted, stream: p.cam ? p.streams.cam : null })),
  ]
  const W = Dimensions.get('window').width
  const cols = tiles.length > 2 ? 2 : 1
  const tileW = (W - 16 * 2 - 10 * (cols - 1)) / cols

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

  return (
    <View style={s.screen}>
      {snap.error ? <Text style={{ color: '#fff', backgroundColor: 'rgba(240,71,91,0.3)', padding: 10, margin: 12, borderRadius: 10 }}>{snap.error}</Text> : null}

      <FlatList
        data={tiles}
        key={cols}
        numColumns={cols}
        keyExtractor={(t) => t.key}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        columnWrapperStyle={cols > 1 ? { gap: 10 } : undefined}
        ListHeaderComponent={
          big ? (
            <View style={{ marginBottom: 10 }}>
              <View style={{ width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000', borderRadius: 14, overflow: 'hidden' }}>
                <RTCView streamURL={big.stream.toURL()} objectFit="contain" style={{ flex: 1 }} />
                <View style={label}>
                  <Text style={liveBadge}>AO VIVO</Text>
                  <Text style={{ color: '#fff', fontWeight: '600' }}>{big.name}</Text>
                </View>
              </View>
              {screens.length > 1 && (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  {screens.map((x) => (
                    <Pressable key={x.key} onPress={() => setFocus(x.key)} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: x.key === big.key ? C.accent : C.panel2 }}>
                      <Text style={{ color: '#fff', fontSize: 13 }}>{x.name}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          ) : null
        }
        ListFooterComponent={peers.length === 0 ? <Text style={[s.hint, { textAlign: 'center', marginTop: 12 }]}>Esperando alguém entrar no canal…</Text> : null}
        renderItem={({ item: t }) => (
          <Pressable
            onPress={t.peer ? () => setVolumeFor(t.peer) : undefined}
            style={{ width: tileW, aspectRatio: cols > 1 ? 1 : 16 / 10, borderRadius: 14, overflow: 'hidden', backgroundColor: C.panel, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: t.speaking ? C.green : 'transparent' }}
          >
            {t.stream ? (
              <RTCView streamURL={t.stream.toURL()} objectFit="cover" mirror={!!t.mirror} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
            ) : (
              <Avatar name={t.name} size={cols > 1 ? 64 : 84} />
            )}
            <View style={label}>
              <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }} numberOfLines={1}>
                {t.name}
              </Text>
              {t.muted && <MicOff color={C.red} size={14} />}
            </View>
          </Pressable>
        )}
      />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, padding: 14, paddingBottom: 22, backgroundColor: C.bg3 }}>
        <IconButton label="Microfone" active={false} onPress={() => call.setMuted(!self.muted)} icon={self.muted || self.deafened ? <MicOff color={C.red} size={22} /> : <Mic color="#fff" size={22} />} />
        <IconButton label="Ensurdecer" onPress={() => call.setDeafened(!self.deafened)} icon={self.deafened ? <HeadphoneOff color={C.red} size={22} /> : <Headphones color="#fff" size={22} />} />
        <IconButton label={self.speaker ? 'Usar fone do celular' : 'Usar alto-falante'} active={self.speaker} onPress={() => call.setSpeaker(!self.speaker)} icon={self.speaker ? <Volume2 color="#fff" size={22} /> : <Ear color="#fff" size={22} />} />
        <IconButton label="Câmera" active={!!self.cam} onPress={toggleCam} icon={self.cam ? <Video color="#fff" size={22} /> : <VideoOff color="#fff" size={22} />} />
        {self.cam && <IconButton label="Trocar câmera" onPress={() => call.flipCam()} icon={<SwitchCamera color="#fff" size={22} />} />}
        <IconButton label="Compartilhar tela" active={!!self.screen} onPress={toggleScreen} icon={self.screen ? <MonitorX color="#fff" size={22} /> : <MonitorUp color="#fff" size={22} />} />
        {textChannel && <IconButton label="Chat" onPress={() => navigation.navigate('Chat', { gid: voice.gid, chId: textChannel.id })} icon={<MessageSquare color="#fff" size={22} />} />}
        <IconButton
          label="Desconectar"
          danger
          onPress={async () => {
            await store.leaveCall()
            navigation.goBack()
          }}
          icon={<PhoneOff color="#fff" size={22} />}
        />
      </View>

      <Modal visible={!!volumeFor} transparent animationType="fade" onRequestClose={() => setVolumeFor(null)}>
        <Pressable onPress={() => setVolumeFor(null)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 }}>
          {volumeFor && (
            <View style={s.card}>
              <Text style={{ color: C.text, fontSize: 18, fontWeight: '800' }}>Volume de {volumeFor.name}</Text>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {[0, 0.25, 0.5, 1, 1.5, 2].map((v) => {
                  const cur = peers.find((p) => p.id === volumeFor.id)?.volume ?? 1
                  return (
                    <Pressable key={v} onPress={() => call.setPeerVolume(volumeFor.id, v)} style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, backgroundColor: cur === v ? C.accent : C.panel2 }}>
                      <Text style={{ color: '#fff', fontWeight: '700' }}>{v === 0 ? 'Mudo' : `${v * 100}%`}</Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          )}
        </Pressable>
      </Modal>
    </View>
  )
}

const label = { position: 'absolute', left: 8, bottom: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }
const liveBadge = { color: '#fff', backgroundColor: C.red, fontSize: 10, fontWeight: '800', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }
