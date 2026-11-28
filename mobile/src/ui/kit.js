import { useEffect, useRef } from 'react'
import { ActivityIndicator, Animated, Image, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { C, nameColor } from './theme'

export const STATUS = {
  online: { label: 'Disponível', color: C.green },
  idle: { label: 'Ausente', color: '#f0b232' },
  dnd: { label: 'Não perturbe', color: C.red },
}

export function Avatar({ name = '?', size = 40, speaking, square, uri, status, ring = C.bg }) {
  const r = square ? size * 0.3 : size / 2
  const dot = Math.max(10, Math.round(size * 0.3))
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: r,
          overflow: 'hidden',
          backgroundColor: nameColor(name),
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {uri ? (
          <Image source={{ uri }} style={{ width: size, height: size }} resizeMode="cover" />
        ) : (
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.42 }}>{(name || '?').trim().charAt(0).toUpperCase()}</Text>
        )}
      </View>
      {speaking ? <View pointerEvents="none" style={{ position: 'absolute', top: -3, left: -3, right: -3, bottom: -3, borderRadius: r + 3, borderWidth: 3, borderColor: C.green }} /> : null}
      {status && STATUS[status] ? (
        <View style={{ position: 'absolute', right: -2, bottom: -2, width: dot, height: dot, borderRadius: dot / 2, backgroundColor: STATUS[status].color, borderWidth: 2.5, borderColor: ring }} />
      ) : null}
    </View>
  )
}

export function Button({ title, onPress, kind = 'primary', icon, disabled, loading, style }) {
  const bg = kind === 'primary' ? C.accent : kind === 'danger' ? C.red : 'transparent'
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      android_ripple={{ color: 'rgba(255,255,255,0.15)' }}
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: bg, borderWidth: kind === 'ghost' ? 1 : 0, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color="#fff" /> : icon}
      <Text style={s.btnText}>{title}</Text>
    </Pressable>
  )
}

export function IconButton({ icon, onPress, active, danger, size = 52, label, disabled }) {
  const bg = danger ? C.red : active ? C.accent : C.panel2
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      android_ripple={{ color: 'rgba(255,255,255,0.2)', borderless: true }}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : pressed ? 0.8 : 1 })}
    >
      {icon}
    </Pressable>
  )
}

export function Field({ label, ...props }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <TextInput placeholderTextColor={C.muted} style={s.input} {...props} />
    </View>
  )
}

export function Toggle({ label, hint, value, onChange }) {
  return (
    <Pressable onPress={() => onChange(!value)} style={s.toggle}>
      <View style={{ flex: 1 }}>
        <Text style={s.text}>{label}</Text>
        {hint ? <Text style={s.hint}>{hint}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: C.accent, false: '#3a3f4f' }} thumbColor="#fff" />
    </Pressable>
  )
}

export function Segmented({ options, value, onChange }) {
  return (
    <View style={s.seg}>
      {options.map(([v, l]) => (
        <Pressable key={String(v)} onPress={() => onChange(v)} style={[s.segItem, value === v && { backgroundColor: C.panel2 }]}>
          <Text style={[s.segText, value === v && { color: C.text }]}>{l}</Text>
        </Pressable>
      ))}
    </View>
  )
}

export function Toast({ text }) {
  const o = useRef(new Animated.Value(0)).current
  useEffect(() => {
    Animated.timing(o, { toValue: text ? 1 : 0, duration: 180, useNativeDriver: true }).start()
  }, [text, o])
  if (!text) return null
  return (
    <Animated.View pointerEvents="none" style={[s.toast, { opacity: o }]}>
      <Text style={s.text}>{text}</Text>
    </Animated.View>
  )
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  text: { color: C.text, fontSize: 15 },
  hint: { color: C.muted, fontSize: 12.5, marginTop: 2 },
  label: { color: C.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase' },
  input: { backgroundColor: C.bg2, color: C.text, borderRadius: 10, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  btn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, borderColor: C.line },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  seg: { flexDirection: 'row', backgroundColor: C.bg2, borderRadius: 10, padding: 3, borderWidth: 1, borderColor: C.line },
  segItem: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  segText: { color: C.muted, fontWeight: '600', fontSize: 13 },
  toast: { position: 'absolute', left: 16, right: 16, bottom: 90, backgroundColor: '#2a2f3d', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.line, elevation: 6 },
  card: { backgroundColor: C.panel, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 16, gap: 12 },
  section: { color: C.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', paddingHorizontal: 16, paddingTop: 18, paddingBottom: 6 },
})
