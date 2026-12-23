/**
 * Pure state-to-notification engine for dsh-notify.
 *
 * The engine only observes DSH events. It never appends to a Session log,
 * never approves a tool, and never changes a timeout or a task outcome.
 */

export const WAIT_KIND = 'waiting'
export const DONE_KIND = 'completed'
export const INTERRUPTED_KIND = 'interrupted'

const MAX_SUMMARY = 60
const IDLE_MS = 900

function asText(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(asText).filter(Boolean).join('\n')
  if (typeof value === 'object') {
    if (typeof value.text === 'string') return value.text
    if (typeof value.content === 'string') return value.content
    if (Array.isArray(value.content)) return asText(value.content)
    if (Array.isArray(value.parts)) return asText(value.parts)
    if (value.message) return asText(value.message)
  }
  return ''
}

/** Make model prose safe for a single-line reminder card. */
export function plainText(input) {
  let text = asText(input)
  text = text.replace(/```[\s\S]*?```/g, ' ')
  text = text.replace(/`([^`]*)`/g, '$1')
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  text = text.replace(/^\s{0,3}(?:#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
  text = text.replace(/[*_~]/g, '')
  return text.replace(/\s+/g, ' ').trim()
}

function firstSentence(text) {
  const match = text.match(/^[^。！？!?]+[。！？!?]?/)
  return (match ? match[0] : text).trim()
}

function clipped(text, max = MAX_SUMMARY) {
  if (text.length <= max) return text
  return text.slice(0, Math.max(1, max - 1)) + '…'
}

function doneSummary(reply) {
  const sentence = firstSentence(plainText(reply))
  return sentence ? clipped('已完成：' + sentence) : '任务已完成。'
}

function failureText(error) {
  if (typeof error === 'string') return plainText(error)
  if (!error || typeof error !== 'object') return ''
  for (const candidate of [error.message, error.reason, error.error?.message, error.detail]) {
    if (typeof candidate === 'string' && candidate.trim()) return plainText(candidate)
  }
  if (typeof error.code === 'string') return error.code
  return ''
}

function questionSummary(args) {
  try {
    const parsed = typeof args === 'string' ? JSON.parse(args) : args
    const first = Array.isArray(parsed?.questions) ? parsed.questions[0] : parsed
    const label = first?.header || first?.question || ''
    return clipped('等待你回答：' + (plainText(label) || '请查看并处理'), MAX_SUMMARY)
  } catch {
    return '等待你回答：请查看并处理'
  }
}

function cancelCauseLabel(kind) {
  switch (kind) {
    case 'parent': return '上级任务取消'
    case 'hook': return '插件取消'
    case 'disposed': return '会话已关闭'
    default: return '外部取消'
  }
}

export function createNotificationEngine(options = {}) {
  const emit = typeof options.emit === 'function' ? options.emit : () => {}
  const schedule = typeof options.setTimeout === 'function'
    ? options.setTimeout
    : (fn, ms) => setTimeout(fn, ms)
  const cancel = typeof options.clearTimeout === 'function'
    ? options.clearTimeout
    : (handle) => clearTimeout(handle)
  const idleMs = Number.isFinite(options.idleMs) ? options.idleMs : IDLE_MS

  const sessions = new Map()
  const subagentSessions = new Set()
  let sequence = 0
  let disposed = false

  function state(id) {
    let value = sessions.get(id)
    if (!value) {
      value = {
        id,
        status: undefined,
        lastReply: '',
        lastUser: '',
        lastEnd: null,
        lastError: undefined,
        idleTimer: null,
        waitingId: null,
      }
      sessions.set(id, value)
    }
    return value
  }

  function nextId() {
    sequence += 1
    return 'n' + Date.now().toString(36) + '-' + sequence.toString(36)
  }

  function emitForSession(s, kind, summary) {
    if (disposed) return
    emit({
      type: 'notify',
      id: nextId(),
      sessionId: s.id,
      kind,
      summary: clipped(summary),
      context: {
        request: clipped(plainText(s.lastUser), 700),
        reply: clipped(plainText(s.lastReply), 700),
      },
    })
  }

  function cancelIdle(s) {
    if (s.idleTimer !== null) {
      cancel(s.idleTimer)
      s.idleTimer = null
    }
  }

  function scheduleIdle(s) {
    if (disposed || s.idleTimer !== null || s.status !== 'idle') return
    s.idleTimer = schedule(() => {
      s.idleTimer = null
      finalize(s)
    }, idleMs)
  }

  function resolveWaiting(id) {
    const s = sessions.get(id)
    if (!s || !s.waitingId) return
    const waitingId = s.waitingId
    s.waitingId = null
    if (disposed) return
    emit({ type: 'resolveWaiting', id: waitingId, sessionId: id })
  }

  function startWaiting(s, summary) {
    if (disposed || s.waitingId) return
    s.waitingId = nextId()
    emit({
      type: 'notify',
      id: s.waitingId,
      sessionId: s.id,
      kind: WAIT_KIND,
      summary: clipped(summary),
      context: {
        request: clipped(plainText(s.lastUser), 700),
        reply: clipped(plainText(s.lastReply), 700),
      },
    })
  }

  function finalize(s) {
    if (disposed || s.waitingId) return
    const reason = s.lastEnd
    if (reason) {
      s.lastEnd = null
      const kind = reason?.kind
      if (kind === 'completed') {
        emitForSession(s, DONE_KIND, doneSummary(s.lastReply))
      } else if (kind === 'aborted') {
        const cause = reason?.reason?.kind
        if (cause !== 'user') {
          emitForSession(s, INTERRUPTED_KIND, '任务被中断：' + cancelCauseLabel(cause) + '。')
        }
      } else if (kind === 'error') {
        const detail = failureText(reason?.error)
        emitForSession(s, INTERRUPTED_KIND, '执行出错：' + (detail || '未知错误'))
      } else if (kind === 'max-tokens') {
        emitForSession(s, INTERRUPTED_KIND, '任务中断：输出达到上限，内容可能不完整。')
      } else if (kind === 'blocked') {
        emitForSession(s, INTERRUPTED_KIND, '任务被阻止，未能完成。')
      } else if (kind !== 'interrupted' && kind !== 'forked') {
        emitForSession(s, INTERRUPTED_KIND, '任务未完成：' + (plainText(String(kind || '未知原因')) || '未知原因'))
      }
      s.lastReply = ''
      s.lastError = undefined
      return
    }
    if (s.lastError !== undefined) {
      const detail = failureText(s.lastError)
      s.lastError = undefined
      emitForSession(s, INTERRUPTED_KIND, '执行出错：' + (detail || '未知错误'))
      s.lastReply = ''
    }
  }

  return {
    sessionEvent(session, event) {
      if (disposed || !session || typeof session.id !== 'string' || !event) return
      const id = session.id
      if (session.header?.origin === 'subagent') {
        subagentSessions.add(id)
        return
      }
      if (subagentSessions.has(id)) return
      const s = state(id)
      switch (event.type) {
        case 'user/message':
          s.lastUser = asText(event.data?.message ?? event.data)
          break
        case 'assistant/message':
          // A completed assistant message implies the session moved past any tool wait.
          resolveWaiting(id)
          s.lastReply = asText(event.data?.message)
          break
        case 'turn/start':
          cancelIdle(s)
          s.lastEnd = null
          s.lastError = undefined
          break
        case 'turn/end':
          resolveWaiting(id)
          s.lastEnd = event.data?.reason ?? null
          s.lastError = undefined
          break
        case 'tool/call':
          if (event.data?.name === 'ask_user_question') {
            startWaiting(s, questionSummary(event.data?.arguments))
          }
          break
        case 'tool/result':
          resolveWaiting(id)
          break
        default:
          break
      }
    },

    agentStatus(payload) {
      if (disposed || !payload?.agent || typeof payload.agent.id !== 'string') return
      const id = payload.agent.id
      if (subagentSessions.has(id)) return
      const s = state(id)
      s.status = payload.status
      if (payload.status === 'running') {
        cancelIdle(s)
      } else if (payload.status === 'idle') {
        scheduleIdle(s)
      }
    },

    agentError(payload) {
      if (disposed || !payload?.agent || typeof payload.agent.id !== 'string') return
      const id = payload.agent.id
      if (subagentSessions.has(id)) return
      const s = state(id)
      s.lastError = payload.error
      if (s.status === 'idle') scheduleIdle(s)
    },

    /** Called after tools/pre-execute returns an `ask` decision. */
    approvalRequested(sessionId, toolName) {
      if (disposed || typeof sessionId !== 'string' || !sessionId) return
      const s = state(sessionId)
      startWaiting(s, '等待你批准：' + (plainText(toolName) || '工具操作'))
    },

    /** Tool activity means a pending approval/question no longer blocks the session. */
    toolActivity(sessionId, toolName) {
      if (typeof sessionId !== 'string' || !sessionId) return
      if (toolName === 'ask_user_question') return
      resolveWaiting(sessionId)
    },

    resolveWaiting,

    dispose() {
      disposed = true
      for (const s of sessions.values()) cancelIdle(s)
      sessions.clear()
      subagentSessions.clear()
    },
  }
}
