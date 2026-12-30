export const SPEECH_CACHE_TTL_MS = 60 * 1000
export const SPEECH_CACHE_MAX_ENTRIES = 16
export const SPEECH_TEST_SENTENCES = Object.freeze({
  zh: '这是一条 DSH Notify 测试语音。',
  en: 'This is a DSH Notify voice test.',
})

export function pcmToWav(pcm, sampleRate) {
  const data = Buffer.isBuffer(pcm) ? pcm : Buffer.from(pcm)
  const wav = Buffer.alloc(44 + data.length)
  wav.write('RIFF', 0, 'ascii')
  wav.writeUInt32LE(36 + data.length, 4)
  wav.write('WAVE', 8, 'ascii')
  wav.write('fmt ', 12, 'ascii')
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(sampleRate, 24)
  wav.writeUInt32LE(sampleRate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36, 'ascii')
  wav.writeUInt32LE(data.length, 40)
  data.copy(wav, 44)
  return wav
}

export function getSpeechErrorCode(error) {
  if (!error) return 'service-error'
  if (typeof error.code === 'string' && error.code) return error.code
  if (error.name === 'AbortError') return 'cancelled'
  return 'service-error'
}

export function createSpeechService(options = {}) {
  const getService = typeof options.getService === 'function' ? options.getService : () => undefined
  const now = typeof options.now === 'function' ? options.now : Date.now
  const debug = typeof options.debug === 'function' ? options.debug : () => {}
  const cache = new Map()
  const pending = new Map()

  const pruneCache = () => {
    const time = now()
    for (const [key, entry] of cache) {
      if (time - entry.at >= SPEECH_CACHE_TTL_MS) cache.delete(key)
    }
    while (cache.size > SPEECH_CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value)
  }

  const readStatus = () => {
    let service
    try { service = getService() } catch { service = undefined }
    if (!service || typeof service.snapshot !== 'function') {
      return { available: false, reason: 'service-unavailable' }
    }
    let snapshot
    try { snapshot = service.snapshot() } catch { return { available: false, reason: 'service-error' } }
    const providers = Array.isArray(snapshot?.providers) ? snapshot.providers : []
    const selected = snapshot?.selected
    const provider = providers.find((entry) => String(entry?.id) === String(selected)) || providers[0]
    if (!provider) return { available: false, reason: 'service-unavailable' }
    const base = {
      provider: String(provider.id ?? ''),
      providerName: String(provider.name ?? ''),
      voice: String(provider.voice ?? ''),
      sampleRate: Number(provider.audio?.sampleRate) || 0,
      maxCharacters: Number(provider.maxCharacters) || 0,
    }
    const availability = provider.availability
    if (availability?.phase === 'ready') return { available: true, reason: null, ...base }
    const reason = availability?.phase === 'unavailable'
      ? (typeof availability.reason === 'string' && availability.reason ? availability.reason : 'service-unavailable')
      : 'service-error'
    return { available: false, reason, ...base }
  }

  const synthesize = async (key, text, controller) => {
    const status = readStatus()
    if (!status.available) {
      throw Object.assign(new Error(status.reason || 'service-unavailable'), { code: status.reason || 'service-unavailable' })
    }
    let service
    try { service = getService() } catch { service = undefined }
    if (!service || typeof service.resolve !== 'function' || typeof service.synthesize !== 'function') {
      throw Object.assign(new Error('service-unavailable'), { code: 'service-unavailable' })
    }
    const spec = service.resolve({ text })
    const chunks = []
    for await (const chunk of service.synthesize(spec, controller.signal)) {
      if (controller.signal.aborted) throw Object.assign(new Error('cancelled'), { code: 'cancelled' })
      if (chunk && chunk.length) chunks.push(Buffer.from(chunk))
    }
    if (controller.signal.aborted) throw Object.assign(new Error('cancelled'), { code: 'cancelled' })
    const pcm = Buffer.concat(chunks)
    if (!pcm.length) throw Object.assign(new Error('empty audio'), { code: 'service-error' })
    const sampleRate = Number(spec?.provider?.info?.audio?.sampleRate) || Number(status.sampleRate) || 24000
    const wav = pcmToWav(pcm, sampleRate)
    cache.set(key, { wav, at: now() })
    pruneCache()
    debug(`speech synthesized key=${key} bytes=${wav.length}`)
    return wav
  }

  const getAudio = async (key, text) => {
    pruneCache()
    const cached = cache.get(key)
    if (cached) return cached.wav
    const active = pending.get(key)
    if (active) return active.promise
    const controller = new AbortController()
    const promise = synthesize(key, text, controller)
    const entry = { promise, controller }
    pending.set(key, entry)
    try {
      return await promise
    } finally {
      if (pending.get(key) === entry) pending.delete(key)
    }
  }

  const cancel = (key) => {
    const active = pending.get(key)
    if (active) {
      try { active.controller.abort() } catch {}
      pending.delete(key)
    }
    cache.delete(key)
  }

  const cleanup = () => pruneCache()

  const dispose = () => {
    for (const active of pending.values()) {
      try { active.controller.abort() } catch {}
    }
    pending.clear()
    cache.clear()
  }

  return { readStatus, getAudio, cancel, cleanup, dispose }
}
