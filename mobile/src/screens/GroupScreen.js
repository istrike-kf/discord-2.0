import { useEffect, useLayoutEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Modal, Pressable, ScrollView, Share, Text, View } from 'react-native'
import { Hash, HeadphoneOff, MicOff, Plus, Share2, Volume2 } from 'lucide-react-native'
import { store, useApp, useLive } from '../lib/store'
import { channelType } from '../lib/group'
import { inviteLink, newChannel } from '../lib/groups'
import { C } from '../ui/theme'
import { Avatar, Button, Field, s } from '../ui/kit'
import VoiceBar from '../ui/VoiceBar'

export default function GroupScreen({ navigation, route }) {
  const { gid } = route.params
  const { groups, voice, call } = useApp()
  const group = groups.find((g) => g.id === gid)
  const [hub, setHub] = useState(null)
  const snap = useLive(hub)
  const callSnap = useLive(call)
  const [adding, setAdding] = useState(null)
  const [name, setName] = useState('')

  useEffect(() => {
    const h = store.acquireHub(gid)
    setHub(h)
    return () => store.releaseHub(gid)
  }, [gid])

  const share = () => Share.share({ message: `Entra no grupo "${group.name}" no Discord 2.0: ${inviteLink(group)}` })

  useLayoutEffect(() => {
    if (!group) return
    navigation.setOptions({
      title: group.name,
      headerRight: () => (
        <Pressable onPress={share} hitSlop={12} style={{ padding: 6 }} accessibilityLabel="Convidar">
          <Share2 color={C.text} size={21} />
        </Pressable>
      ),
    })
  })

  if (!group) return <View style={s.screen} />
  if (!snap) return <View style={s.screen} />

  const text = snap.channels.filter((c) => channelType(c) === 'text')
  const voiceChannels = snap.channels.filter((c) => channelType(c) === 'voice')
  const inVoice = snap.members.filter((m) => m.channel && voiceChannels.some((c) => c.id === m.channel))
  const online = snap.members.filter((m) => !inVoice.includes(m))

  const speaking = new Set()
  if (callSnap && voice?.gid === gid) {
    if (callSnap.self.speaking) speaking.add('self')
    for (const p of callSnap.peers) if (p.speaking && p.did) speaking.add(p.did)
  }

  const openVoice = async (c) => {
    if (await store.joinVoice(gid, c)) navigation.navigate('Voice')
  }
  const remove = (c) =>
    Alert.alert('Apagar canal', `Apagar "${c.name}" para todo mundo?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Apagar', style: 'destructive', onPress: () => hub.setChannels(snap.channels.filter((x) => x.id !== c.id)) },
    ])
  const create = () => {
    if (!name.trim()) return
    const c = newChannel(name, adding)
    hub.setChannels([...snap.channels, c])
    setAdding(null)
    setName('')
  }
  const leaveGroup = () =>
    Alert.alert('Sair do grupo', `Sair de "${group.name}"? Você vai precisar de um convite pra voltar.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: () => {
          navigation.goBack()
          store.leaveGroup(gid)
        },
      },
    ])

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <SectionHeader title="Canais de texto" onAdd={() => setAdding('text')} />
        {text.map((c) => (
          <Row
            key={c.id}
            icon={<Hash color={C.muted} size={20} />}
            title={c.name}
            badge={snap.unread[c.id]}
            onPress={() => navigation.navigate('Chat', { gid, chId: c.id })}
            onLongPress={text.length > 1 ? () => remove(c) : undefined}
          />
        ))}

        <SectionHeader title="Canais de voz" onAdd={() => setAdding('voice')} />
        {voiceChannels.map((c) => {
          const inside = snap.members.filter((m) => m.channel === c.id)
          const mine = voice?.gid === gid && voice.chId === c.id
          return (
            <View key={c.id}>
              <Row
                icon={<Volume2 color={mine ? C.green : C.muted} size={20} />}
                title={c.name}
                active={mine}
                onPress={() => openVoice(c)}
                onLongPress={voiceChannels.length > 1 && inside.length === 0 ? () => remove(c) : undefined}
              />
              {inside.map((m) => (
                <View key={m.uid} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 48, paddingRight: 16, paddingVertical: 5 }}>
                  <Avatar name={m.name} size={26} speaking={speaking.has(m.self ? 'self' : m.did)} />
                  <Text style={{ color: C.text, flex: 1 }} numberOfLines={1}>
                    {m.name}
                  </Text>
                  {m.screen && <Text style={live}>AO VIVO</Text>}
                  {m.muted && <MicOff color={C.red} size={15} />}
                  {m.deafened && <HeadphoneOff color={C.red} size={15} />}
                </View>
              ))}
            </View>
          )
        })}

        <Text style={s.section}>Online — {online.length}</Text>
        {online.map((m) => (
          <View key={m.uid} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 6 }}>
            <Avatar name={m.name} size={34} />
            <Text style={{ color: C.text }}>
              {m.name}
              {m.self ? <Text style={{ color: C.muted }}> (você)</Text> : null}
            </Text>
          </View>
        ))}

        <Pressable onPress={leaveGroup} style={{ padding: 16, marginTop: 24 }}>
          <Text style={{ color: C.red }}>Sair do grupo</Text>
        </Pressable>
      </ScrollView>
      <VoiceBar navigation={navigation} />

      <Modal visible={!!adding} transparent animationType="fade" onRequestClose={() => setAdding(null)}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 }}>
          <View style={s.card}>
            <Text style={{ color: C.text, fontSize: 18, fontWeight: '800' }}>{adding === 'text' ? 'Novo canal de texto' : 'Novo canal de voz'}</Text>
            <Field autoFocus value={name} onChangeText={setName} placeholder={adding === 'text' ? 'novo-canal' : 'Novo canal de voz'} maxLength={40} onSubmitEditing={create} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Cancelar" kind="ghost" onPress={() => setAdding(null)} style={{ flex: 1 }} />
              <Button title="Criar" onPress={create} style={{ flex: 1 }} disabled={!name.trim()} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  )
}

const live = { color: '#fff', backgroundColor: C.red, fontSize: 9, fontWeight: '800', paddingHorizontal: 4, borderRadius: 4 }

function SectionHeader({ title, onAdd }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 12 }}>
      <Text style={[s.section, { flex: 1 }]}>{title}</Text>
      <Pressable onPress={onAdd} hitSlop={10} accessibilityLabel={`Criar ${title}`} style={{ paddingTop: 12 }}>
        <Plus color={C.muted} size={20} />
      </Pressable>
    </View>
  )
}

function Row({ icon, title, badge, active, onPress, onLongPress }) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={{ color: 'rgba(255,255,255,0.08)' }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 8, paddingHorizontal: 10, paddingVertical: 11, borderRadius: 8, backgroundColor: active ? C.panel2 : 'transparent' }}
    >
      {icon}
      <Text style={{ color: badge ? '#fff' : C.text, fontSize: 16, fontWeight: badge ? '700' : '500', flex: 1 }} numberOfLines={1}>
        {title}
      </Text>
      {badge > 0 && (
        <View style={{ backgroundColor: C.red, borderRadius: 10, minWidth: 20, paddingHorizontal: 6, height: 20, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{badge > 99 ? '99+' : badge}</Text>
        </View>
      )}
    </Pressable>
  )
}
