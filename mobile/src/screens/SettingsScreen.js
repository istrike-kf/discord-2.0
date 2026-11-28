import { Pressable, ScrollView, Text, View } from 'react-native'
import { ChevronRight } from 'lucide-react-native'
import { store, useApp } from '../lib/store'
import { C } from '../ui/theme'
import { Avatar, Segmented, STATUS, Toggle, s } from '../ui/kit'

export default function SettingsScreen({ navigation, route }) {
  const part = route.params?.part
  const show = (k) => !part || part === k
  const { settings } = useApp()
  const set = (part, patch) => store.updateSettings((st) => ({ ...st, [part]: { ...st[part], ...patch } }))
  const a = settings.audio
  const v = settings.video
  const sc = settings.screen
  return (
    <ScrollView style={s.screen} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }}>
      {!part && <Pressable onPress={() => navigation.navigate('Profile')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line }}>
        <Avatar name={settings.name} uri={settings.profile.avatar} size={52} status={settings.profile.status} ring={C.panel} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>{settings.name}</Text>
          <Text style={s.hint}>{(STATUS[settings.profile.status] || STATUS.online).label} · Editar perfil</Text>
        </View>
        <ChevronRight color={C.muted} size={20} />
      </Pressable>}

      {show('voz') && <View style={card}>
        <Text style={s.label}>Voz</Text>
        <Toggle label="Redução de ruído" hint="Tira ventilador, teclado e barulho de fundo." value={a.noiseSuppression} onChange={(x) => set('audio', { noiseSuppression: x })} />
        <Toggle label="Cancelamento de eco" hint="Desligue só se estiver de fone." value={a.echoCancellation} onChange={(x) => set('audio', { echoCancellation: x })} />
        <Toggle label="Ganho automático" hint="Equaliza o volume da sua voz." value={a.autoGainControl} onChange={(x) => set('audio', { autoGainControl: x })} />
        <Toggle label="Começar no alto-falante" hint="Desligado: começa no fone do celular." value={a.speakerDefault} onChange={(x) => set('audio', { speakerDefault: x })} />
        <Text style={[s.label, { marginTop: 14, marginBottom: 8 }]}>Qualidade da voz</Text>
        <Segmented value={a.bitrate} onChange={(x) => set('audio', { bitrate: x })} options={[[32, '32k'], [64, '64k'], [96, '96k'], [128, '128k']]} />
        <Text style={[s.hint, { marginTop: 8 }]}>Essas opções valem a partir da próxima chamada.</Text>
      </View>}

      {show('camera') && <View style={[card, { gap: 8 }]}>
        <Text style={s.label}>Câmera</Text>
        <Segmented value={v.resolution} onChange={(x) => set('video', { resolution: x })} options={[['360', '360p'], ['480', '480p'], ['720', '720p'], ['1080', '1080p']]} />
        <Segmented value={v.fps} onChange={(x) => set('video', { fps: x })} options={[[15, '15 fps'], [24, '24 fps'], [30, '30 fps']]} />
        <Segmented value={v.bitrate} onChange={(x) => set('video', { bitrate: x })} options={[[500, '0,5 Mb'], [1500, '1,5 Mb'], [2500, '2,5 Mb'], [4000, '4 Mb']]} />
        <Segmented value={v.facing} onChange={(x) => set('video', { facing: x })} options={[['user', 'Frontal'], ['environment', 'Traseira']]} />
      </View>}

      {show('tela') && <View style={[card, { gap: 8 }]}>
        <Text style={s.label}>Compartilhar tela</Text>
        <Segmented value={sc.fps} onChange={(x) => set('screen', { fps: x })} options={[[5, '5 fps'], [15, '15 fps'], [30, '30 fps']]} />
        <Segmented value={sc.bitrate} onChange={(x) => set('screen', { bitrate: x })} options={[[1500, '1,5 Mb'], [2500, '2,5 Mb'], [5000, '5 Mb'], [8000, '8 Mb']]} />
        <Text style={s.hint}>O Android só permite transmitir a imagem da tela; o som dela fica de fora.</Text>
      </View>}

      <Text style={[s.hint, { textAlign: 'center', marginTop: 12, color: C.muted }]}>Discord 2.0 · app nativo</Text>
    </ScrollView>
  )
}

const card = { backgroundColor: C.panel, borderRadius: 14, padding: 16 }
