import test from 'node:test'
import assert from 'node:assert/strict'
import { createNotificationEngine } from '../lib/engine.js'
import {
  buildSummaryPrompt,
  chooseSummaryReasoning,
  createNotificationSummarizer,
  normalizeSummary,
  summaryFallback,
} from '../lib/summary.js'

const record = {
  type: 'notify',
  id: 'n1',
  sessionId: 's1',
  kind: 'completed',
  summary: '已完成：优化通知设置。',
  context: {
    request: 'Please simplify the notification settings and translate the alerts.',
    reply: 'Updated the settings and tests.',
  },
}

test('summary prompt includes the task context and asks for one Chinese sentence', () => {
  const prompt = buildSummaryPrompt(record, { title: '优化通知设置' })
  assert.match(prompt.system, /简体中文/)
  assert.match(prompt.input, /会话标题：优化通知设置/)
  assert.match(prompt.input, /触发摘要：已完成：优化通知设置。/)
  assert.match(prompt.input, /Please simplify the notification settings/)
  assert.match(prompt.input, /Updated the settings and tests/)
})

test('summary cleaning removes formatting and rejects non-Chinese output', () => {
  assert.equal(normalizeSummary('  **已完成通知设置优化，并通过测试。**  '), '已完成通知设置优化，并通过测试。')
  assert.equal(normalizeSummary('Task completed successfully.'), null)
  assert.equal(normalizeSummary(''), null)
  assert.equal(Array.from(normalizeSummary(`${'已完成通知设置'.repeat(20)}`)).length, 72)
  assert.ok(normalizeSummary(`${'已完成通知设置'.repeat(20)}`).endsWith('…'))
})

test('reasoning selection prefers off or the lowest supported effort', () => {
  assert.equal(chooseSummaryReasoning({}, { reasoning: { efforts: [{ id: 'high' }, { id: 'off' }] } }).reasoningEffort, 'off')
  assert.equal(chooseSummaryReasoning({}, { reasoning: { efforts: [{ id: 'high' }, { id: 'low' }] } }).reasoningEffort, 'low')
  const controls = { reasoningEffort: 'high' }
  assert.equal(chooseSummaryReasoning(controls, {}), controls)
})

test('summarizer uses the current route and returns generated Chinese text', async () => {
  let callConfig
  let streamOptions
  const llm = {
    async prepareCall(config, signal, configure) {
      assert.equal(signal.aborted, false)
      const resolved = configure(config, { reasoning: { efforts: [{ id: 'high' }, { id: 'off' }] } })
      callConfig = { ...config, ...resolved }
      return {
        config: callConfig,
        async *stream(options) {
          streamOptions = options
          yield { type: 'text-delta', text: '已完成 dsh-notify 设置优化，' }
          yield { type: 'text-delta', text: '并通过全部测试。' }
          yield { type: 'finish', reason: { kind: 'stop' } }
        },
      }
    },
  }
  const summarizer = createNotificationSummarizer({ get: (name) => name === 'llm' ? llm : undefined })
  const result = await summarizer.summarize(record, {
    title: '优化通知设置',
    route: { provider: 'deepseek-account', model: 'deepseek-flash' },
  })
  assert.deepEqual(result, { summary: '已完成 dsh-notify 设置优化，并通过全部测试。', fallback: false })
  assert.equal(callConfig.provider, 'deepseek-account')
  assert.equal(callConfig.model, 'deepseek-flash')
  assert.equal(callConfig.reasoningEffort, 'off')
  assert.equal(streamOptions.system, buildSummaryPrompt(record, { title: '优化通知设置' }).system)
  assert.equal(streamOptions.messages[0].role, 'user')
})

test('missing route and failed generation return the short Chinese fallback', async () => {
  const noRoute = await createNotificationSummarizer({ get: () => undefined }).summarize(record)
  assert.deepEqual(noRoute, { summary: summaryFallback('completed'), fallback: true })

  const llm = {
    async prepareCall() {
      return {
        config: { provider: 'test', model: 'test' },
        async *stream() {
          yield { type: 'text-delta', text: 'Task completed successfully.' }
          yield { type: 'finish', reason: { kind: 'stop' } }
        },
      }
    },
  }
  const failed = await createNotificationSummarizer({ get: () => llm }).summarize(record, {
    route: { provider: 'test', model: 'test' },
  })
  assert.deepEqual(failed, { summary: summaryFallback('completed'), fallback: true })
})

test('state events carry visible context for the summarizer', () => {
  const events = []
  let now = 0
  const timers = new Map()
  const engine = createNotificationEngine({
    emit: (event) => events.push(event),
    setTimeout: (fn, ms) => { const id = ++now; timers.set(id, fn); return id },
    clearTimeout: (id) => timers.delete(id),
  })
  const session = { id: 's1', header: {} }
  engine.sessionEvent(session, {
    type: 'user/message',
    data: { message: { role: 'user', content: [{ type: 'text', text: '修复通知样式' }] } },
  })
  engine.sessionEvent(session, {
    type: 'assistant/message',
    data: { turn: 1, step: 1, message: { content: [{ type: 'text', text: '已修复通知样式并通过测试。' }] } },
  })
  engine.sessionEvent(session, { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } })
  engine.agentStatus({ agent: { id: 's1' }, status: 'idle' })
  for (const timer of timers.values()) timer()
  assert.equal(events.length, 1)
  assert.deepEqual(events[0].context, {
    request: '修复通知样式',
    reply: '已修复通知样式并通过测试。',
  })
})
