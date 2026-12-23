import test from 'node:test'
import assert from 'node:assert/strict'
import { createNotificationEngine } from '../lib/engine.js'

function fakeClock() {
  let now = 0
  let nextId = 1
  const timers = new Map()
  return {
    setTimeout(fn, ms) {
      const id = nextId++
      timers.set(id, { fn, at: now + ms })
      return id
    },
    clearTimeout(id) {
      timers.delete(id)
    },
    advance(ms) {
      now += ms
      for (;;) {
        let ready
        for (const [id, timer] of timers) {
          if (timer.at <= now && (!ready || timer.at < ready.timer.at)) ready = { id, timer }
        }
        if (!ready) break
        timers.delete(ready.id)
        ready.timer.fn()
      }
    },
  }
}

function setup() {
  const events = []
  const clock = fakeClock()
  const engine = createNotificationEngine({
    emit: (event) => events.push(event),
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
  })
  return { events, clock, engine }
}

const session = (id, origin) => ({ id, header: origin ? { origin } : {} })
const user = (id) => ({ id, header: {} })
const turnEnd = (reason) => ({ type: 'turn/end', data: { turn: 1, reason } })
const assistant = (text) => ({ type: 'assistant/message', data: { turn: 1, step: 1, message: { content: [{ type: 'text', text }] } } })

test('completed fires once after the idle debounce, using the last reply', () => {
  const { events, clock, engine } = setup()
  const s = user('s1')
  engine.sessionEvent(s, assistant('修复完成，并通过全部测试。\n\n更多细节'))
  engine.sessionEvent(s, turnEnd({ kind: 'completed' }))
  engine.agentStatus({ agent: { id: 's1' }, status: 'idle' })
  clock.advance(899)
  assert.equal(events.length, 0)
  clock.advance(1)
  assert.equal(events.length, 1)
  assert.equal(events[0].kind, 'completed')
  assert.match(events[0].summary, /^已完成：修复完成/)
  clock.advance(5000)
  assert.equal(events.length, 1)
})

test('a new running interval cancels the pending completion', () => {
  const { events, clock, engine } = setup()
  const s = user('s2')
  engine.sessionEvent(s, turnEnd({ kind: 'completed' }))
  engine.agentStatus({ agent: { id: 's2' }, status: 'idle' })
  clock.advance(300)
  engine.agentStatus({ agent: { id: 's2' }, status: 'running' })
  engine.sessionEvent(s, { type: 'turn/start', data: { turn: 2 } })
  clock.advance(3000)
  assert.equal(events.length, 0)
})

test('user stop is silent, external cancel is interrupted', () => {
  const { events, clock, engine } = setup()
  const s = user('s3')
  engine.sessionEvent(s, turnEnd({ kind: 'aborted', reason: { kind: 'user' } }))
  engine.agentStatus({ agent: { id: 's3' }, status: 'idle' })
  clock.advance(900)
  assert.equal(events.length, 0)
  engine.agentStatus({ agent: { id: 's3' }, status: 'running' })
  engine.sessionEvent(s, turnEnd({ kind: 'aborted', reason: { kind: 'hook', reason: 'x' } }))
  engine.agentStatus({ agent: { id: 's3' }, status: 'idle' })
  clock.advance(900)
  assert.equal(events.length, 1)
  assert.equal(events[0].kind, 'interrupted')
  assert.match(events[0].summary, /插件取消/)
})

test('error, max-tokens and blocked become interrupted reminders', () => {
  const { events, clock, engine } = setup()
  const s = user('s4')
  for (const reason of [
    { kind: 'error', error: { message: 'boom' } },
    { kind: 'max-tokens' },
    { kind: 'blocked' },
  ]) {
    engine.agentStatus({ agent: { id: 's4' }, status: 'running' })
    engine.sessionEvent(s, turnEnd(reason))
    engine.agentStatus({ agent: { id: 's4' }, status: 'idle' })
    clock.advance(900)
  }
  assert.deepEqual(events.map((e) => e.kind), ['interrupted', 'interrupted', 'interrupted'])
  assert.match(events[0].summary, /执行出错：boom/)
  assert.match(events[1].summary, /达到上限/)
  assert.match(events[2].summary, /被阻止/)
})

test('question wait fires once, resolves on result, and a later question starts a new episode', () => {
  const { events, engine } = setup()
  const s = user('s5')
  engine.sessionEvent(s, { type: 'tool/call', data: { name: 'ask_user_question', arguments: JSON.stringify({ questions: [{ header: '选择数据库', question: '用哪一个？' }] }) } })
  engine.sessionEvent(s, { type: 'tool/call', data: { name: 'ask_user_question', arguments: '{}' } })
  assert.equal(events.length, 1)
  assert.equal(events[0].kind, 'waiting')
  assert.match(events[0].summary, /选择数据库/)
  engine.toolActivity('s5', 'ask_user_question')
  assert.equal(events.length, 1)
  engine.sessionEvent(s, { type: 'tool/result', data: { callId: 'x' } })
  assert.equal(events[1].type, 'resolveWaiting')
  engine.sessionEvent(s, { type: 'tool/call', data: { name: 'ask_user_question', arguments: '{}' } })
  assert.equal(events[2].type, 'notify')
  assert.notEqual(events[2].id, events[0].id)
})

test('approval waits resolve when a tool starts, except the question tool itself', () => {
  const { events, engine } = setup()
  engine.approvalRequested('s6', 'bash')
  assert.equal(events[0].kind, 'waiting')
  assert.match(events[0].summary, /等待你批准：bash/)
  engine.toolActivity('s6', 'ask_user_question')
  assert.equal(events.length, 1)
  engine.toolActivity('s6', 'bash')
  assert.equal(events[1].type, 'resolveWaiting')
})

test('subagent sessions never produce reminders', () => {
  const { events, clock, engine } = setup()
  const child = session('sub', 'subagent')
  engine.sessionEvent(child, turnEnd({ kind: 'completed' }))
  engine.agentStatus({ agent: { id: 'sub' }, status: 'idle' })
  clock.advance(5000)
  assert.equal(events.length, 0)
})

test('agent/error without a turn record is reported at idle', () => {
  const { events, clock, engine } = setup()
  engine.agentStatus({ agent: { id: 's7' }, status: 'running' })
  engine.agentError({ agent: { id: 's7' }, error: new Error('network down') })
  engine.agentStatus({ agent: { id: 's7' }, status: 'idle' })
  clock.advance(900)
  assert.equal(events.length, 1)
  assert.equal(events[0].kind, 'interrupted')
  assert.match(events[0].summary, /network down/)
})
