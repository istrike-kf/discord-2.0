import { Modal, Pressable, Text, View } from 'react-native'
import { C, nameColor } from './theme'
import { Avatar, STATUS } from './kit'

/** Card shown when tapping someone: photo, name, status and "Sobre mim". */
export default function ProfileSheet({ profile, onClose, children }) {
  if (!profile) return null
  const st = STATUS[profile.status] || STATUS.online
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
        <Pressable onPress={() => {}} style={{ backgroundColor: C.panel, borderTopLeftRadius: 20, borderTopRightRadius: 20, overflow: 'hidden', paddingBottom: 28 }}>
          <View style={{ height: 84, backgroundColor: nameColor(profile.name) }} />
          <View style={{ paddingHorizontal: 18, marginTop: -44 }}>
            <View style={{ borderWidth: 6, borderColor: C.panel, borderRadius: 50, alignSelf: 'flex-start' }}>
              <Avatar name={profile.name} uri={profile.avatar} size={84} status={profile.online === false ? null : profile.status || 'online'} ring={C.panel} />
            </View>
            <Text style={{ color: C.text, fontSize: 22, fontWeight: '800', marginTop: 8 }}>
              {profile.name}
              {profile.self ? <Text style={{ color: C.muted, fontSize: 15, fontWeight: '500' }}> (você)</Text> : null}
            </Text>
            <Text style={{ color: profile.online === false ? C.muted : st.color, marginTop: 2 }}>{profile.online === false ? 'Offline' : st.label}</Text>
            {profile.bio ? (
              <View style={{ marginTop: 14, padding: 12, borderRadius: 12, backgroundColor: C.bg2 }}>
                <Text style={{ color: C.muted, fontSize: 12, fontWeight: '700', marginBottom: 4 }}>SOBRE MIM</Text>
                <Text style={{ color: C.text, fontSize: 15, lineHeight: 21 }}>{profile.bio}</Text>
              </View>
            ) : null}
            {children ? <View style={{ marginTop: 14 }}>{children}</View> : null}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}
