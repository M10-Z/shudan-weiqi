export type Sound = 'stone' | 'capture' | 'start' | 'pass' | 'tick' | 'solve' | 'wrong'
let context: AudioContext | undefined
let clickBuffer: AudioBuffer | undefined

export function unlockAudio() {
  try {
    context ??= new AudioContext()
    if (context.state !== 'running') void context.resume().catch(() => {})
  } catch {
    // Audio remains optional on browsers without Web Audio.
  }
}

function tone(frequency: number, at: number, end: number, volume: number, to = frequency) {
  const ctx = context!
  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()
  oscillator.type = 'sine'
  oscillator.frequency.setValueAtTime(frequency, at)
  oscillator.frequency.exponentialRampToValueAtTime(to, at + end)
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.006)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + end)
  oscillator.connect(gain).connect(ctx.destination)
  oscillator.start(at)
  oscillator.stop(at + end)
}

function knock(at: number, volume: number, pitch = 1) {
  const ctx = context!
  if (!clickBuffer) {
    clickBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.035), ctx.sampleRate)
    const data = clickBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = (2 * Math.random() - 1) * Math.exp(-11 * i / data.length)
  }
  const source = ctx.createBufferSource()
  source.buffer = clickBuffer
  source.playbackRate.value = pitch
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 1400 * pitch
  filter.Q.value = 1.7
  const gain = ctx.createGain()
  gain.gain.value = volume * 2
  source.connect(filter).connect(gain).connect(ctx.destination)
  source.start(at)
  tone(550 * pitch, at, 0.105, volume, 270 * pitch)
  tone(940 * pitch, at, 0.058, volume * 0.45, 750 * pitch)
}

export function playSound(sound: Sound) {
  if (context?.state !== 'running') return
  const at = context.currentTime
  if (sound === 'stone') {
    const jitter = 0.96 + Math.random() * 0.08
    knock(at, 0.18, jitter)
  }
  if (sound === 'capture') {
    knock(at, 0.095, 1.4)
    knock(at + 0.05, 0.065, 1.7)
  }
  if (sound === 'start') {
    tone(392, at, 0.31, 0.09)
    tone(587, at + 0.12, 0.38, 0.07)
  }
  if (sound === 'pass') tone(330, at, 0.2, 0.065, 280)
  if (sound === 'tick') tone(784, at, 0.09, 0.065)
  if (sound === 'solve') {
    tone(523.25, at, 0.22, 0.085)
    tone(659.25, at + 0.09, 0.28, 0.075)
  }
  if (sound === 'wrong') {
    tone(220, at, 0.18, 0.065, 175)
  }
}
