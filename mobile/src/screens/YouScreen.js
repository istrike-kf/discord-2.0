import { useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Check, ChevronRight, Download, Mic, MonitorUp, Pencil, Smile, Video } from 'lucide-react-native'
import { store, useApp } from '../lib/store'
import { C, nameColor } from '../ui/theme'
import { Avatar, STATUS } from '../ui/kit'
import { Sheet } from './ServersScreen'

/** "Você" tab: your profile card plus the settings list. */
export default function YouScreen({ navigation }) {
  const { settings, groups } = useApp()
  const insets = useSafeAreaInsets()
  const p = settings.profile
  const st = STATUS[p.status] || STATUS.online
  const [statusSheet, setStatusSheet] = useState(false)

  const setStatus = (status) => {
    store.updateSettings((x) => ({ ...x, profile: { ...x.profile, status } }))
    setStatusSheet(false)
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg3 }} contentContainerStyle={{ paddingBottom: 32 }}>
      {/* banner + avatar */}
      <View style={{ height: 120 + insets.top, backgroundColor: nameColor(settings.name) }} />
      <View style={{ paddingHorizontal: 16, marginTop: -44 }}>
        <View style={{ alignSelf: 'flex-start', borderRadius: 50, borderWidth: 6, borderColor: C.bg3 }}>
          <Avatar name={settings.name} uri={p.avatar} size={84} status={p.status} ring={C.bg3} />
        </View>
        <Text style={{ color: C.text, fontSize: 24, fontWeight: '800', marginTop: 10 }}>{settings.name}</Text>
        <Pressable onPress={() => setStatusSheet(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: st.color }} />
          <Text style={{ color: C.sub }}>{st.label}</Text>
        </Pressable>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
          <Action icon={<Pencil color="#fff" size={18} />} label="Editar perfil" primary onPress={() => navigation.navigate('Profile')} />
          <Action icon={<Smile color={C.text} size={18} />} label="Status" onPress={() => setStatusSheet(true)} />
        </View>

        <Card>
          <Text style={label}>Sobre mim</Text>
          <Text style={{ color: p.bio ? C.text : C.muted, lineHeight: 20 }}>{p.bio || 'Conte algo sobre você em "Editar perfil".'}</Text>
          <Text style={[label, { marginTop: 14 }]}>Grupos</Text>
          <Text style={{ color: C.text }}>{groups.length === 1 ? '1 grupo' : `${groups.length} grupos`}</Text>
        </Card>

        <Text style={section}>Configurações do app</Text>
        <Card padless>
          <Row icon={<Mic color={C.sub} size={20} />} label="Voz" hint="Ruído, eco, qualidade" onPress={() => navigation.navigate('Settings', { part: 'voz' })} />
          <Row icon={<Video color={C.sub} size={20} />} label="Câmera" hint="Resolução, fps, câmera" onPress={() => navigation.navigate('Settings', { part: 'camera' })} />
          <Row icon={<MonitorUp color={C.sub} size={20} />} label="Compartilhar tela" hint="Fluidez e qualidade" onPress={() => navigation.navigate('Settings', { part: 'tela' })} last />
        </Card>

        <Text style={section}>Sobre</Text>
        <Card padless>
          <Row icon={<Download color={C.sub} size={20} />} label="Discord 2.0" hint="App nativo · chamadas direto entre vocês, sem servidor" last />
        </Card>
      </View>

      <Sheet visible={statusSheet} onClose={() => setStatusSheet(false)}>
        <Text style={{ color: C.text, fontSize: 18, fontWeight: '800', padding: 6 }}>Mudar status</Text>
        {Object.entries(STATUS).map(([k, v]) => (
          <Pressable key={k} onPress={() => setStatus(k)} android_ripple={{ color: 'rgba(255,255,255,0.08)' }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 12 }}>
            <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: v.color }} />
            <Text style={{ color: C.text, fontSize: 16, flex: 1 }}>{v.label}</Text>
            {p.status === k && <Check color={C.accent2} size={20} />}
          </Pressable>
        ))}
      </Sheet>
    </ScrollView>
  )
}

function Action({ icon, label: text, onPress, primary }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', height: 42, borderRadius: 21, backgroundColor: primary ? C.accent : C.panel2, opacity: pressed ? 0.85 : 1 })}>
      {icon}
      <Text style={{ color: '#fff', fontWeight: '700' }}>{text}</Text>
    </Pressable>
  )
}

function Card({ children, padless }) {
  return <View style={{ backgroundColor: C.panel, borderRadius: 14, padding: padless ? 0 : 16, marginTop: 16, overflow: 'hidden' }}>{children}</View>
}

function Row({ icon, label: text, hint, onPress, last }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} android_ripple={{ color: 'rgba(255,255,255,0.06)' }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: last ? 0 : 1, borderColor: C.line }}>
      {icon}
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontSize: 16, fontWeight: '500' }}>{text}</Text>
        {hint ? <Text style={{ color: C.muted, fontSize: 12, marginTop: 2 }}>{hint}</Text> : null}
      </View>
      {onPress && <ChevronRight color={C.muted} size={20} />}
    </Pressable>
  )
}

const label = { color: C.muted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 6 }
const section = { color: C.muted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 24, marginLeft: 4 }
