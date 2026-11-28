import { useEffect, useRef } from 'react'
import { ActivityIndicator, Linking, StatusBar, View } from 'react-native'
import { DarkTheme, NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { store, useApp } from './src/lib/store'
import { C } from './src/ui/theme'
import { Toast } from './src/ui/kit'
import WelcomeScreen from './src/screens/WelcomeScreen'
import HomeScreen, { HomeHeaderLeft, HomeHeaderRight } from './src/screens/HomeScreen'
import GroupScreen from './src/screens/GroupScreen'
import ChatScreen from './src/screens/ChatScreen'
import VoiceScreen from './src/screens/VoiceScreen'
import SettingsScreen from './src/screens/SettingsScreen'
import ProfileScreen from './src/screens/ProfileScreen'

const Stack = createNativeStackNavigator()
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
      if (g && nav.current) nav.current.navigate('Group', { gid: g.id })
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
              <Stack.Screen name="Home" component={HomeScreen} options={({ navigation }) => ({ title: 'Discord 2.0', headerLeft: () => <HomeHeaderLeft navigation={navigation} />, headerRight: () => <HomeHeaderRight navigation={navigation} /> })} />
              <Stack.Screen name="Group" component={GroupScreen} options={{ title: '' }} />
              <Stack.Screen name="Chat" component={ChatScreen} options={{ title: '' }} />
              <Stack.Screen name="Voice" component={VoiceScreen} options={{ title: 'Chamada' }} />
              <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Configurações' }} />
              <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: 'Meu perfil' }} />
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
      <Toast text={toast} />
    </SafeAreaProvider>
  )
}
