import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { apply, normalizeConfig } from '../index.js'
import { MAX_ASSET_BYTES } from '../lib/sounds.js'
import { SPEECH_TEST_SENTENCES } from '../lib/speech.js'

const base = mkdtempSync(join(tmpdir(), 'dsh-notify-host-features-'))
let homeSeq = 0

function makeWav(seconds = 1, sampleRate = 8000) {
  const data = Buffer.alloc(Math.max(2, Math.round(seconds * sampleRate * 2)))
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
  return wav
}

function fakeTts() {
  const calls = { resolve: [], synthesize: 0 }
  const provider = {
    id: 'deepseek-tts',
    name: 'DeepSeek TTS',
    audio: { encoding: 'pcm-s16le', sampleRate: 24000 },
    maxCharacters: 5000,
    voices: ['stella', 'tide'],
    voice: 'stella',
    availability: { phase: 'ready' },
  }
  return {
    calls,
    service: {
      snapshot: () => ({ providers: [provider], selected: 'deepseek-tts' }),
      resolve: (request) => {
        calls.resolve.push(request)
        return { text: request.text, voice: 'stella', provider: { info: provider } }
      },
      synthesize: async function* () {
        calls.synthesize += 1
        yield Buffer.from([1, 2, 3, 4])
      },
    },
  }
}

function createHarness(config, options = {}) {
  const handlers = new Map()
  const routes = []
  const tts = options.tts || undefined
  const llm = {
    async prepareCall(callConfig) {
      return {
        config: { ...callConfig, reasoningEffort: 'off' },
        async *stream() {
          yield { type: 'text-delta', text: '任务正在等待确认，请查看。' }
          yield { type: 'finish', reason: { kind: 'stop' } }
        },
      }
    },
  }
  const ctx = {
    effect(fn) { return fn() },
    on(event, handler) {
      const list = handlers.get(event) ?? []
      list.push(handler)
      handlers.set(event, list)
      return () => {}
    },
    get(name) {
      if (name === 'llm') return llm
      if (name === 'sessionTitle') return { get: () => ({ title: '优化通知设置' }) }
      if (name === 'textToSpeech') return tts
      return undefined
    },
    inject(names, callback) {
      if (!names.includes('webServer')) return
      callback({
        effect(fn) { return fn() },
        webServer: {
          register(route) {
            routes.push(route)
            return () => {}
          },
        },
      })
    },
  }
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = join(base, `home-${++homeSeq}`)
  try {
    apply(ctx, config)
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
  }
  const routeFor = (url) => {
    const pathname = new URL(url, 'http://test.local').pathname
    return routes.find((route) => (route.kind === 'exact'
      ? route.path === pathname
      : route.path === pathname || pathname.startsWith(route.path + '/')))
  }
  const invoke = async (method, url, requestOptions = {}) => {
    const route = routeFor(url)
    assert.ok(route, `no route for ${url}`)
    const chunks = requestOptions.body === undefined ? [] : [Buffer.from(requestOptions.body)]
    const req = Readable.from(chunks)
    req.method = method
    req.url = url
    req.headers = { ...(requestOptions.headers || {}) }
    let finish
    const done = new Promise((resolve) => { finish = resolve })
    const received = []
    const res = {
      statusCode: 0,
      headers: {},
      writableEnded: false,
      writeHead(status, headers) {
        this.statusCode = status
        this.headers = headers || {}
      },
      end(value) {
        if (value !== undefined && value !== null) received.push(Buffer.isBuffer(value) ? value : Buffer.from(String(value)))
        this.writableEnded = true
        finish({ status: this.statusCode, headers: this.headers, body: Buffer.concat(received) })
      },
      on() { return this },
      once() { return this },
      removeListener() { return this },
    }
    await route.handler(req, res)
    return done
  }
  const fire = (event, ...args) => {
    for (const handler of handlers.get(event) ?? []) handler(...args)
  }
  const events = async (after = 0) => {
    const res = await invoke('GET', `/__dsh-notify/events?after=${after}`)
    return JSON.parse(res.body.toString('utf8'))
  }
  return { invoke, fire, events, tts }
}

