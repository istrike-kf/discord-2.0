import { Pressable, Text, View } from 'react-native'
import { PhoneOff } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { store, useApp } from '../lib/store'
import { C } from './theme'
import { IconButton } from './kit'

/** "Voz conectada" strip shown on every screen except the call itself. */
export default function VoiceBar({ navigation }) {
  const { call, voice } = useApp()
  const insets = useSafeAreaInsets()
  if (!call || !voice) return null
  return (
    <Pressable
      onPress={() => navigation.navigate('Voice')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 + Math.max(insets.left, insets.right), paddingTop: 10, paddingBottom: 10 + insets.bottom, backgroundColor: C.bg3, borderTopWidth: 1, borderColor: C.line }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.green, fontWeight: '700', fontSize: 13 }}>Voz conectada</Text>
        <Text style={{ color: C.muted, fontSize: 12.5 }} numberOfLines={1}>
          {voice.label}
        </Text>
      </View>
      <IconButton size={40} danger label="Desconectar" onPress={() => store.leaveCall()} icon={<PhoneOff color="#fff" size={18} />} />
    </Pressable>
  )
}
