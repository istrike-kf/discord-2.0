// Noise gate + level meter, running on the audio thread (not throttled in background tabs).
class NoiseGate extends AudioWorkletProcessor {
  constructor() {
    super()
    this.mode = 'auto' // 'off' | 'auto' | 'manual'
    this.threshold = -50
    this.gain = 1
    this.hold = 0
    this.level = -100
    this.floor = -70
    this.blocks = 0
    this.port.onmessage = (e) => Object.assign(this, e.data)
  }

  process(inputs, outputs) {
    const input = inputs[0]
    const output = outputs[0]
    if (!input || !input[0]) return true
    const ch = input[0]

    let sum = 0
    for (let i = 0; i < ch.length; i++) sum += ch[i] * ch[i]
    const rms = Math.sqrt(sum / ch.length)
    const db = rms > 1e-6 ? 20 * Math.log10(rms) : -100

    // Meter with smooth fall-off
    this.level = db > this.level ? db : this.level - 0.6

    // Auto mode follows the noise floor: fast down, slow up
    if (db < this.floor) this.floor = db
    else this.floor += 0.01
    const thr = this.mode === 'auto'
      ? Math.min(-30, Math.max(-70, this.floor + 14))
      : this.threshold

    let target = 1
    if (this.mode !== 'off') {
      if (db > thr) this.hold = sampleRate * 0.3
      else this.hold -= ch.length
      target = this.hold > 0 ? 1 : 0
    }

    for (let i = 0; i < ch.length; i++) {
      this.gain += (target - this.gain) * (target > this.gain ? 0.05 : 0.0015)
      for (let c = 0; c < output.length; c++) {
        const src = input[c] || ch
        output[c][i] = src[i] * this.gain
      }
    }

    if (++this.blocks % 16 === 0) {
      this.port.postMessage({ level: this.level, open: target === 1, threshold: thr })
    }
    return true
  }
}

registerProcessor('noise-gate', NoiseGate)