test('new configuration fields normalize safely with voice disabled by default', () => {
  const defaults = normalizeConfig({})
  assert.deepEqual(defaults.sounds, { waiting: '', completed: '', interrupted: '' })
  assert.equal(defaults.voice, false)
  assert.deepEqual(defaults.voiceKinds, { waiting: true, completed: true, interrupted: true })

  const custom = normalizeConfig({
    waitingSound: ' asset-1 ',
    completedSound: 5,
    interruptedSound: 'asset-2',
    voice: true,
    waitingVoice: false,
    completedVoice: true,
    interruptedVoice: false,
  })
  assert.deepEqual(custom.sounds, { waiting: 'asset-1', completed: '', interrupted: 'asset-2' })
  assert.equal(custom.voice, true)
  assert.deepEqual(custom.voiceKinds, { waiting: false, completed: true, interrupted: false })
})

test('asset routes upload, list, serve, validate, and delete sound files', async () => {
  const { invoke } = createHarness({}, {})
  const wav = makeWav(1)
  const upload = await invoke('POST', '/__dsh-notify/assets?name=bell.wav', {
    headers: { 'Content-Type': 'audio/wav' },
    body: wav,
  })
  assert.equal(upload.status, 200)
  const meta = JSON.parse(upload.body.toString('utf8'))
  assert.equal(meta.name, 'bell.wav')
  assert.equal(meta.mime, 'audio/wav')
  assert.equal(meta.durationMs, 1000)
  assert.match(meta.id, /^[0-9a-f-]{36}$/)

  const list = await invoke('GET', '/__dsh-notify/assets')
  assert.equal(list.status, 200)
  assert.equal(JSON.parse(list.body.toString('utf8')).assets.length, 1)

  const audio = await invoke('GET', `/__dsh-notify/assets/${meta.id}`)
  assert.equal(audio.status, 200)
  assert.equal(audio.headers['Content-Type'], 'audio/wav')
  assert.deepEqual(audio.body, wav)

  const missing = await invoke('GET', '/__dsh-notify/assets/not-there')
  assert.equal(missing.status, 404)

  const badName = await invoke('POST', '/__dsh-notify/assets', { body: wav })
  assert.equal(badName.status, 400)
  assert.equal(JSON.parse(badName.body.toString('utf8')).error, 'invalid-name')

  const badType = await invoke('POST', '/__dsh-notify/assets?name=voice.ogg', { body: wav })
  assert.equal(badType.status, 400)
  assert.equal(JSON.parse(badType.body.toString('utf8')).error, 'unsupported-type')

  const tooLarge = await invoke('POST', '/__dsh-notify/assets?name=big.wav', {
    body: Buffer.alloc(MAX_ASSET_BYTES + 1, 1),
  })
  assert.equal(tooLarge.status, 413)
  assert.equal(JSON.parse(tooLarge.body.toString('utf8')).error, 'too-large')

  const removed = await invoke('DELETE', `/__dsh-notify/assets/${meta.id}`)
  assert.equal(removed.status, 200)
  const afterDelete = await invoke('GET', '/__dsh-notify/assets')
  assert.equal(JSON.parse(afterDelete.body.toString('utf8')).assets.length, 0)
  const gone = await invoke('GET', `/__dsh-notify/assets/${meta.id}`)
  assert.equal(gone.status, 404)

  const icon = await invoke('GET', '/__dsh-notify/icon')
  assert.equal(icon.status, 200)
  assert.equal(icon.headers['Content-Type'], 'image/png')
  assert.deepEqual([...icon.body.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
})

test('voice keeps summary generation alive with popup off and speech reuses a single cached synthesis', async () => {
  const { service, calls } = fakeTts()
  const harness = createHarness(
    { popup: false, volume: 90, voice: true, waitingVoice: true },
    { tts: service },
  )
  const session = {
    id: 's1',
    header: {},
    requestHeader: () => ({ config: { provider: 'deepseek-account', model: 'deepseek-flash' } }),
  }
  harness.fire('session/event', session, {
    type: 'tool/call',
    data: { name: 'ask_user_question', arguments: JSON.stringify({ questions: [{ header: '选择通知方式' }] }) },
  })
  const baseline = await harness.events()
  assert.equal(baseline.events[0].type, 'notify')
  assert.equal(baseline.events[0].popup, false)
  assert.equal(baseline.events[0].voice, true)
  assert.equal(baseline.events[0].sound, '')

  await new Promise((resolve) => setTimeout(resolve, 20))
  const afterSummary = await harness.events(baseline.cursor)
  const ready = afterSummary.events.find((event) => event.type === 'notifyReady')
  assert.ok(ready)
  assert.equal(ready.popup, false)
  assert.equal(ready.voice, true)
  assert.equal(ready.summary, '任务正在等待确认，请查看。')

  const status = await harness.invoke('GET', '/__dsh-notify/speech/status')
  assert.equal(status.status, 200)
  const voice = JSON.parse(status.body.toString('utf8'))
  assert.equal(voice.available, true)
  assert.equal(voice.voice, 'stella')
  assert.equal(voice.sampleRate, 24000)

  const speechUrl = '/__dsh-notify/speech'
  const first = await harness.invoke('POST', speechUrl, {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: ready.id }),
  })
  assert.equal(first.status, 200)
  assert.equal(first.headers['Content-Type'], 'audio/wav')
  assert.equal(first.body.toString('ascii', 0, 4), 'RIFF')
  const second = await harness.invoke('POST', speechUrl, {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: ready.id }),
  })
  assert.equal(second.status, 200)
  assert.equal(calls.synthesize, 1)
  assert.equal(calls.resolve[0].text, '任务正在等待确认，请查看。')

  const arbitrary = await harness.invoke('POST', speechUrl, {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'free text is not accepted' }),
  })
  assert.equal(arbitrary.status, 400)

  const testTone = await harness.invoke('POST', speechUrl, {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ test: 'zh' }),
  })
  assert.equal(testTone.status, 200)
  assert.equal(calls.resolve.at(-1).text, SPEECH_TEST_SENTENCES.zh)

  const unknown = await harness.invoke('POST', speechUrl, {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'no-such-notification' }),
  })
  assert.equal(unknown.status, 404)
})

