import { useState } from 'react'
import { KeyboardAvoidingView, Text, View } from 'react-native'
import { store } from '../lib/store'
import { C } from '../ui/theme'
import { Button, Field, s } from '../ui/kit'

export default function WelcomeScreen() {
  const [name, setName] = useState('')
  const save = () => name.trim() && store.updateSettings((st) => ({ ...st, name: name.trim().slice(0, 32) }))
  return (
    <KeyboardAvoidingView behavior="padding" style={[s.screen, { justifyContent: 'center', padding: 24 }]}>
      <View style={{ gap: 18 }}>
        <View style={{ width: 72, height: 72, borderRadius: 22, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 34 }}>🎙️</Text>
        </View>
        <Text style={{ color: C.text, fontSize: 30, fontWeight: '800' }}>Discord 2.0</Text>
        <Text style={{ color: C.muted, fontSize: 16 }}>Voz, vídeo, tela e chat com seus amigos, direto entre vocês.</Text>
        <Field label="Seu nome" value={name} onChangeText={setName} placeholder="Como os outros vão te ver" maxLength={32} autoFocus onSubmitEditing={save} />
        <Button title="Começar" onPress={save} disabled={!name.trim()} />
      </View>
    </KeyboardAvoidingView>
  )
}
