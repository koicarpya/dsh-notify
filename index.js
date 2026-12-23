import { appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import z from '@deepseek-ai/schemastery'
import { createNotificationEngine } from './lib/engine.js'
import { createNotificationSummarizer, summaryFallback } from './lib/summary.js'

const ENTRY_ID = 'dsh-notify'
const EVENT_ROUTE = '/__dsh-notify/events'
const LOG_FILE = join(tmpdir(), 'dsh-notify-host.log')

function debug(message) {
  try {
    appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${message}\n`)
  } catch {
    // Logging must never break notifications.
  }
}

function readValue(input) {
  return input && typeof input.get === 'function' ? input.get() : input
}

export function normalizeConfig(raw) {
  const input = raw && typeof raw === 'object' ? raw : {}
  const volume = Number(readValue(input.volume))
  const timing = (key) => readValue(input[key])
  const clampNumber = (value, fallback, min, max, integer = false) => {
    const number = Number(value)
    if (!Number.isFinite(number)) return fallback
    const clamped = Math.min(max, Math.max(min, number))
    return integer ? Math.round(clamped) : clamped
  }
  const extraGroups = (key, fallback) => clampNumber(timing(key), fallback, 0, 20, true)
  const legacyExtraGroups = (key, fallback) => {
    const value = Number(timing(key))
    return Number.isFinite(value) ? Math.max(0, Math.min(20, Math.round(value) - 1)) : fallback
  }
  const waitExtraGroups = extraGroups('waitExtraGroups', legacyExtraGroups('waitCount', 2))
  const doneExtraGroups = extraGroups('doneExtraGroups', legacyExtraGroups('doneCount', 0))
  const interruptedExtraGroups = extraGroups('interruptedExtraGroups', legacyExtraGroups('burstGroups', 2))
  const legacyInterruptedInterval = (() => {
    const seconds = Number(timing('burstSeconds'))
    const gap = Number(timing('burstGap'))
    return Number.isFinite(seconds) && Number.isFinite(gap) ? seconds + gap : 2
  })()
  return {
    volume: Number.isFinite(volume) ? Math.min(100, Math.max(0, volume)) : 80,
    popup: readValue(input.popup) !== false,
    timings: {
      waitInterval: clampNumber(timing('waitInterval'), 3, 1, 60, true),
      waitRate: clampNumber(timing('waitRate'), 1, 1, 10, true),
      waitExtraGroups,
      doneInterval: clampNumber(timing('doneInterval'), 3, 1, 60, true),
      doneRate: clampNumber(timing('doneRate'), 1, 1, 10, true),
      doneExtraGroups,
      interruptedInterval: clampNumber(
        timing('interruptedInterval'),
        legacyInterruptedInterval,
        1,
        60,
        true,
      ),
      interruptedRate: clampNumber(timing('interruptedRate'), clampNumber(timing('burstBeats'), 3, 1, 10, true), 1, 10, true),
      interruptedExtraGroups,
    },
  }
}

function textField(value) {
  if (value === null || value === undefined) return ''
  return typeof value === 'string' ? value : String(value)
}

export const Config = z.object({
  volume: z.number().min(0).max(100).step(5).default(80).description('提示音音量，0 为静音').volatile(),
  popup: z.boolean().default(true).description('当 DSH 不在前台时发送 Windows 系统通知').volatile(),
  waitInterval: z.number().min(1).max(60).step(1).default(3).description('等待处理：重复间隔（秒）').volatile(),
  waitRate: z.number().min(1).max(10).step(1).default(1).description('等待处理：组内次数（次/秒）').volatile(),
  waitExtraGroups: z.number().min(0).max(20).step(1).default(2).description('等待处理：额外组数（组）').volatile(),
  doneInterval: z.number().min(1).max(60).step(1).default(3).description('任务完成：重复间隔（秒，仅额外组数大于 0 时生效）').volatile(),
  doneRate: z.number().min(1).max(10).step(1).default(1).description('任务完成：组内次数（次/秒）').volatile(),
  doneExtraGroups: z.number().min(0).max(20).step(1).default(0).description('任务完成：额外组数（组）').volatile(),
  interruptedInterval: z.number().min(1).max(60).step(1).default(2).description('任务中断：重复间隔（秒）').volatile(),
  interruptedRate: z.number().min(1).max(10).step(1).default(3).description('任务中断：组内次数（次/秒）').volatile(),
  interruptedExtraGroups: z.number().min(0).max(20).step(1).default(2).description('任务中断：额外组数（组）').volatile(),
})

export function apply(ctx, initialConfig) {
  let rawConfig = initialConfig && typeof initialConfig === 'object' ? initialConfig : {}
  const settings = typeof ctx.get === 'function' ? ctx.get('settings') : undefined

  const refresh = () => {
    try {
      const rows = settings?.describe?.()
      if (Array.isArray(rows)) {
        const row = rows.find((entry) => entry?.ns === ENTRY_ID)
          || rows.find((entry) => typeof entry?.ns === 'string' && entry.ns.endsWith(':' + ENTRY_ID))
        if (row?.value) rawConfig = row.value
      }
    } catch {
      // Keep the last known values.
    }
  }

  if (settings?.configure) {
    try {
      ctx.effect(() => settings.configure({ auto: true }))
    } catch (error) {
      debug('settings.configure failed: ' + String(error))
    }
  }

  ctx.on('settings/document-updated', (ns) => {
    if (typeof ns === 'string' && (ns === ENTRY_ID || ns.endsWith(':' + ENTRY_ID))) refresh()
  })

  // DSH Desktop loads the page from dsh-app://app and its fetch bridge reaches
  // these named host routes. A long-poll JSON request is used instead of
  // EventSource so notifications still arrive while the page is in the background.
  const history = []
  const waiters = new Set()
  let sequence = 0

  const response = (res, body) => {
    try {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(body))
    } catch {
      // Client disconnected.
    }
  }

  const flushWaiters = () => {
    for (const waiter of [...waiters]) {
      const entries = history.filter((entry) => entry.seq > waiter.after)
      if (!entries.length) continue
      waiters.delete(waiter)
      clearTimeout(waiter.timer)
      response(waiter.res, { events: entries, cursor: sequence })
    }
  }

  const broadcast = (record) => {
    const entry = { seq: ++sequence, ...record }
    history.push(entry)
    if (history.length > 80) history.shift()
    flushWaiters()
  }

  const summarizer = createNotificationSummarizer(ctx, { debug })
  const sessionRefs = new Map()
  const pendingSummaries = new Map()

  const rememberSession = (session) => {
    if (!session || typeof session.id !== 'string') return
    sessionRefs.delete(session.id)
    sessionRefs.set(session.id, session)
    if (sessionRefs.size > 64) sessionRefs.delete(sessionRefs.keys().next().value)
  }

  const cancelPendingSummary = (id) => {
    const task = pendingSummaries.get(id)
    if (!task) return
    pendingSummaries.delete(id)
    task.controller.abort()
  }

  const sessionTitleOf = (session) => {
    if (!session) return ''
    try {
      const title = ctx.get('sessionTitle')?.get?.(session)?.title
      return typeof title === 'string' ? title : ''
    } catch {
      return ''
    }
  }

  const routeOf = (session) => {
    if (!session) return undefined
    try {
      const config = session.requestHeader?.()?.config
      if (typeof config?.provider === 'string' && typeof config?.model === 'string') return config
    } catch {}
    try {
      const context = session.requestContext?.()
      if (typeof context?.provider === 'string' && typeof context?.model === 'string') return context
    } catch {}
    return undefined
  }

  const notifyEngine = (record) => {
    if (!record) return
    if (record.type === 'notify') {
      const config = normalizeConfig(rawConfig)
      broadcast({
        type: 'notify',
        id: record.id,
        sessionId: record.sessionId,
        kind: record.kind,
        volume: Math.round(config.volume),
        popup: config.popup,
        timings: config.timings,
        at: Date.now(),
      })
      debug(`notify ${record.kind} ${record.id} waiters=${waiters.size}`)
      if (!config.popup) return

      const session = sessionRefs.get(record.sessionId)
      const controller = new AbortController()
      const task = { controller }
      pendingSummaries.set(record.id, task)
      void summarizer.summarize(record, {
        title: sessionTitleOf(session),
        route: routeOf(session),
        signal: controller.signal,
      }).then((result) => {
        if (pendingSummaries.get(record.id) !== task) return
        pendingSummaries.delete(record.id)
        broadcast({
          type: 'notifyReady',
          id: record.id,
          sessionId: record.sessionId,
          kind: record.kind,
          summary: textField(result.summary),
          popup: true,
          at: Date.now(),
        })
        debug(`notifyReady ${record.kind} ${record.id} fallback=${result.fallback}`)
      }).catch((error) => {
        if (pendingSummaries.get(record.id) !== task) return
        pendingSummaries.delete(record.id)
        broadcast({
          type: 'notifyReady',
          id: record.id,
          sessionId: record.sessionId,
          kind: record.kind,
          summary: summaryFallback(record.kind),
          popup: true,
          at: Date.now(),
        })
        debug(`notifyReady fallback after unexpected error: ${String(error)}`)
      })
    } else if (record.type === 'resolveWaiting') {
      cancelPendingSummary(record.id)
      broadcast({ type: 'resolveWaiting', id: record.id, sessionId: record.sessionId, at: Date.now() })
      debug(`resolveWaiting ${record.id} waiters=${waiters.size}`)
    }
  }

  const engine = createNotificationEngine({ emit: notifyEngine })

  ctx.effect(() => () => {
    engine.dispose()
    for (const task of pendingSummaries.values()) task.controller.abort()
    pendingSummaries.clear()
    sessionRefs.clear()
    for (const waiter of [...waiters]) {
      waiters.delete(waiter)
      clearTimeout(waiter.timer)
      try {
        response(waiter.res, { events: [], cursor: sequence })
      } catch {}
    }
  })

  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: EVENT_ROUTE,
      handler(req, res) {
        if (req.method !== 'GET') {
          res.writeHead(405, { Allow: 'GET' })
          res.end()
          return
        }
        let after = Number.NaN
        try {
          const url = new URL(req.url, 'http://dsh-notify.local')
          const raw = url.searchParams.get('after')
          if (raw !== null) after = Number.parseInt(raw, 10)
        } catch {}

        if (!Number.isFinite(after)) {
          debug('poll baseline cursor=' + sequence)
          response(res, { events: [], cursor: sequence })
          return
        }
        // A restarted host starts its sequence over; reset the late client.
        if (after > sequence) {
          response(res, { events: [], cursor: sequence })
          return
        }
        const events = history.filter((entry) => entry.seq > after)
        if (events.length) {
          response(res, { events, cursor: sequence })
          return
        }

        const waiter = { res, after, timer: null }
        waiter.timer = setTimeout(() => {
          if (!waiters.delete(waiter)) return
          response(res, { events: history.filter((entry) => entry.seq > after), cursor: sequence })
        }, 20000)
        waiter.timer.unref?.()
        waiters.add(waiter)
        res.on('close', () => {
          if (waiters.delete(waiter)) clearTimeout(waiter.timer)
        })
      },
    }))
  })

  const sessionIdOfTool = (exec) => {
    const candidates = [
      exec?.agent?.id,
      exec?.agentId,
      exec?.sessionId,
      exec?.call?.agent?.id,
      exec?.call?.agentId,
      exec?.call?.sessionId,
      ctx.get('agents')?.currentInitiator?.()?.id,
    ]
    return candidates.find((id) => typeof id === 'string' && id.length > 0)
  }

  const toolNameOf = (exec) => {
    const name = exec?.call?.name ?? exec?.name
    return typeof name === 'string' ? name : ''
  }

  ctx.on('session/event', (session, event) => {
    rememberSession(session)
    engine.sessionEvent(session, event)
  })
  ctx.on('agent/status', (payload) => engine.agentStatus(payload))
  ctx.on('agent/error', (payload) => engine.agentError(payload))

  ctx.on('tools/pre-execute', async (exec, next) => {
    const decision = await next()
    try {
      const kind = typeof decision === 'string' ? decision : decision?.kind
      if (kind === 'ask') engine.approvalRequested(sessionIdOfTool(exec), toolNameOf(exec))
    } catch (error) {
      debug('pre-execute observe failed: ' + String(error))
    }
    return decision
  })

  // The question tool itself is allowed to block; every other tool starting
  // execution means the user has answered its approval request.
  ctx.on('tools/execute', async (exec, next) => {
    try {
      const name = toolNameOf(exec)
      if (name !== 'ask_user_question') engine.toolActivity(sessionIdOfTool(exec), name)
    } catch (error) {
      debug('tools/execute observe failed: ' + String(error))
    }
    return next()
  })

  ctx.on('tools/result', (exec) => {
    try {
      engine.toolActivity(sessionIdOfTool(exec))
    } catch (error) {
      debug('tools/result observe failed: ' + String(error))
    }
  })

  debug('applied; entry config=' + JSON.stringify(normalizeConfig(rawConfig)))
  try {
    const rows = settings?.describe?.()
    if (Array.isArray(rows)) {
      const ours = rows.filter((row) => typeof row?.ns === 'string' && row.ns.endsWith(ENTRY_ID)).map((row) => row.ns)
      debug('settings namespaces matched: ' + (ours.join(', ') || '(none)'))
    }
  } catch (error) {
    debug('settings namespace probe failed: ' + String(error))
  }
}
