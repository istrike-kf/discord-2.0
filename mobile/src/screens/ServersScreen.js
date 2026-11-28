import { useEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Modal, Pressable, ScrollView, Share, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChevronDown, ChevronRight, Hash, HeadphoneOff, Headphones, Link2, LogOut, Mic, MicOff, Pencil, PhoneOff, Plus, Trash2, UserPlus, Users, Volume2 } from 'lucide-react-native'
import { store, useApp, useLive } from '../lib/store'
import { storage } from '../lib/storage'
import { channelType } from '../lib/group'
import { inviteLink, newChannel } from '../lib/groups'
import { C } from '../ui/theme'
import { Avatar, Button, Field, s } from '../ui/kit'
import ProfileSheet from '../ui/ProfileSheet'

const LAST = 'd2-last-group'

/**
 * Main screen: groups rail on the left, the selected group's channels on the right
 * (same idea as chat apps on phones).
 */
export default function ServersScreen({ navigation, route }) {
  const { groups, voice, call } = useApp()
  const insets = useSafeAreaInsets()
  const [gid, setGid] = useState(() => storage.get(LAST, null))
  const [adding, setAdding] = useState(null) // 'menu' | 'create' | 'invite'
  const [text, setText] = useState('')

  const group = groups.find((g) => g.id === gid) || groups[0] || null
  const selected = group?.id

  // Opened from an invite link: App.js navigates here with { gid }
  const want = route.params?.gid
  useEffect(() => {
    if (want) setGid(want)
  }, [want, route.params?.at])

  useEffect(() => {
    if (selected) storage.set(LAST, selected)
  }, [selected])

  const submit = () => {
    if (adding === 'create') {
      if (!text.trim()) return
      const g = store.createGroup(text)
      setGid(g.id)
    } else {
      const g = store.joinInvite(text)
      if (!g) return store.notify('Não reconheci esse convite. Cole o link inteiro.')
      setGid(g.id)
    }
    setAdding(null)
    setText('')
  }

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: C.rail, paddingTop: insets.top }}>
      {/* ---------- groups rail ---------- */}
      <ScrollView style={{ width: 72, flexGrow: 0 }} contentContainerStyle={{ alignItems: 'center', gap: 10, paddingVertical: 12, paddingLeft: insets.left }} showsVerticalScrollIndicator={false}>
        {groups.map((g) => {
          const on = g.id === selected
          return (
            <Pressable key={g.id} onPress={() => setGid(g.id)} accessibilityLabel={g.name} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ position: 'absolute', left: -12, width: 4, height: on ? 40 : 0, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: '#fff' }} />
              <Avatar name={g.name} size={48} square={on} />
              {voice?.gid === g.id && (
                <View style={{ position: 'absolute', right: -3, bottom: -3, width: 20, height: 20, borderRadius: 10, backgroundColor: C.green, borderWidth: 3, borderColor: C.rail, alignItems: 'center', justifyContent: 'center' }}>
                  <Volume2 color="#062" size={10} />
                </View>
              )}
            </Pressable>
          )
        })}
        {groups.length > 0 && <View style={{ width: 32, height: 2, borderRadius: 1, backgroundColor: C.line }} />}
        <Pressable onPress={() => setAdding('menu')} accessibilityLabel="Adicionar um grupo" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.panel, alignItems: 'center', justifyContent: 'center' }}>
          <Plus color={C.green} size={24} />
        </Pressable>
      </ScrollView>

      {/* ---------- channels panel ---------- */}
      <View style={{ flex: 1, backgroundColor: C.side, borderTopLeftRadius: 18, overflow: 'hidden', marginRight: insets.right }}>
        {group ? (
          <ChannelPanel key={group.id} group={group} navigation={navigation} voice={voice} call={call} />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 }}>
            <Text style={{ fontSize: 44 }}>🎧</Text>
            <Text style={{ color: C.text, fontSize: 20, fontWeight: '800', textAlign: 'center' }}>Você ainda não está em nenhum grupo</Text>
            <Text style={[s.hint, { textAlign: 'center' }]}>Crie um grupo para chamar seus amigos, ou entre com um convite.</Text>
            <Button title="Criar grupo" onPress={() => setAdding('create')} style={{ alignSelf: 'stretch' }} />
            <Button title="Entrar com convite" kind="ghost" onPress={() => setAdding('invite')} style={{ alignSelf: 'stretch' }} />
          </View>
        )}
      </View>

      {/* add group */}
      <Sheet visible={adding === 'menu'} onClose={() => setAdding(null)}>
        <Text style={sheetTitle}>Adicionar um grupo</Text>
        <MenuItem icon={<Plus color={C.text} size={20} />} label="Criar meu grupo" onPress={() => setAdding('create')} />
        <MenuItem icon={<Link2 color={C.text} size={20} />} label="Entrar com convite" onPress={() => setAdding('invite')} />
      </Sheet>
      <Modal visible={adding === 'create' || adding === 'invite'} transparent animationType="fade" onRequestClose={() => setAdding(null)}>
        <KeyboardAvoidingView behavior="padding" style={dim}>
          <View style={s.card}>
            <Text style={{ color: C.text, fontSize: 18, fontWeight: '800' }}>{adding === 'create' ? 'Criar grupo' : 'Entrar com convite'}</Text>
            <Field autoFocus value={text} onChangeText={setText} placeholder={adding === 'create' ? 'Nome do grupo' : 'Cole o link de convite'} maxLength={adding === 'create' ? 40 : 4000} onSubmitEditing={submit} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Cancelar" kind="ghost" onPress={() => setAdding(null)} style={{ flex: 1 }} />
              <Button title={adding === 'create' ? 'Criar' : 'Entrar'} onPress={submit} style={{ flex: 1 }} disabled={!text.trim()} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  )
}

