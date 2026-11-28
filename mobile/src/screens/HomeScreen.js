import { useState } from 'react'
import { FlatList, KeyboardAvoidingView, Modal, Pressable, Text, View } from 'react-native'
import { Link2, Plus, Settings } from 'lucide-react-native'
import { store, useApp } from '../lib/store'
import { C } from '../ui/theme'
import { Avatar, Button, Field, s } from '../ui/kit'
import VoiceBar from '../ui/VoiceBar'

export default function HomeScreen({ navigation }) {
  const { groups, settings, voice } = useApp()
  const [modal, setModal] = useState(null) // 'create' | 'invite'
  const [text, setText] = useState('')

  const submit = () => {
    if (modal === 'create') {
      if (!text.trim()) return
      const g = store.createGroup(text)
      close()
      navigation.navigate('Group', { gid: g.id })
    } else {
      const g = store.joinInvite(text)
      if (!g) return store.notify('Não reconheci esse convite. Cole o link inteiro.')
      close()
      navigation.navigate('Group', { gid: g.id })
    }
  }
  const close = () => {
    setModal(null)
    setText('')
  }

  return (
    <View style={s.screen}>
      <FlatList
        data={groups}
        keyExtractor={(g) => g.id}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        ListHeaderComponent={
          <View style={{ gap: 6, marginBottom: 8 }}>
            <Pressable onPress={() => navigation.navigate('Profile')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 6 }}>
              <Avatar name={settings.name} uri={settings.profile.avatar} size={56} status={settings.profile.status} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontSize: 24, fontWeight: '800' }} numberOfLines={1}>
                  Olá, {settings.name}
                </Text>
                <Text style={s.hint} numberOfLines={1}>
                  {settings.profile.bio || 'Toque para editar seu perfil'}
                </Text>
              </View>
            </Pressable>
            <Text style={{ color: C.muted }}>Seus grupos</Text>
          </View>
        }
        ListEmptyComponent={<Text style={[s.hint, { marginVertical: 12 }]}>Você ainda não está em nenhum grupo. Crie um ou entre com um convite.</Text>}
        renderItem={({ item: g }) => (
          <Pressable
            onPress={() => navigation.navigate('Group', { gid: g.id })}
            android_ripple={{ color: 'rgba(255,255,255,0.08)' }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, backgroundColor: C.panel, borderRadius: 16, borderWidth: 1, borderColor: C.line }}
          >
            <Avatar name={g.name} size={48} square />
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.text, fontWeight: '700', fontSize: 16 }} numberOfLines={1}>
                {g.name}
              </Text>
              <Text style={s.hint}>{voice?.gid === g.id ? '🔊 Você está numa chamada aqui' : `${g.channels.length} canais`}</Text>
            </View>
          </Pressable>
        )}
        ListFooterComponent={
          <View style={{ gap: 10, marginTop: 16 }}>
            <Button title="Criar grupo" icon={<Plus color="#fff" size={18} />} onPress={() => setModal('create')} />
            <Button title="Entrar com convite" kind="ghost" icon={<Link2 color="#fff" size={18} />} onPress={() => setModal('invite')} />
          </View>
        }
      />
      <VoiceBar navigation={navigation} />

      <Modal visible={!!modal} transparent animationType="fade" onRequestClose={close}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 }}>
          <View style={s.card}>
            <Text style={{ color: C.text, fontSize: 18, fontWeight: '800' }}>{modal === 'create' ? 'Criar grupo' : 'Entrar com convite'}</Text>
            <Field
              autoFocus
              value={text}
              onChangeText={setText}
              placeholder={modal === 'create' ? 'Nome do grupo' : 'Cole o link de convite'}
              maxLength={modal === 'create' ? 40 : 4000}
              onSubmitEditing={submit}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Cancelar" kind="ghost" onPress={close} style={{ flex: 1 }} />
              <Button title={modal === 'create' ? 'Criar' : 'Entrar'} onPress={submit} style={{ flex: 1 }} disabled={!text.trim()} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  )
}

export function HomeHeaderLeft({ navigation }) {
  const { settings } = useApp()
  return (
    <Pressable onPress={() => navigation.navigate('Profile')} hitSlop={10} style={{ marginRight: 12 }} accessibilityLabel="Meu perfil">
      <Avatar name={settings.name} uri={settings.profile.avatar} size={32} status={settings.profile.status} ring={C.bg2} />
    </Pressable>
  )
}

export function HomeHeaderRight({ navigation }) {
  return (
    <Pressable onPress={() => navigation.navigate('Settings')} hitSlop={12} style={{ padding: 6 }} accessibilityLabel="Configurações">
      <Settings color={C.text} size={22} />
    </Pressable>
  )
}
