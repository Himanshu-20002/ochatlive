const TARGET_SAMPLE_RATE = 22050

function encodeWavMono16(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(buffer)

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i))
    }
  }

  writeString(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  writeString(8, 'WAVE')
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true) // PCM
  view.setUint16(20, 1, true) // Linear PCM
  view.setUint16(22, 1, true) // Mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeString(36, 'data')
  view.setUint32(40, samples.length * 2, true)

  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }

  return new Blob([buffer], { type: 'audio/wav' })
}

/**
 * Decodes an audio file in the browser, slices [startSec, startSec + maxSec],
 * downmixes to 22.05kHz mono WAV with smooth fade-in/out (~880 KB for 20s),
 * and returns a File ready for upload.
 */
export async function trimAudioFileToMaxSeconds(
  file: File,
  startSec: number,
  maxSec = 20,
): Promise<{ file: File; duration: number }> {
  const arrayBuffer = await file.arrayBuffer()
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new AudioCtx()

  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0))
    const totalDuration = decoded.duration
    const safeStart = Math.max(0, Math.min(startSec, Math.max(0, totalDuration - 1)))
    const clipDuration = Math.min(maxSec, Math.max(1, totalDuration - safeStart))

    // Use OfflineAudioContext to resample cleanly to TARGET_SAMPLE_RATE mono
    const targetLength = Math.max(1, Math.ceil(clipDuration * TARGET_SAMPLE_RATE))
    const offline = new OfflineAudioContext(1, targetLength, TARGET_SAMPLE_RATE)
    const source = offline.createBufferSource()
    source.buffer = decoded
    source.connect(offline.destination)
    source.start(0, safeStart, clipDuration)

    const rendered = await offline.startRendering()
    const channelData = rendered.getChannelData(0)

    // Smooth 0.15s fade-in and 0.3s fade-out so the 20s clip ends gracefully
    const fadeInSamples = Math.min(Math.floor(TARGET_SAMPLE_RATE * 0.15), Math.floor(channelData.length / 4))
    const fadeOutSamples = Math.min(Math.floor(TARGET_SAMPLE_RATE * 0.3), Math.floor(channelData.length / 4))
    for (let i = 0; i < fadeInSamples; i++) {
      channelData[i] *= i / fadeInSamples
    }
    for (let i = 0; i < fadeOutSamples; i++) {
      channelData[channelData.length - 1 - i] *= i / fadeOutSamples
    }

    const wavBlob = encodeWavMono16(channelData, TARGET_SAMPLE_RATE)
    const baseName = file.name.replace(/\.[^/.]+$/, '') || 'trimmed-track'
    const trimmedFile = new File([wavBlob], `${baseName}-20s.wav`, { type: 'audio/wav' })

    return {
      file: trimmedFile,
      duration: Math.round(clipDuration),
    }
  } finally {
    await ctx.close().catch(() => {})
  }
}

export function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