function ChannelPanel({ group, navigation, voice, call }) {
  const gid = group.id
  const [hub, setHub] = useState(null)
  const snap = useLive(hub)
  const callSnap = useLive(call)
  const [collapsed, setCollapsed] = useState({})
  const [editor, setEditor] = useState(null) // { mode, type, channel }
  const [name, setName] = useState('')
  const [menu, setMenu] = useState(null) // channel menu
  const [groupMenu, setGroupMenu] = useState(false)
  const [voiceSheet, setVoiceSheet] = useState(null)
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    const h = store.acquireHub(gid)
    setHub(h)
    return () => store.releaseHub(gid)
  }, [gid])

  if (!snap) return <View style={{ flex: 1 }} />

  const textChannels = snap.channels.filter((c) => channelType(c) === 'text')
  const voiceChannels = snap.channels.filter((c) => channelType(c) === 'voice')
  const inVoice = snap.members.filter((m) => m.channel && voiceChannels.some((c) => c.id === m.channel))
  const online = snap.members.filter((m) => !inVoice.includes(m))
  const mineHere = voice?.gid === gid
  const speaking = new Set()
  if (callSnap && mineHere) {
    if (callSnap.self.speaking) speaking.add('self')
    for (const p of callSnap.peers) if (p.speaking && p.did) speaking.add(p.did)
  }

  const share = () => Share.share({ message: `Entra no grupo "${group.name}" no Discord 2.0: ${inviteLink(group)}` })
  const showProfile = (m) => setProfile({ ...(snap.profiles[m.did] || {}), ...m, online: true })

  const openEditor = (mode, type, channel) => {
    setMenu(null)
    setGroupMenu(false)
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
  const leaveGroup = () => {
    setGroupMenu(false)
    Alert.alert('Sair do grupo', `Sair de "${group.name}"? Você vai precisar de um convite pra voltar.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: () => store.leaveGroup(gid) },
    ])
  }
  const joinVoice = async (c) => {
    setVoiceSheet(null)
    if (await store.joinVoice(gid, c)) navigation.navigate('Voice')
  }

  const toggle = (k) => setCollapsed((x) => ({ ...x, [k]: !x[k] }))

  return (
    <View style={{ flex: 1 }}>
      {/* group header */}
      <Pressable onPress={() => setGroupMenu(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12 }}>
        <Text style={{ color: C.text, fontSize: 19, fontWeight: '800', flexShrink: 1 }} numberOfLines={1}>
          {group.name}
        </Text>
        <ChevronRight color={C.muted} size={18} />
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingBottom: 10 }}>
        <Pill icon={<UserPlus color="#fff" size={16} />} label="Convidar" onPress={share} primary />
        <Pill icon={<Users color={C.sub} size={16} />} label={`${snap.members.length} online`} onPress={() => toggle('online')} />
      </View>
      <View style={{ height: 1, backgroundColor: C.line, marginHorizontal: 12 }} />

      <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
        <Category title="Canais de texto" open={!collapsed.text} onToggle={() => toggle('text')} onAdd={() => openEditor('create', 'text')} />
        {!collapsed.text &&
          textChannels.map((c) => (
            <ChannelRow key={c.id} icon={<Hash color={snap.unread[c.id] ? C.text : C.muted} size={20} />} title={c.name} unread={snap.unread[c.id]} onPress={() => navigation.navigate('Chat', { gid, chId: c.id })} onLongPress={() => setMenu(c)} />
          ))}

        <Category title="Canais de voz" open={!collapsed.voice} onToggle={() => toggle('voice')} onAdd={() => openEditor('create', 'voice')} />
        {!collapsed.voice &&
          voiceChannels.map((c) => {
            const inside = snap.members.filter((m) => m.channel === c.id)
            const mine = mineHere && voice.chId === c.id
            return (
              <View key={c.id}>
                <ChannelRow icon={<Volume2 color={mine ? C.green : C.muted} size={20} />} title={c.name} active={mine} onPress={() => (mine ? navigation.navigate('Voice') : setVoiceSheet(c))} onLongPress={() => setMenu(c)} />
                {inside.map((m) => (
                  <Pressable key={m.uid} onPress={() => showProfile(m)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 44, paddingRight: 14, paddingVertical: 5 }}>
                    <Avatar name={m.name} uri={m.avatar} size={24} speaking={speaking.has(m.self ? 'self' : m.did)} />
                    <Text style={{ color: C.sub, flex: 1, fontSize: 14 }} numberOfLines={1}>
                      {m.name}
                    </Text>
                    {m.screen && <Text style={live}>AO VIVO</Text>}
                    {m.muted && <MicOff color={C.muted} size={14} />}
                    {m.deafened && <HeadphoneOff color={C.muted} size={14} />}
                  </Pressable>
                ))}
              </View>
            )
          })}

        {!collapsed.online && (
          <>
            <Text style={s.section}>Online — {online.length}</Text>
            {online.map((m) => (
              <Pressable key={m.uid} onPress={() => showProfile(m)} android_ripple={{ color: 'rgba(255,255,255,0.06)' }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 6 }}>
                <Avatar name={m.name} uri={m.avatar} size={34} status={m.status || 'online'} ring={C.side} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.sub, fontWeight: '600' }} numberOfLines={1}>
                    {m.name}
                    {m.self ? <Text style={{ color: C.muted, fontWeight: '400' }}> (você)</Text> : null}
                  </Text>
                  {m.bio ? (
                    <Text style={[s.hint, { marginTop: 0 }]} numberOfLines={1}>
                      {m.bio}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            ))}
          </>
        )}
      </ScrollView>

      {call && voice && <VoicePanel navigation={navigation} call={call} voice={voice} />}

      {/* voice channel sheet */}
      <Sheet visible={!!voiceSheet} onClose={() => setVoiceSheet(null)}>
        {voiceSheet && (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6, paddingTop: 4 }}>
              <Volume2 color={C.text} size={22} />
              <Text style={{ color: C.text, fontSize: 20, fontWeight: '800' }}>{voiceSheet.name}</Text>
            </View>
            {(() => {
              const inside = snap.members.filter((m) => m.channel === voiceSheet.id)
              return inside.length ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, padding: 8, marginVertical: 8 }}>
                  {inside.map((m) => (
                    <View key={m.uid} style={{ alignItems: 'center', gap: 6, width: 64 }}>
                      <Avatar name={m.name} uri={m.avatar} size={52} />
                      <Text style={{ color: C.sub, fontSize: 12 }} numberOfLines={1}>
                        {m.name}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={[s.hint, { paddingHorizontal: 6, marginVertical: 14 }]}>Ninguém por aqui ainda. Entre e chame a galera!</Text>
              )
            })()}
            <Button title="Entrar na voz" onPress={() => joinVoice(voiceSheet)} style={{ backgroundColor: C.green }} />
          </>
        )}
      </Sheet>

      {/* group menu */}
      <Sheet visible={groupMenu} onClose={() => setGroupMenu(false)}>
        <Text style={sheetTitle}>{group.name}</Text>
        <MenuItem icon={<UserPlus color={C.text} size={20} />} label="Convidar amigos" onPress={() => (setGroupMenu(false), share())} />
        <MenuItem icon={<Hash color={C.text} size={20} />} label="Criar canal de texto" onPress={() => openEditor('create', 'text')} />
        <MenuItem icon={<Volume2 color={C.text} size={20} />} label="Criar canal de voz" onPress={() => openEditor('create', 'voice')} />
        <MenuItem icon={<LogOut color={C.red} size={20} />} label="Sair do grupo" danger onPress={leaveGroup} />
      </Sheet>

      {/* channel menu */}
      <Sheet visible={!!menu} onClose={() => setMenu(null)}>
        {menu && (
          <>
            <Text style={sheetTitle}>
              {channelType(menu) === 'text' ? '#' : '🔊'} {menu.name}
            </Text>
            <MenuItem icon={<Pencil color={C.text} size={20} />} label="Renomear canal" onPress={() => openEditor('rename', channelType(menu), menu)} />
            <MenuItem icon={<Trash2 color={C.red} size={20} />} label="Apagar canal" danger onPress={() => remove(menu)} />
          </>
        )}
      </Sheet>

      {/* create / rename channel */}
      <Modal visible={!!editor} transparent animationType="fade" onRequestClose={() => setEditor(null)}>
        <KeyboardAvoidingView behavior="padding" style={dim}>
          {editor && (
            <View style={s.card}>
              <Text style={{ color: C.text, fontSize: 18, fontWeight: '800' }}>{editor.mode === 'rename' ? 'Renomear canal' : 'Criar canal'}</Text>
              {editor.mode === 'create' && (
                <View style={{ gap: 8 }}>
                  {[
                    ['text', 'Texto', 'Mensagens, links e conversa', <Hash key="i" color={C.text} size={22} />],
                    ['voice', 'Voz', 'Chamada, câmera e tela', <Volume2 key="i" color={C.text} size={22} />],
                  ].map(([t, l, d, icon]) => (
                    <Pressable key={t} onPress={() => setEditor({ ...editor, type: t })} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, borderRadius: 12, backgroundColor: C.panel2, borderWidth: 2, borderColor: editor.type === t ? C.accent : 'transparent' }}>
                      {icon}
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: C.text, fontWeight: '700' }}>{l}</Text>
                        <Text style={s.hint}>{d}</Text>
                      </View>
                      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: editor.type === t ? C.accent : C.muted, alignItems: 'center', justifyContent: 'center' }}>
                        {editor.type === t && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.accent }} />}
                      </View>
                    </Pressable>
                  ))}
                </View>
              )}
              <Field label="Nome do canal" autoFocus value={name} onChangeText={setName} placeholder={editor.type === 'text' ? 'novo-canal' : 'Novo canal de voz'} maxLength={40} onSubmitEditing={submit} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button title="Cancelar" kind="ghost" onPress={() => setEditor(null)} style={{ flex: 1 }} />
                <Button title={editor.mode === 'rename' ? 'Salvar' : 'Criar canal'} onPress={submit} style={{ flex: 1 }} disabled={!name.trim()} />
              </View>
            </View>
          )}
        </KeyboardAvoidingView>
      </Modal>

      <ProfileSheet profile={profile} onClose={() => setProfile(null)} />
    </View>
  )
}

function VoicePanel({ navigation, call, voice }) {
  const snap = useLive(call)
  if (!snap) return null
  const self = snap.self
  return (
    <Pressable onPress={() => navigation.navigate('Voice')} style={{ backgroundColor: C.bg2, borderTopWidth: 1, borderColor: C.line, padding: 12, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.green }} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.green, fontWeight: '800', fontSize: 13 }}>Voz conectada</Text>
          <Text style={{ color: C.muted, fontSize: 12 }} numberOfLines={1}>
            {voice.label}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <RoundBtn onPress={() => call.setMuted(!self.muted)} label="Microfone" icon={self.muted || self.deafened ? <MicOff color={C.red} size={18} /> : <Mic color={C.text} size={18} />} />
        <RoundBtn onPress={() => call.setDeafened(!self.deafened)} label="Ensurdecer" icon={self.deafened ? <HeadphoneOff color={C.red} size={18} /> : <Headphones color={C.text} size={18} />} />
        <RoundBtn onPress={() => store.endCall()} label="Desconectar" danger icon={<PhoneOff color="#fff" size={18} />} />
      </View>
    </Pressable>
  )
}

function RoundBtn({ icon, onPress, label, danger }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} style={({ pressed }) => ({ flex: 1, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: danger ? C.red : C.panel2, opacity: pressed ? 0.8 : 1 })}>
      {icon}
    </Pressable>
  )
}

function Pill({ icon, label, onPress, primary }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17, backgroundColor: primary ? C.accent : C.panel, opacity: pressed ? 0.85 : 1 })}>
      {icon}
      <Text style={{ color: primary ? '#fff' : C.sub, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </Pressable>
  )
}

function Category({ title, open, onToggle, onAdd }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 10, paddingRight: 14, paddingTop: 18, paddingBottom: 4 }}>
      <Pressable onPress={onToggle} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {open ? <ChevronDown color={C.muted} size={14} /> : <ChevronRight color={C.muted} size={14} />}
        <Text style={{ color: C.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' }}>{title}</Text>
      </Pressable>
      <Pressable onPress={onAdd} hitSlop={12} accessibilityLabel={`Criar ${title}`}>
        <Plus color={C.muted} size={18} />
      </Pressable>
    </View>
  )
}

function ChannelRow({ icon, title, unread, active, onPress, onLongPress }) {
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} android_ripple={{ color: 'rgba(255,255,255,0.08)' }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 8, paddingHorizontal: 10, paddingVertical: 9, borderRadius: 8, backgroundColor: active ? C.hover : 'transparent' }}>
      {unread ? <View style={{ position: 'absolute', left: -8, width: 4, height: 8, borderRadius: 2, backgroundColor: '#fff' }} /> : null}
      {icon}
      <Text style={{ color: unread || active ? C.text : C.sub, fontSize: 16, fontWeight: unread ? '700' : '500', flex: 1 }} numberOfLines={1}>
        {title}
      </Text>
      {unread > 0 && (
        <View style={{ backgroundColor: C.red, borderRadius: 10, minWidth: 20, paddingHorizontal: 6, height: 20, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{unread > 99 ? '99+' : unread}</Text>
        </View>
      )}
    </Pressable>
  )
}

export function Sheet({ visible, onClose, children }) {
  const insets = useSafeAreaInsets()
  return (
    <Modal visible={!!visible} transparent animationType="slide" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
        <Pressable onPress={() => {}} style={{ backgroundColor: C.panel, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 12, paddingBottom: 16 + insets.bottom, gap: 4 }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.line, marginBottom: 8 }} />
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  )
}

export function MenuItem({ icon, label, onPress, danger }) {
  return (
    <Pressable onPress={onPress} android_ripple={{ color: 'rgba(255,255,255,0.08)' }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 12 }}>
      {icon}
      <Text style={{ color: danger ? C.red : C.text, fontSize: 16, fontWeight: '500' }}>{label}</Text>
    </Pressable>
  )
}

const sheetTitle = { color: C.text, fontSize: 18, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 6 }
const dim = { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 }
const live = { color: '#fff', backgroundColor: C.red, fontSize: 9, fontWeight: '800', paddingHorizontal: 4, borderRadius: 4, overflow: 'hidden' }
