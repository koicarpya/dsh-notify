import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const RETURN_LINE = "return { inject: ['slots', 'configForms'], apply }"
const CLIENT_PATH = new URL('../client.js', import.meta.url)

function loadClient(options = {}) {
  const source = readFileSync(CLIENT_PATH, 'utf8')
  const names = [
    'eventUrl', 'notificationTitle', 'readNotificationState',
    'requestNotificationPermission', 'subscribeNotificationState',
    'STR', 'EVENT_PATH', 'apiUrl', 'createTabLeader', 'addPattern', 'volumeGain',
    'openNotificationSession', 'MAX_ASSET_BYTES', 'MAX_ASSET_DURATION_SECONDS',
    'previewSound', 'stopPreview', 'enqueueSound', 'startSpeechFetch', 'shutAudio',
  ]
  const patched = source.replace(
    RETURN_LINE,
    `return { inject: ['slots', 'configForms'], apply, __test: { ${names.join(', ')} } }`,
  )
  assert.notEqual(patched, source, 'client test hook must be installed')
  let definition
  const sandbox = {
    URL,
    AbortController,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    fetch: options.fetch,
    navigator: { language: options.language || 'zh-CN', ...(options.navigator || {}) },
    document: options.document || { baseURI: 'http://localhost:3080/' },
    window: {
      __ModuleLoader__: { load(value) { definition = value } },
      isSecureContext: options.secureContext,
      ...(options.window || {}),
    },
    Notification: options.Notification,
  }
  vm.runInNewContext(patched, sandbox, { filename: 'client.js' })
  return definition.factory(() => ({ createElement() {} })).__test
}

function notificationStub(permission) {
  function Stub() {}
  Stub.permission = permission
  Stub.requestPermission = () => Promise.resolve(Stub.permission)
  return Stub
}

test('client event URL follows the page base for desktop, web root and reverse-proxy subpath', () => {
  const cases = [
    ['dsh-app://app/', 'dsh-app://app/__dsh-notify/events'],
    ['http://localhost:3080/', 'http://localhost:3080/__dsh-notify/events'],
    ['https://example.test/ui/', 'https://example.test/ui/__dsh-notify/events'],
    ['https://example.test/ui/index.html', 'https://example.test/ui/__dsh-notify/events'],
  ]
  for (const [baseURI, expected] of cases) {
    const client = loadClient({ document: { baseURI } })
    assert.equal(client.EVENT_PATH, '__dsh-notify/events')
    assert.equal(client.eventUrl(null), expected)
    assert.equal(client.eventUrl(undefined), expected)
    assert.equal(client.eventUrl(0), `${expected}?after=0`)
    assert.equal(client.eventUrl(12), `${expected}?after=12`)
  }
  const source = readFileSync(CLIENT_PATH, 'utf8')
  assert.equal(source.includes("'/__dsh-notify/events'"), false)
})

test('notification titles use non-empty localized state names with a safe fallback', () => {
  const zh = loadClient()
  assert.equal(zh.notificationTitle('waiting'), '等待处理')
  assert.equal(zh.notificationTitle('completed'), '任务完成')
  assert.equal(zh.notificationTitle('interrupted'), '任务中断')
  assert.equal(zh.notificationTitle('unexpected'), 'DSH Notify')
  assert.equal(zh.notificationTitle(''), 'DSH Notify')

  const en = loadClient({ language: 'en-US' })
  assert.equal(en.notificationTitle('waiting'), 'Waiting for you')
  assert.equal(en.notificationTitle('completed'), 'Task completed')
  assert.equal(en.notificationTitle('interrupted'), 'Task interrupted')
  assert.equal(en.notificationTitle('unexpected'), 'DSH Notify')
})

test('notification permission state covers insecure, unsupported, prompt, denied and granted', () => {
  const insecure = loadClient({ secureContext: false, Notification: notificationStub('granted') })
  assert.equal(insecure.readNotificationState().status, 'insecure')

  const unsupported = loadClient({ Notification: undefined })
  assert.equal(unsupported.readNotificationState().status, 'unsupported')

  for (const [permission, status] of [['default', 'prompt'], ['denied', 'denied'], ['granted', 'granted']]) {
    const client = loadClient({ Notification: notificationStub(permission) })
    assert.equal(client.readNotificationState().status, status)
  }
})

