import { Alert, ScrollView, Text, View } from 'react-native'
import { store, useApp } from '../lib/store'
import { C } from '../ui/theme'
import { Field, Segmented, Toggle, s } from '../ui/kit'

export default function SettingsScreen() {
  const { settings } = useApp()
  const set = (part, patch) => store.updateSettings((st) => ({ ...st, [part]: { ...st[part], ...patch } }))
  const a = settings.audio
  const v = settings.video
  const sc = settings.screen
  return (
    <ScrollView style={s.screen} contentContainerStyle={{ padding: 16, gap: 22, paddingBottom: 48 }}>
      <Field
        label="Seu nome"
        defaultValue={settings.name}
        maxLength={32}
        onEndEditing={(e) => {
          const name = e.nativeEvent.text.trim()
          if (name) store.updateSettings((st) => ({ ...st, name }))
          else Alert.alert('O nome não pode ficar vazio')
        }}
      />

      <View>
        <Text style={s.label}>Voz</Text>
        <Toggle label="Redução de ruído" hint="Tira ventilador, teclado e barulho de fundo." value={a.noiseSuppression} onChange={(x) => set('audio', { noiseSuppression: x })} />
        <Toggle label="Cancelamento de eco" hint="Desligue só se estiver de fone." value={a.echoCancellation} onChange={(x) => set('audio', { echoCancellation: x })} />
        <Toggle label="Ganho automático" hint="Equaliza o volume da sua voz." value={a.autoGainControl} onChange={(x) => set('audio', { autoGainControl: x })} />
        <Toggle label="Começar no alto-falante" hint="Desligado: começa no fone do celular." value={a.speakerDefault} onChange={(x) => set('audio', { speakerDefault: x })} />
        <Text style={[s.hint, { marginTop: 8 }]}>Essas opções valem a partir da próxima chamada.</Text>
      </View>

      <View style={{ gap: 8 }}>
        <Text style={s.label}>Qualidade da voz</Text>
        <Segmented value={a.bitrate} onChange={(x) => set('audio', { bitrate: x })} options={[[32, '32k'], [64, '64k'], [96, '96k'], [128, '128k']]} />
      </View>

      <View style={{ gap: 8 }}>
        <Text style={s.label}>Câmera</Text>
        <Segmented value={v.resolution} onChange={(x) => set('video', { resolution: x })} options={[['360', '360p'], ['480', '480p'], ['720', '720p'], ['1080', '1080p']]} />
        <Segmented value={v.fps} onChange={(x) => set('video', { fps: x })} options={[[15, '15 fps'], [24, '24 fps'], [30, '30 fps']]} />
        <Segmented value={v.bitrate} onChange={(x) => set('video', { bitrate: x })} options={[[500, '0,5 Mb'], [1500, '1,5 Mb'], [2500, '2,5 Mb'], [4000, '4 Mb']]} />
        <Segmented value={v.facing} onChange={(x) => set('video', { facing: x })} options={[['user', 'Frontal'], ['environment', 'Traseira']]} />
      </View>

      <View style={{ gap: 8 }}>
        <Text style={s.label}>Compartilhar tela</Text>
        <Segmented value={sc.fps} onChange={(x) => set('screen', { fps: x })} options={[[5, '5 fps'], [15, '15 fps'], [30, '30 fps']]} />
        <Segmented value={sc.bitrate} onChange={(x) => set('screen', { bitrate: x })} options={[[1500, '1,5 Mb'], [2500, '2,5 Mb'], [5000, '5 Mb'], [8000, '8 Mb']]} />
        <Text style={s.hint}>O Android só permite transmitir a imagem da tela; o som dela fica de fora.</Text>
      </View>

      <Text style={[s.hint, { textAlign: 'center', marginTop: 12, color: C.muted }]}>Discord 2.0 · app nativo</Text>
    </ScrollView>
  )
}
