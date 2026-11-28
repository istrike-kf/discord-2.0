import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Alert, AppState, FlatList, KeyboardAvoidingView, Linking, Pressable, Text, TextInput, View } from 'react-native'
import { useHeaderHeight } from '@react-navigation/elements'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import ProfileSheet from '../ui/ProfileSheet'
import { Hash, SendHorizontal, Users } from 'lucide-react-native'
import { store, useLive } from '../lib/store'
import { C, nameText } from '../ui/theme'
import { Avatar, s } from '../ui/kit'
import VoiceBar from '../ui/VoiceBar'

const time = (ts) => new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
function day(ts) {
  const d = new Date(ts)
  if (d.toDateString() === new Date().toDateString()) return 'Hoje'
  if (d.toDateString() === new Date(Date.now() - 864e5).toDateString()) return 'Ontem'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' })
}

function Linkified({ text }) {
  return text.split(/(https?:\/\/[^\s<]+)/g).map((p, i) =>
    /^https?:\/\//.test(p) ? (
      <Text key={i} style={{ color: '#7cb7ff' }} onPress={() => Linking.openURL(p)}>
        {p}
      </Text>
    ) : (
      p
    ),
  )
}

export default function ChatScreen({ navigation, route }) {
  const { gid, chId } = route.params
  const [hub, setHub] = useState(null)
  const snap = useLive(hub)
  const [text, setText] = useState('')
  const headerHeight = useHeaderHeight()
  const insets = useSafeAreaInsets()
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    setHub(store.acquireHub(gid))
    return () => store.releaseHub(gid)
  }, [gid])

  const channel = snap?.channels.find((c) => c.id === chId)
  const list = snap?.messages[chId] || []
  const typing = snap?.typing[chId] || []

  useLayoutEffect(() => {
    navigation.setOptions({
      headerStyle: { backgroundColor: C.bg },
      headerShadowVisible: false,
      headerTitle: () => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Hash color={C.muted} size={20} />
          <Text style={{ color: C.text, fontSize: 17, fontWeight: '800' }} numberOfLines={1}>
            {channel ? channel.name : 'Chat'}
          </Text>
        </View>
      ),
      headerRight: () => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 30, borderRadius: 15, backgroundColor: C.panel }}>
          <Users color={C.sub} size={16} />
          <Text style={{ color: C.sub, fontWeight: '700', fontSize: 13 }}>{snap?.members.length || 0}</Text>
        </View>
      ),
    })
  }, [navigation, channel, snap?.members.length])

  // Mark as read while visible
  useEffect(() => {
    if (!hub) return
    const mark = () => AppState.currentState === 'active' && hub.markRead(chId)
    mark()
    const sub = AppState.addEventListener('change', mark)
    return () => sub.remove()
  }, [hub, chId, list.length])

  // Newest first for an inverted list, with grouping info precomputed
  const rows = useMemo(() => {
    const out = []
    let prev = null
    let lastDay = ''
    for (const m of list) {
      const d = day(m.ts)
      const newDay = d !== lastDay
      lastDay = d
      out.push({ m, day: newDay ? d : null, grouped: !newDay && prev && prev.did === m.did && m.ts - prev.ts < 300000 })
      prev = m
    }
    return out.reverse()
  }, [list])

  const send = () => {
    if (!text.trim() || !hub) return
    hub.send(chId, text)
    setText('')
  }

  const openProfile = (m) => {
    const live = snap?.members.find((x) => x.did === m.did)
    setProfile({ name: m.name, ...(snap?.profiles?.[m.did] || {}), ...(live || {}), online: !!live })
  }

  const remove = (m) =>
    Alert.alert('Apagar mensagem', 'Apagar esta mensagem para todo mundo?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Apagar', style: 'destructive', onPress: () => hub.deleteMessage(chId, m.id) },
    ])

  // The app draws edge-to-edge, so the keyboard would cover the message box:
  // push the content up by the keyboard height
  return (
    <KeyboardAvoidingView style={s.screen} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <FlatList
        inverted
        keyboardShouldPersistTaps="handled"
        data={rows}
        keyExtractor={(r) => r.m.id}
        contentContainerStyle={{ paddingVertical: 12 }}
        renderItem={({ item: { m, day: d, grouped } }) => (
          <View>
            {d && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginVertical: 12 }}>
                <View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
                <Text style={{ color: C.muted, fontSize: 12, fontWeight: '600' }}>{d}</Text>
                <View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
              </View>
            )}
            <Pressable
              onLongPress={m.did === hub?.deviceId ? () => remove(m) : undefined}
              android_ripple={{ color: 'rgba(255,255,255,0.05)' }}
              style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: grouped ? 2 : 12 }}
            >
              <View style={{ width: 40 }}>
                {!grouped && (
                  <Pressable onPress={() => openProfile(m)} hitSlop={6}>
                    <Avatar name={m.name} uri={snap?.profiles?.[m.did]?.avatar} size={40} />
                  </Pressable>
                )}
              </View>
              <View style={{ flex: 1 }}>
                {!grouped && (
                  <Text style={{ marginBottom: 2 }}>
                    <Text onPress={() => openProfile(m)} style={{ color: nameText(m.name), fontWeight: '700', fontSize: 15 }}>{m.name}</Text>
                    <Text style={{ color: C.muted, fontSize: 12 }}>  {time(m.ts)}</Text>
                  </Text>
                )}
                <Text selectable style={{ color: C.text, fontSize: 15, lineHeight: 21 }}>
                  <Linkified text={m.text} />
                </Text>
              </View>
            </Pressable>
          </View>
        )}
        ListFooterComponent={
          channel ? (
            <View style={{ padding: 16, gap: 6 }}>
              <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center', marginBottom: 6 }}>
                <Hash color={C.text} size={34} />
              </View>
              <Text style={{ color: C.text, fontSize: 24, fontWeight: '800' }}>Bem-vindo a #{channel.name}!</Text>
              <Text style={{ color: C.muted }}>As mensagens vão direto entre vocês e ficam guardadas no aparelho de cada um.</Text>
            </View>
          ) : null
        }
      />
      <Text style={{ color: C.muted, fontSize: 12.5, paddingHorizontal: 18, height: 18 }}>
        {typing.length === 1 ? `${typing[0]} está digitando…` : typing.length > 1 ? `${typing.join(', ')} estão digitando…` : ''}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, margin: 10, marginTop: 4, marginBottom: Math.max(10, insets.bottom), marginLeft: 10 + insets.left, marginRight: 10 + insets.right, paddingLeft: 14, paddingRight: 6, paddingVertical: 6, backgroundColor: C.panel2, borderRadius: 22 }}>
        <TextInput
          value={text}
          onChangeText={(t) => {
            setText(t)
            if (t) hub?.sendTyping(chId)
          }}
          placeholder={channel ? `Conversar em #${channel.name}` : 'Mensagem'}
          placeholderTextColor={C.muted}
          multiline
          maxLength={2000}
          style={{ flex: 1, color: C.text, fontSize: 15, maxHeight: 140, paddingVertical: 8 }}
        />
        <Pressable onPress={send} disabled={!text.trim()} accessibilityLabel="Enviar" style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: text.trim() ? C.accent : 'transparent' }}>
          <SendHorizontal color={text.trim() ? '#fff' : C.muted} size={20} />
        </Pressable>
      </View>
      <VoiceBar navigation={navigation} />
      <ProfileSheet profile={profile} onClose={() => setProfile(null)} />
    </KeyboardAvoidingView>
  )
}