test('requesting permission calls the browser API once inside the gesture and broadcasts the result', async () => {
  const events = []
  let requested = 0
  function Notification() {}
  Notification.permission = 'default'
  Notification.requestPermission = () => {
    requested += 1
    Notification.permission = 'granted'
    return Promise.resolve('granted')
  }
  const client = loadClient({ Notification })
  const unsubscribe = client.subscribeNotificationState((state) => events.push(state.status))
  const next = await client.requestNotificationPermission()
  assert.equal(requested, 1)
  assert.equal(next.status, 'granted')
  assert.deepEqual(events, ['granted'])
  unsubscribe()
  await client.requestNotificationPermission()
  assert.deepEqual(events, ['granted'])
})

test('permission copy is localized and the desktop grant is reported without a prompt', () => {
  const zh = loadClient()
  assert.equal(zh.STR.popup, '系统通知')
  assert.equal(zh.STR.enableNotifications, '允许通知')
  assert.match(zh.STR.popupHint, /DeepSeek Harness 不在前台/)
  assert.match(zh.STR.popupHint, /「系统通知」弹窗显示任务摘要/)
  assert.match(zh.STR.voiceMasterHint, /通过 DeepSeek 内置语音播报任务摘要/)
  assert.match(zh.STR.voiceMasterHint, /需启用「语音朗读」插件/)
  assert.equal(zh.STR.volumeHint, '音效与语音共用此设置')
  assert.match(zh.STR.soundHelp, /10 MB/)
  assert.match(zh.STR.soundHelp, /30 秒/)
  assert.match(zh.STR.notificationsPrompt, /^未授权：/)
  assert.match(zh.STR.notificationsDeniedHint, /^不可用：.*站点设置/)
  assert.match(zh.STR.notificationsInsecureHint, /HTTPS 或 localhost/)
  assert.match(zh.STR.notificationsDeniedHint, /站点设置/)
  assert.match(zh.STR.voiceSignIn, /^不可用：/)

  const en = loadClient({ language: 'en-US' })
  assert.equal(en.STR.popup, 'System notifications')
  assert.equal(en.STR.enableNotifications, 'Allow notifications')
  assert.match(en.STR.notificationsInsecureHint, /HTTPS or localhost/)
  assert.match(en.STR.notificationsInsecureHint, /^Unavailable:/)

  const granted = loadClient({ Notification: notificationStub('granted') })
  assert.equal(granted.readNotificationState().status, 'granted')
})

test('asset and speech endpoints resolve against the same page base as events', () => {
  const subpath = loadClient({ document: { baseURI: 'https://example.test/ui/' } })
  assert.equal(subpath.apiUrl('__dsh-notify/assets'), 'https://example.test/ui/__dsh-notify/assets')
  assert.equal(
    subpath.apiUrl('__dsh-notify/assets', { name: 'bell.wav' }),
    'https://example.test/ui/__dsh-notify/assets?name=bell.wav',
  )
  const desktop = loadClient({ document: { baseURI: 'dsh-app://app/' } })
  assert.equal(desktop.apiUrl('__dsh-notify/speech'), 'dsh-app://app/__dsh-notify/speech')
})

test('Web Locks selects the first tab as primary and promotes a waiting tab when granted', () => {
  let locked = false
  const waiting = []
  const locks = {
    request(name, options, callback) {
      if (!locked) {
        locked = true
        return Promise.resolve(callback())
      }
      waiting.push(callback)
      return new Promise(() => {})
    },
  }
  const first = loadClient({ navigator: { locks } }).createTabLeader()
  const second = loadClient({ navigator: { locks } }).createTabLeader()
  assert.equal(first.isPrimary(), true)
  assert.equal(second.isPrimary(), false)
  waiting.shift()()
  assert.equal(second.isPrimary(), true)
  first.dispose()
  second.dispose()
  assert.equal(first.isPrimary(), false)
  assert.equal(second.isPrimary(), false)
})

test('without Web Locks a localStorage lease selects one primary tab', () => {
  const data = new Map()
  const localStorage = {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  }
  const first = loadClient({ window: { localStorage } }).createTabLeader()
  const second = loadClient({ window: { localStorage } }).createTabLeader()
  assert.equal(first.isPrimary(), true)
  assert.equal(second.isPrimary(), false)
  const lease = JSON.parse(data.get('dsh-notify-primary-tab'))
  data.set('dsh-notify-primary-tab', JSON.stringify({ owner: lease.owner, expires: Date.now() - 1 }))
  const third = loadClient({ window: { localStorage } }).createTabLeader()
  assert.equal(third.isPrimary(), true)
  first.dispose()
  second.dispose()
  third.dispose()
})