test('with popup and voice off no summary is generated and speech requests fail cleanly', async () => {
  const { service } = fakeTts()
  const harness = createHarness(
    { popup: false, voice: false },
    { tts: service },
  )
  const session = { id: 's2', header: {}, requestHeader: () => ({ config: { provider: 'p', model: 'm' } }) }
  harness.fire('session/event', session, {
    type: 'tool/call',
    data: { name: 'ask_user_question', arguments: JSON.stringify({ questions: [{ header: '等待' }] }) },
  })
  const baseline = await harness.events()
  assert.deepEqual(baseline.events.map((event) => event.type), ['notify'])
  await new Promise((resolve) => setTimeout(resolve, 20))
  const later = await harness.events(0)
  assert.equal(later.events.length, 1)

  const status = await harness.invoke('GET', '/__dsh-notify/speech/status')
  assert.equal(status.status, 200)
  const missing = await harness.invoke('POST', '/__dsh-notify/speech', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: baseline.events[0].id }),
  })
  assert.equal(missing.status, 404)
})

test('a popup-only summary is never synthesized unless voice was enabled for that notification', async () => {
  const { service, calls } = fakeTts()
  const harness = createHarness({ popup: true, voice: false }, { tts: service })
  const session = { id: 's3', header: {}, requestHeader: () => ({ config: { provider: 'p', model: 'm' } }) }
  harness.fire('session/event', session, {
    type: 'tool/call',
    data: { name: 'ask_user_question', arguments: JSON.stringify({ questions: [{ header: '等待确认' }] }) },
  })
  await new Promise((resolve) => setTimeout(resolve, 20))
  const baseline = await harness.events()
  const ready = baseline.events.find((event) => event.type === 'notifyReady')
  assert.ok(ready)
  assert.equal(ready.voice, false)
  const blocked = await harness.invoke('POST', '/__dsh-notify/speech', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: ready.id }),
  })
  assert.equal(blocked.status, 403)
  assert.equal(calls.synthesize, 0)
})
