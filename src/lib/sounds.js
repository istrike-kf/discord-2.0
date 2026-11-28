// Short synthesized UI sounds (no audio files needed).
let ctx = null
const ac = () => {
  if (!ctx) {
    try {
      ctx = new AudioContext()
    } catch {
      return null
    }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

function tones(notes, { type = 'sine', gain = 0.08, step = 0.09, len = 0.12 } = {}) {
  const c = ac()
  if (!c) return
  const t0 = c.currentTime + 0.01
  notes.forEach((f, i) => {
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = type
    o.frequency.value = f
    const t = t0 + i * step
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(gain, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    o.connect(g).connect(c.destination)
    o.start(t)
    o.stop(t + len + 0.02)
  })
}

export const sounds = {
  join: () => tones([523, 784]),
  leave: () => tones([784, 523]),
  someoneJoined: () => tones([659, 880], { gain: 0.05 }),
  someoneLeft: () => tones([880, 659], { gain: 0.05 }),
  mute: () => tones([440], { gain: 0.05, len: 0.08 }),
  unmute: () => tones([660], { gain: 0.05, len: 0.08 }),
  message: () => tones([988, 1319], { type: 'triangle', gain: 0.05, step: 0.07, len: 0.1 }),
}
