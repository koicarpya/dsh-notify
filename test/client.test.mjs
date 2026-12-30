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
    'STR', 'EVENT_PATH',
  ]
  const patched = source.replace(
    RETURN_LINE,
    `return { inject: ['slots', 'configForms'], apply, __test: { ${names.join(', ')} } }`,
  )
  assert.notEqual(patched, source, 'client test hook must be installed')
  let definition
  const sandbox = {
    URL,
    navigator: { language: options.language || 'zh-CN' },
    document: options.document || { baseURI: 'http://localhost:3080/' },
    window: {
      __ModuleLoader__: { load(value) { definition = value } },
      isSecureContext: options.secureContext,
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
  assert.equal(zh.STR.enableNotifications, '启用系统通知')
  assert.match(zh.STR.notificationsInsecureHint, /HTTPS 或 localhost/)
  assert.match(zh.STR.notificationsDeniedHint, /站点设置/)

  const en = loadClient({ language: 'en-US' })
  assert.equal(en.STR.popup, 'System notifications')
  assert.equal(en.STR.enableNotifications, 'Enable system notifications')
  assert.match(en.STR.notificationsInsecureHint, /HTTPS or localhost/)

  const granted = loadClient({ Notification: notificationStub('granted') })
  assert.equal(granted.readNotificationState().status, 'granted')
})
