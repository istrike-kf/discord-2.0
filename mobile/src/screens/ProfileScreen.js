import { useState } from 'react'
import { KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { launchImageLibrary } from 'react-native-image-picker'
import { Camera } from 'lucide-react-native'
import { useHeaderHeight } from '@react-navigation/elements'
import { store, useApp } from '../lib/store'
import { C, nameColor } from '../ui/theme'
import { Avatar, Button, STATUS, s } from '../ui/kit'

// Small enough to travel inside the shared profile (limit ~16 KB)
const MAX_AVATAR_CHARS = 14000

async function pickAvatar() {
  // 96x96 JPEG: a few KB, always fits
  const res = await launchImageLibrary({ mediaType: 'photo', maxWidth: 96, maxHeight: 96, quality: 0.6, includeBase64: true, selectionLimit: 1 })
  if (res.didCancel) return null
  if (res.errorCode) throw new Error(res.errorMessage || 'Não deu pra abrir a galeria.')
  const a = res.assets?.[0]
  if (!a?.base64) return null
  const uri = `data:${a.type || 'image/jpeg'};base64,${a.base64}`
  if (uri.length > MAX_AVATAR_CHARS) throw new Error('Essa imagem ficou grande demais. Tente outra foto.')
  return uri
}

export default function ProfileScreen() {
  const { settings } = useApp()
  const p = settings.profile
  const [name, setName] = useState(settings.name)
  const [bio, setBio] = useState(p.bio)
  const headerHeight = useHeaderHeight()
  const set = (patch) => store.updateSettings((st) => ({ ...st, profile: { ...st.profile, ...patch } }))

  const change = async () => {
    try {
      const uri = await pickAvatar()
      if (uri) set({ avatar: uri })
    } catch (e) {
      store.notify(e.message)
    }
  }

  const saveName = () => {
    const n = name.trim().slice(0, 32)
    if (!n) {
      setName(settings.name)
      return store.notify('O nome não pode ficar vazio.')
    }
    if (n !== settings.name) store.updateSettings((st) => ({ ...st, name: n }))
  }

  return (
    <KeyboardAvoidingView style={s.screen} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={{ height: 110, backgroundColor: nameColor(settings.name) }} />
        <View style={{ paddingHorizontal: 18, marginTop: -52, gap: 18 }}>
          <Pressable onPress={change} style={{ alignSelf: 'flex-start' }} accessibilityLabel="Trocar foto">
            <View style={{ borderWidth: 6, borderColor: C.bg, borderRadius: 60 }}>
              <Avatar name={settings.name} uri={p.avatar} size={100} status={p.status} />
            </View>
            <View style={{ position: 'absolute', right: 4, bottom: 4, width: 34, height: 34, borderRadius: 17, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: C.bg }}>
              <Camera color="#fff" size={16} />
            </View>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Trocar foto" kind="ghost" onPress={change} style={{ flex: 1 }} />
            {p.avatar ? <Button title="Remover" kind="ghost" onPress={() => set({ avatar: null })} style={{ flex: 1 }} /> : null}
          </View>

          <View style={{ gap: 6 }}>
            <Text style={s.label}>Nome</Text>
            <TextInput value={name} onChangeText={setName} onEndEditing={saveName} maxLength={32} placeholderTextColor={C.muted} style={s.input} />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={s.label}>Sobre mim</Text>
            <TextInput
              value={bio}
              onChangeText={setBio}
              onEndEditing={() => bio !== p.bio && set({ bio: bio.slice(0, 190) })}
              placeholder="Fale um pouco de você"
              placeholderTextColor={C.muted}
              multiline
              maxLength={190}
              style={[s.input, { minHeight: 84, textAlignVertical: 'top' }]}
            />
            <Text style={[s.hint, { textAlign: 'right' }]}>{bio.length}/190</Text>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={s.label}>Status</Text>
            {Object.entries(STATUS).map(([key, st]) => (
              <Pressable key={key} onPress={() => set({ status: key })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, backgroundColor: p.status === key ? C.panel2 : C.panel, borderWidth: 1, borderColor: p.status === key ? C.accent : C.line }}>
                <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: st.color }} />
                <Text style={{ color: C.text, fontSize: 15 }}>{st.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={s.hint}>Sua foto, nome, "sobre mim" e status aparecem para as pessoas dos seus grupos, no app e no site.</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
