import { useEffect, useRef } from 'react'
import { ActivityIndicator, Linking, StatusBar, View } from 'react-native'
import { DarkTheme, NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { store, useApp } from './src/lib/store'
import { C } from './src/ui/theme'
import { Toast } from './src/ui/kit'
import WelcomeScreen from './src/screens/WelcomeScreen'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { Gamepad2 } from 'lucide-react-native'
import ServersScreen from './src/screens/ServersScreen'
import YouScreen from './src/screens/YouScreen'
import { Avatar } from './src/ui/kit'
import ChatScreen from './src/screens/ChatScreen'
import VoiceScreen from './src/screens/VoiceScreen'
import SettingsScreen from './src/screens/SettingsScreen'
import ProfileScreen from './src/screens/ProfileScreen'

const Stack = createNativeStackNavigator()
const Tab = createBottomTabNavigator()

function Tabs() {
  const { settings } = useApp()
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: C.bg2, borderTopColor: C.line, height: 62, paddingTop: 6 },
        tabBarActiveTintColor: C.text,
        tabBarInactiveTintColor: C.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        sceneStyle: { backgroundColor: C.rail },
      }}
    >
      <Tab.Screen name="Servers" component={ServersScreen} options={{ title: 'Servidores', tabBarIcon: ({ color }) => <Gamepad2 color={color} size={24} /> }} />
      <Tab.Screen
        name="You"
        component={YouScreen}
        options={{ title: 'Você', tabBarIcon: ({ focused }) => <View style={{ opacity: focused ? 1 : 0.7 }}><Avatar name={settings.name} uri={settings.profile.avatar} size={24} status={settings.profile.status} ring={C.bg2} /></View> }}
      />
    </Tab.Navigator>
  )
}
const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: C.bg, card: C.bg2, border: C.line, primary: C.accent, text: C.text } }

store.init()

export default function App() {
  const { ready, settings, toast } = useApp()
  const nav = useRef(null)

  // Invite links (https://…/#/convite/…) open the group inside the app
  useEffect(() => {
    if (!ready) return
    const open = (url) => {
      if (!url) return
      const g = store.joinInvite(url)
      if (g && nav.current) nav.current.navigate('Tabs', { screen: 'Servers', params: { gid: g.id, at: Date.now() } })
      else if (url.includes('convite')) store.notify('Esse convite não é válido.')
    }
    Linking.getInitialURL().then(open).catch(() => {})
    const sub = Linking.addEventListener('url', (e) => open(e.url))
    return () => sub.remove()
  }, [ready])

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={C.accent} size="large" />
      </View>
    )
  }

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor={C.bg2} />
      <NavigationContainer ref={nav} theme={theme}>
        <Stack.Navigator screenOptions={{ headerStyle: { backgroundColor: C.bg2 }, headerTintColor: C.text, headerTitleStyle: { fontWeight: '700' }, contentStyle: { backgroundColor: C.bg }, animation: 'slide_from_right' }}>
          {!settings.name ? (
            <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ headerShown: false }} />
          ) : (
            <>
              <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
              <Stack.Screen name="Chat" component={ChatScreen} options={{ title: '' }} />
              <Stack.Screen name="Voice" component={VoiceScreen} options={{ title: 'Chamada' }} />
              <Stack.Screen name="Settings" component={SettingsScreen} options={({ route }) => ({ title: { voz: 'Voz', camera: 'Câmera', tela: 'Compartilhar tela' }[route.params?.part] || 'Configurações' })} />
              <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: 'Meu perfil' }} />
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
      <Toast text={toast} />
    </SafeAreaProvider>
  )
}
