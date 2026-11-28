import { useEffect, useLayoutEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Modal, Pressable, ScrollView, Share, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Hash, HeadphoneOff, MicOff, Pencil, Plus, Share2, Trash2, UserPlus, Volume2 } from 'lucide-react-native'
import { store, useApp, useLive } from '../lib/store'
import { channelType } from '../lib/group'
import { inviteLink, newChannel } from '../lib/groups'
import { C } from '../ui/theme'
import { Avatar, Button, Field, s } from '../ui/kit'
import ProfileSheet from '../ui/ProfileSheet'
import VoiceBar from '../ui/VoiceBar'

export default function GroupScreen({ navigation, route }) {
  const { gid } = route.params
  const { groups, voice, call, settings } = useApp()
  const group = groups.find((g) => g.id === gid)
  const [hub, setHub] = useState(null)
  const snap = useLive(hub)
  const callSnap = useLive(call)
  const insets = useSafeAreaInsets()
  const [editor, setEditor] = useState(null) // { mode: 'create' | 'rename', type, channel }
  const [name, setName] = useState('')
  const [menu, setMenu] = useState(null) // channel whose menu is open
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    const h = store.acquireHub(gid)
    setHub(h)
    return () => store.releaseHub(gid)
  }, [gid])

  const share = () => group && Share.share({ message: `Entra no grupo "${group.name}" no Discord 2.0: ${inviteLink(group)}` })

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

  if (!group || !snap) return <View style={s.screen} />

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

  const openEditor = (mode, type, channel) => {
    setMenu(null)
    setName(channel ? channel.name : '')
    setEditor({ mode, type, channel })
  }
  const submit = () => {
    const n = name.trim()
    if (!n) return
    if (editor.mode === 'create') {
      const c = newChannel(n, editor.type)
      hub.setChannels([...snap.channels, c])
      if (editor.type === 'text') navigation.navigate('Chat', { gid, chId: c.id })
    } else {
      const clean = editor.type === 'text' ? n.toLowerCase().replace(/\s+/g, '-').slice(0, 40) : n.slice(0, 40)
      hub.setChannels(snap.channels.map((c) => (c.id === editor.channel.id ? { ...c, name: clean } : c)))
    }
    setEditor(null)
  }
  const remove = (c) => {
    setMenu(null)
    const sameType = snap.channels.filter((x) => channelType(x) === channelType(c))
    if (sameType.length <= 1) return store.notify('O grupo precisa ter pelo menos um canal desse tipo.')
    if (snap.members.some((m) => m.channel === c.id)) return store.notify('Tem gente nesse canal de voz agora.')
    Alert.alert('Apagar canal', `Apagar "${c.name}" para todo mundo?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Apagar', style: 'destructive', onPress: () => hub.setChannels(snap.channels.filter((x) => x.id !== c.id)) },
    ])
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

  const showProfile = (m) => setProfile({ ...(snap.profiles[m.did] || {}), ...m, online: true })

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32, paddingLeft: insets.left, paddingRight: insets.right }}>
        <Pressable onPress={share} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, margin: 12, marginBottom: 0, padding: 12, borderRadius: 12, backgroundColor: C.accent }}>
          <UserPlus color="#fff" size={20} />
          <Text style={{ color: '#fff', fontWeight: '700', flex: 1 }}>Convidar amigos</Text>
        </Pressable>

        <SectionHeader title="Canais de texto" onAdd={() => openEditor('create', 'text')} />
        {text.map((c) => (
          <Row key={c.id} icon={<Hash color={C.muted} size={20} />} title={c.name} badge={snap.unread[c.id]} onPress={() => navigation.navigate('Chat', { gid, chId: c.id })} onLongPress={() => setMenu(c)} />
        ))}
        <AddRow label="Criar canal de texto" onPress={() => openEditor('create', 'text')} />

        <SectionHeader title="Canais de voz" onAdd={() => openEditor('create', 'voice')} />
        {voiceChannels.map((c) => {
          const inside = snap.members.filter((m) => m.channel === c.id)
          const mine = voice?.gid === gid && voice.chId === c.id
          return (
            <View key={c.id}>
              <Row icon={<Volume2 color={mine ? C.green : C.muted} size={20} />} title={c.name} active={mine} onPress={() => openVoice(c)} onLongPress={() => setMenu(c)} />
              {inside.map((m) => (
                <Pressable key={m.uid} onPress={() => showProfile(m)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 48, paddingRight: 16, paddingVertical: 5 }}>
                  <Avatar name={m.name} uri={m.avatar} size={26} speaking={speaking.has(m.self ? 'self' : m.did)} />
                  <Text style={{ color: C.text, flex: 1 }} numberOfLines={1}>
                    {m.name}
                  </Text>
                  {m.screen && <Text style={live}>AO VIVO</Text>}
                  {m.muted && <MicOff color={C.red} size={15} />}
                  {m.deafened && <HeadphoneOff color={C.red} size={15} />}
                </Pressable>
              ))}
            </View>
          )
        })}
        <AddRow label="Criar canal de voz" onPress={() => openEditor('create', 'voice')} />

        <Text style={s.section}>Online — {online.length}</Text>
        {online.map((m) => (
          <Pressable key={m.uid} onPress={() => showProfile(m)} android_ripple={{ color: 'rgba(255,255,255,0.06)' }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 7 }}>
            <Avatar name={m.name} uri={m.avatar} size={36} status={m.status || 'online'} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.text }} numberOfLines={1}>
                {m.name}
                {m.self ? <Text style={{ color: C.muted }}> (você)</Text> : null}
              </Text>
              {m.bio ? (
                <Text style={s.hint} numberOfLines={1}>
                  {m.bio}
                </Text>
              ) : null}
            </View>
          </Pressable>
        ))}

        <Text style={[s.hint, { paddingHorizontal: 16, marginTop: 18 }]}>Dica: segure o dedo num canal para renomear ou apagar.</Text>
        <Pressable onPress={leaveGroup} style={{ padding: 16, marginTop: 8 }}>
          <Text style={{ color: C.red }}>Sair do grupo</Text>
        </Pressable>
      </ScrollView>
      <VoiceBar navigation={navigation} />

      {/* channel menu */}
      <Modal visible={!!menu} transparent animationType="fade" onRequestClose={() => setMenu(null)}>
        <Pressable onPress={() => setMenu(null)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
          {menu && (
            <View style={{ backgroundColor: C.panel, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 8, paddingBottom: 8 + insets.bottom }}>
              <Text style={{ color: C.muted, fontWeight: '700', padding: 12 }}>
                {channelType(menu) === 'text' ? '#' : '🔊'} {menu.name}
              </Text>
              <MenuItem icon={<Pencil color={C.text} size={20} />} label="Renomear canal" onPress={() => openEditor('rename', channelType(menu), menu)} />
              <MenuItem icon={<Trash2 color={C.red} size={20} />} label="Apagar canal" danger onPress={() => remove(menu)} />
            </View>
          )}
        </Pressable>
      </Modal>

      {/* create / rename */}
      <Modal visible={!!editor} transparent animationType="fade" onRequestClose={() => setEditor(null)}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 }}>
          {editor && (
            <View style={s.card}>
              <Text style={{ color: C.text, fontSize: 18, fontWeight: '800' }}>
                {editor.mode === 'rename' ? 'Renomear canal' : editor.type === 'text' ? 'Novo canal de texto' : 'Novo canal de voz'}
              </Text>
              {editor.mode === 'create' && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[
                    ['text', 'Texto', <Hash key="i" color="#fff" size={16} />],
                    ['voice', 'Voz', <Volume2 key="i" color="#fff" size={16} />],
                  ].map(([t, l, icon]) => (
                    <Pressable key={t} onPress={() => setEditor({ ...editor, type: t })} style={{ flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', padding: 10, borderRadius: 10, backgroundColor: editor.type === t ? C.accent : C.panel2 }}>
                      {icon}
                      <Text style={{ color: '#fff', fontWeight: '700' }}>{l}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              <Field autoFocus value={name} onChangeText={setName} placeholder={editor.type === 'text' ? 'novo-canal' : 'Novo canal de voz'} maxLength={40} onSubmitEditing={submit} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button title="Cancelar" kind="ghost" onPress={() => setEditor(null)} style={{ flex: 1 }} />
                <Button title={editor.mode === 'rename' ? 'Salvar' : 'Criar'} onPress={submit} style={{ flex: 1 }} disabled={!name.trim()} />
              </View>
            </View>
          )}
        </KeyboardAvoidingView>
      </Modal>

      <ProfileSheet profile={profile} onClose={() => setProfile(null)} />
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

function AddRow({ label, onPress }) {
  return (
    <Pressable onPress={onPress} android_ripple={{ color: 'rgba(255,255,255,0.06)' }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 8, paddingHorizontal: 10, paddingVertical: 10, borderRadius: 8 }}>
      <Plus color={C.muted} size={20} />
      <Text style={{ color: C.muted, fontSize: 15 }}>{label}</Text>
    </Pressable>
  )
}

function MenuItem({ icon, label, onPress, danger }) {
  return (
    <Pressable onPress={onPress} android_ripple={{ color: 'rgba(255,255,255,0.08)' }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 10 }}>
      {icon}
      <Text style={{ color: danger ? C.red : C.text, fontSize: 16 }}>{label}</Text>
    </Pressable>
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