test('custom sound cues replace synthesized tones at the configured rhythm', () => {
  const client = loadClient()
  const starts = []
  const sources = []
  const ctx = {
    destination: { name: 'destination' },
    createBufferSource() {
      const source = {
        buffer: null,
        connect() {},
        start(when) { starts.push(when) },
        stop() {},
      }
      sources.push(source)
      return source
    },
    createGain() {
      return { gain: { value: 0 }, connect() {} }
    },
  }
  const buffer = { duration: 0.5 }
  const nodes = []
  client.addPattern(
    ctx,
    nodes,
    'completed',
    100,
    10,
    { doneInterval: 5, doneRate: 2, doneExtraGroups: 1 },
    ctx.destination,
    buffer,
  )
  assert.equal(nodes.length, 4)
  assert.deepEqual(starts, [10, 10.5, 15, 15.5])
  assert.ok(sources.every((source) => source.buffer === buffer))
  assert.ok(nodes.every((node) => typeof node.dshNotifyEnd === 'number'))
})

test('clicking a notification opens its session through the public workspace service', () => {
  const client = loadClient()
  const opened = []
  const uiWorkspace = { openSession: (id) => opened.push(id) }
  assert.equal(client.openNotificationSession({ sessionId: 's-1' }, uiWorkspace), true)
  assert.deepEqual(opened, ['s-1'])
  assert.equal(client.openNotificationSession({}, uiWorkspace), false)
  assert.equal(client.openNotificationSession({ sessionId: 's-2' }, undefined), false)
  assert.equal(client.openNotificationSession({ sessionId: 's-3' }, { openSession() { throw new Error('boom') } }), false)
})

test('client sound limits match the 10 MB and 30 second contract', () => {
  const client = loadClient()
  assert.equal(client.MAX_ASSET_BYTES, 10 * 1024 * 1024)
  assert.equal(client.MAX_ASSET_DURATION_SECONDS, 30)
})

function createVoiceHarness() {
  const events = []
  let decodeCalls = 0
  let fetchCalls = 0
  class FakeAudioContext {
    constructor() {
      this.state = 'running'
      this.currentTime = 0
      this.destination = {}
    }
    createGain() {
      return {
        gain: {
          value: 1,
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect() {},
      }
    }
    createWaveShaper() {
      return { curve: null, oversample: 'none', connect() {} }
    }
    createOscillator() {
      const node = {
        type: 'sine',
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        start() { events.push('sound') },
        stop() {},
        onended: null,
      }
      setTimeout(() => { node.onended?.() }, 0)
      return node
    }
    createBufferSource() {
      const node = {
        buffer: null,
        connect() {},
        start() { events.push('speech') },
        stop() {},
        onended: null,
      }
      setTimeout(() => { node.onended?.() }, 0)
      return node
    }
    decodeAudioData() {
      decodeCalls += 1
      return Promise.resolve({ duration: 0.05 })
    }
    resume() { return Promise.resolve() }
    close() { return Promise.resolve() }
  }
  const client = loadClient({
    window: { AudioContext: FakeAudioContext },
    fetch: async (url) => {
      fetchCalls += 1
      assert.match(String(url), /__dsh-notify\/speech$/)
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }
    },
  })
  return { client, events, counts: () => ({ decodeCalls, fetchCalls }) }
}

async function waitForVoiceEvents(events, count, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs
  while (events.length < count) {
    if (Date.now() > deadline) throw new Error(`expected ${count} voice events, got ${events.length}`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

test('the voice test reads one phrase after every sound group', async () => {
  const { client, events, counts } = createVoiceHarness()
  const timings = { interruptedInterval: 1, interruptedRate: 1, interruptedExtraGroups: 1 }
  client.previewSound('interrupted', 100, timings, '', true)
  await waitForVoiceEvents(events, 4)
  await new Promise((resolve) => setTimeout(resolve, 200))
  assert.deepEqual(events, ['sound', 'speech', 'sound', 'speech'])
  assert.equal(counts().fetchCalls, 1)
  assert.equal(counts().decodeCalls, 1)
  client.stopPreview()
})

test('voice reminders read the summary after every sound group and synthesize it once', async () => {
  const { client, events, counts } = createVoiceHarness()
  const timings = { interruptedInterval: 1, interruptedRate: 1, interruptedExtraGroups: 1 }
  client.startSpeechFetch('n1')
  client.enqueueSound('interrupted', 'n1', 100, timings, '', true)
  await waitForVoiceEvents(events, 4)
  await new Promise((resolve) => setTimeout(resolve, 200))
  assert.deepEqual(events, ['sound', 'speech', 'sound', 'speech'])
  assert.equal(counts().fetchCalls, 1)
  assert.equal(counts().decodeCalls, 1)
  client.shutAudio()
})
