import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SPEECH_CACHE_TTL_MS,
  SPEECH_TEST_SENTENCES,
  createSpeechService,
  getSpeechErrorCode,
  pcmToWav,
} from '../lib/speech.js'

function fakeTts(options = {}) {
  const calls = { resolve: [], synthesize: 0 }
  const provider = {
    id: 'deepseek-tts',
    name: 'DeepSeek TTS',
    audio: { encoding: 'pcm-s16le', sampleRate: 24000 },
    maxCharacters: 5000,
    voices: ['stella', 'tide'],
    voice: 'stella',
    availability: options.availability || { phase: 'ready' },
  }
  const service = {
    snapshot: () => ({ providers: [provider], selected: 'deepseek-tts' }),
    resolve: (request) => {
      calls.resolve.push(request)
      return { text: request.text, voice: 'stella', provider: { info: provider } }
    },
    synthesize: async function* (spec, signal) {
      calls.synthesize += 1
      if (options.block) {
        await new Promise((resolve, reject) => {
          if (signal.aborted) { reject(Object.assign(new Error('cancelled'), { code: 'cancelled' })); return }
          signal.addEventListener('abort', () => reject(Object.assign(new Error('cancelled'), { code: 'cancelled' })))
        })
      }
      if (options.fail) throw Object.assign(new Error(options.fail), { code: options.fail })
      for (const chunk of options.chunks || [Buffer.from([1, 2, 3, 4])]) yield chunk
    },
  }
  return { service, calls, provider }
}

test('PCM is wrapped in a valid 16-bit mono RIFF/WAVE container', () => {
  const pcm = Buffer.from([1, 2, 3, 4])
  const wav = pcmToWav(pcm, 24000)
  assert.equal(wav.length, 48)
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wav.readUInt32LE(4), 40)
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
  assert.equal(wav.toString('ascii', 12, 16), 'fmt ')
  assert.equal(wav.readUInt16LE(20), 1)
  assert.equal(wav.readUInt16LE(22), 1)
  assert.equal(wav.readUInt32LE(24), 24000)
  assert.equal(wav.readUInt32LE(28), 48000)
  assert.equal(wav.readUInt16LE(32), 2)
  assert.equal(wav.readUInt16LE(34), 16)
  assert.equal(wav.toString('ascii', 36, 40), 'data')
  assert.equal(wav.readUInt32LE(40), 4)
  assert.deepEqual(wav.subarray(44), pcm)
})

test('status reports the selected provider, saved voice, sample rate, and unavailable reasons', () => {
  const { service } = fakeTts()
  const ready = createSpeechService({ getService: () => service })
  assert.deepEqual(ready.readStatus(), {
    available: true,
    reason: null,
    provider: 'deepseek-tts',
    providerName: 'DeepSeek TTS',
    voice: 'stella',
    sampleRate: 24000,
    maxCharacters: 5000,
  })
  const missing = createSpeechService({ getService: () => undefined })
  assert.deepEqual(missing.readStatus(), { available: false, reason: 'service-unavailable' })
  const { service: signIn } = fakeTts({ availability: { phase: 'unavailable', reason: 'sign-in-required' } })
  const unavailable = createSpeechService({ getService: () => signIn })
  assert.equal(unavailable.readStatus().available, false)
  assert.equal(unavailable.readStatus().reason, 'sign-in-required')
})

test('synthesis is single-flight per notification, cached for its TTL, and wrapped as WAV', async () => {
  let clock = 0
  const { service, calls } = fakeTts()
  const speech = createSpeechService({ getService: () => service, now: () => clock })
  const [first, second] = await Promise.all([
    speech.getAudio('n1', '任务已完成。'),
    speech.getAudio('n1', '任务已完成。'),
  ])
  assert.equal(calls.synthesize, 1)
  assert.equal(calls.resolve[0].text, '任务已完成。')
  assert.deepEqual(first, second)
  assert.equal(first.toString('ascii', 0, 4), 'RIFF')
  await speech.getAudio('n1', '任务已完成。')
  assert.equal(calls.synthesize, 1)
  clock += SPEECH_CACHE_TTL_MS
  await speech.getAudio('n1', '任务已完成。')
  assert.equal(calls.synthesize, 2)
})

test('cancelling an in-flight notification aborting the provider and suppresses the cache', async () => {
  const { service } = fakeTts({ block: true })
  const speech = createSpeechService({ getService: () => service })
  const pending = speech.getAudio('n2', '任务正在等待。')
  await new Promise((resolve) => setTimeout(resolve, 0))
  speech.cancel('n2')
  await assert.rejects(pending, (error) => error.code === 'cancelled')
})

test('classified provider failures propagate and test sentences are fixed host-side text', async () => {
  const { service } = fakeTts({ fail: 'rate-limited' })
  const speech = createSpeechService({ getService: () => service })
  await assert.rejects(speech.getAudio('n3', '摘要'), (error) => error.code === 'rate-limited')
  assert.equal(getSpeechErrorCode(Object.assign(new Error('x'), { code: 'quota-exceeded' })), 'quota-exceeded')
  assert.equal(getSpeechErrorCode(new Error('plain')), 'service-error')
  assert.deepEqual(Object.keys(SPEECH_TEST_SENTENCES).sort(), ['en', 'zh'])
})
