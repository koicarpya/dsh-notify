import test from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../index.js'

function setup(stream) {
  const handlers = new Map()
  const routes = []
  const calls = []
  const llm = {
    async prepareCall(config, signal, configure) {
      const resolved = configure(config, { reasoning: { efforts: [{ id: 'high' }, { id: 'off' }] } })
      const callConfig = { ...config, ...resolved }
      return {
        config: callConfig,
        stream(options) {
          calls.push({ config: callConfig, options, signal })
          return stream(options, signal, calls.length)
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
  process.env.DSH_HOME = join(tmpdir(), `dsh-notify-no-home-${Date.now()}-${Math.random().toString(36).slice(2)}`)
  try {
    apply(ctx, { volume: 100, popup: true })
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
  }
  const session = {
    id: 's1',
    header: {},
    requestHeader: () => ({ config: { provider: 'deepseek-account', model: 'deepseek-flash' } }),
  }
  const fire = (event, data) => {
    for (const handler of handlers.get(event) ?? []) handler(...(event === 'session/event' ? [session, data] : [data]))
  }
  const events = () => {
    let body
    const route = routes.find((entry) => entry.kind === 'exact' && entry.path === '/__dsh-notify/events')
    route.handler(
      { method: 'GET', url: '/__dsh-notify/events?after=0' },
      { writeHead() {}, end(value) { body = JSON.parse(value) } },
    )
    return body.events
  }
  fire('session/event', {
    type: 'user/message',
    data: { message: { role: 'user', content: [{ type: 'text', text: '请问选择哪种通知方式？' }] } },
  })
  return { fire, events, calls, session }
}

async function* completedSummary() {
  yield { type: 'text-delta', text: '正在等待你确认选择哪种通知方式。' }
  yield { type: 'finish', reason: { kind: 'stop' } }
}

test('host broadcasts sound first and a generated Chinese summary afterwards', async () => {
  const { fire, events, calls } = setup(() => completedSummary())
  fire('session/event', {
    type: 'tool/call',
    data: { name: 'ask_user_question', arguments: JSON.stringify({ questions: [{ header: '选择通知方式' }] }) },
  })
  assert.equal(events()[0].type, 'notify')
  assert.equal('summary' in events()[0], false)
  await new Promise((resolve) => setTimeout(resolve, 20))
  const list = events()
  assert.deepEqual(list.map((event) => event.type), ['notify', 'notifyReady'])
  assert.equal(list[1].summary, '正在等待你确认选择哪种通知方式。')
  assert.equal(calls[0].config.reasoningEffort, 'off')
  assert.match(calls[0].options.system, /简体中文/)
  assert.match(calls[0].options.messages[0].content[0].text, /会话标题：优化通知设置/)
  assert.match(calls[0].options.messages[0].content[0].text, /请问选择哪种通知方式？/)
})

test('resolved waiting drops the pending summarizer result', async () => {
  const { fire, events } = setup(async function* () {
    await new Promise((resolve) => setTimeout(resolve, 25))
    yield { type: 'text-delta', text: '这条结果应当被丢弃。' }
    yield { type: 'finish', reason: { kind: 'stop' } }
  })
  fire('session/event', {
    type: 'tool/call',
    data: { name: 'ask_user_question', arguments: JSON.stringify({ questions: [{ header: '临时等待' }] }) },
  })
  fire('session/event', { type: 'tool/result', data: { callId: 'c1' } })
  await new Promise((resolve) => setTimeout(resolve, 50))
  assert.deepEqual(events().map((event) => event.type), ['notify', 'resolveWaiting'])
})
