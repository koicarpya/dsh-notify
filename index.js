import { appendFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import z from '@deepseek-ai/schemastery'
import { createNotificationEngine } from './lib/engine.js'
import { createNotificationSummarizer, summaryFallback } from './lib/summary.js'
import { AssetError, MAX_ASSET_BYTES, createSoundStore } from './lib/sounds.js'
import { SPEECH_TEST_SENTENCES, createSpeechService, getSpeechErrorCode } from './lib/speech.js'

const ENTRY_ID = 'dsh-notify'
const EVENT_ROUTE = '/__dsh-notify/events'
const ASSETS_ROUTE = '/__dsh-notify/assets'
const SPEECH_ROUTE = '/__dsh-notify/speech'
const SPEECH_STATUS_ROUTE = '/__dsh-notify/speech/status'
const ICON_ROUTE = '/__dsh-notify/icon'
const LOG_FILE = join(tmpdir(), 'dsh-notify-host.log')
const SUMMARY_RETENTION_MS = 5 * 60 * 1000
let notificationIcon = null
try {
  notificationIcon = readFileSync(new URL('./icon-notify.png', import.meta.url))
} catch {}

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
  const soundId = (key) => {
    const value = readValue(input[key])
    return typeof value === 'string' ? value.trim().slice(0, 80) : ''
  }
  const voiceFlag = (key) => {
    const value = readValue(input[key])
    return value === undefined || value === null ? true : value !== false
  }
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
    sounds: {
      waiting: soundId('waitingSound'),
      completed: soundId('completedSound'),
      interrupted: soundId('interruptedSound'),
    },
    voice: readValue(input.voice) === true,
    voiceKinds: {
      waiting: voiceFlag('waitingVoice'),
      completed: voiceFlag('completedVoice'),
      interrupted: voiceFlag('interruptedVoice'),
    },
  }
}

function textField(value) {
  if (value === null || value === undefined) return ''
  return typeof value === 'string' ? value : String(value)
}

export const Config = z.object({
  volume: z.number().min(0).max(100).step(5).default(80).description('提示音音量，0 为静音').volatile(),
  popup: z.boolean().default(true).description('当 DSH 不在前台时发送系统通知').volatile(),
  waitingSound: z.string().default('').description('等待处理：自定义音效资产 id，留空使用默认提示音').volatile(),
  completedSound: z.string().default('').description('任务完成：自定义音效资产 id，留空使用默认提示音').volatile(),
  interruptedSound: z.string().default('').description('任务中断：自定义音效资产 id，留空使用默认提示音').volatile(),
  voice: z.boolean().default(false).description('语音朗读通知摘要（使用内置朗读的同一语音服务，按字符计费）').volatile(),
  waitingVoice: z.boolean().default(true).description('等待处理：朗读摘要').volatile(),
  completedVoice: z.boolean().default(true).description('任务完成：朗读摘要').volatile(),
  interruptedVoice: z.boolean().default(true).description('任务中断：朗读摘要').volatile(),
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
  const notificationSummaries = new Map()
  const soundStore = createSoundStore({ debug })
  const speechService = createSpeechService({
    getService: () => (typeof ctx.get === 'function' ? ctx.get('textToSpeech') : undefined),
    debug,
  })

  const referencedSoundIds = () => {
    const config = normalizeConfig(rawConfig)
    return Object.values(config.sounds).filter(Boolean)
  }

  const rememberSummary = (id, summary, kind, voice) => {
    notificationSummaries.delete(id)
    notificationSummaries.set(id, { summary, kind, voice: voice === true, at: Date.now() })
    while (notificationSummaries.size > 80) notificationSummaries.delete(notificationSummaries.keys().next().value)
  }

  const summaryFor = (id) => {
    const item = notificationSummaries.get(id)
    if (!item) return null
    if (Date.now() - item.at > SUMMARY_RETENTION_MS) {
      notificationSummaries.delete(id)
      return null
    }
    return item
  }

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
      const voiceForKind = config.voice === true && config.voiceKinds[record.kind] === true
      broadcast({
        type: 'notify',
        id: record.id,
        sessionId: record.sessionId,
        kind: record.kind,
        volume: Math.round(config.volume),
        popup: config.popup,
        timings: config.timings,
        sound: config.sounds[record.kind] || '',
        voice: voiceForKind,
        at: Date.now(),
      })
      debug(`notify ${record.kind} ${record.id} waiters=${waiters.size}`)
      if (!config.popup && !voiceForKind) return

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
        const summary = textField(result.summary)
        rememberSummary(record.id, summary, record.kind, voiceForKind)
        broadcast({
          type: 'notifyReady',
          id: record.id,
          sessionId: record.sessionId,
          kind: record.kind,
          summary,
          popup: config.popup,
          voice: voiceForKind,
          at: Date.now(),
        })
        debug(`notifyReady ${record.kind} ${record.id} fallback=${result.fallback}`)
      }).catch((error) => {
        if (pendingSummaries.get(record.id) !== task) return
        pendingSummaries.delete(record.id)
        const summary = summaryFallback(record.kind)
        rememberSummary(record.id, summary, record.kind, voiceForKind)
        broadcast({
          type: 'notifyReady',
          id: record.id,
          sessionId: record.sessionId,
          kind: record.kind,
          summary,
          popup: config.popup,
          voice: voiceForKind,
          at: Date.now(),
        })
        debug(`notifyReady fallback after unexpected error: ${String(error)}`)
      })
    } else if (record.type === 'resolveWaiting') {
      cancelPendingSummary(record.id)
      notificationSummaries.delete(record.id)
      speechService.cancel(record.id)
      broadcast({ type: 'resolveWaiting', id: record.id, sessionId: record.sessionId, at: Date.now() })
      debug(`resolveWaiting ${record.id} waiters=${waiters.size}`)
    }
  }

  const engine = createNotificationEngine({ emit: notifyEngine })

  const cleanupTimer = setInterval(() => {
    try {
      soundStore.cleanup(referencedSoundIds())
      speechService.cleanup()
      const cutoff = Date.now() - SUMMARY_RETENTION_MS
      for (const [id, item] of notificationSummaries) {
        if (cutoff > item.at) notificationSummaries.delete(id)
      }
    } catch (error) {
      debug('cleanup failed: ' + String(error))
    }
  }, 60 * 60 * 1000)
  cleanupTimer.unref?.()
  try {
    soundStore.cleanup(referencedSoundIds())
  } catch (error) {
    debug('sound cleanup failed: ' + String(error))
  }

  ctx.effect(() => () => {
    clearInterval(cleanupTimer)
    engine.dispose()
    for (const task of pendingSummaries.values()) task.controller.abort()
    pendingSummaries.clear()
    notificationSummaries.clear()
    speechService.dispose()
    sessionRefs.clear()
    for (const waiter of [...waiters]) {
      waiters.delete(waiter)
      clearTimeout(waiter.timer)
      try {
        response(waiter.res, { events: [], cursor: sequence })
      } catch {}
    }
  })

  const sendJson = (res, status, body) => {
    try {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(body))
    } catch {}
  }

  const readBody = (req, limit) => new Promise((resolve, reject) => {
    let size = 0
    let overflow = false
    const chunks = []
    req.on('data', (chunk) => {
      if (overflow) return
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      size += buffer.length
      if (size > limit) {
        overflow = true
        chunks.length = 0
        reject(Object.assign(new Error('Payload too large'), { code: 'too-large' }))
        return
      }
      chunks.push(buffer)
    })
    req.on('end', () => {
      if (!overflow) resolve(Buffer.concat(chunks))
    })
    req.on('error', (error) => {
      if (!overflow) reject(error)
    })
  })

  const handleAssets = async (req, res) => {
    let url
    try {
      url = new URL(req.url, 'http://dsh-notify.local')
    } catch {
      sendJson(res, 400, { error: 'bad-request' })
      return
    }
    const suffix = url.pathname.slice(ASSETS_ROUTE.length)
    if (req.method === 'GET') {
      if (!suffix || suffix === '/') {
        sendJson(res, 200, { assets: soundStore.list() })
        return
      }
      if (!suffix.startsWith('/')) {
        sendJson(res, 404, { error: 'not-found' })
        return
      }
      let id
      try { id = decodeURIComponent(suffix.slice(1)) } catch { sendJson(res, 400, { error: 'bad-id' }); return }
      const found = soundStore.get(id)
      if (!found) {
        sendJson(res, 404, { error: 'not-found' })
        return
      }
      try {
        res.writeHead(200, {
          'Content-Type': found.meta.mime,
          'Content-Length': String(found.data.length),
          'Cache-Control': 'no-store',
        })
        res.end(found.data)
      } catch {}
      return
    }
    if (req.method === 'POST') {
      if (suffix) {
        sendJson(res, 404, { error: 'not-found' })
        return
      }
      const name = url.searchParams.get('name') || ''
      if (!name) {
        sendJson(res, 400, { error: 'invalid-name' })
        return
      }
      const declared = Number(req.headers?.['content-length'])
      if (Number.isFinite(declared) && declared > MAX_ASSET_BYTES) {
        sendJson(res, 413, { error: 'too-large' })
        try { req.resume() } catch {}
        return
      }
      let body
      try {
        body = await readBody(req, MAX_ASSET_BYTES)
      } catch (error) {
        if (error?.code === 'too-large') {
          sendJson(res, 413, { error: 'too-large' })
          try { req.resume() } catch {}
          return
        }
        sendJson(res, 400, { error: 'bad-request' })
        return
      }
      try {
        sendJson(res, 200, soundStore.save(body, name))
      } catch (error) {
        if (error instanceof AssetError) {
          sendJson(res, error.code === 'too-large' ? 413 : 400, { error: error.code })
        } else {
          debug('asset save failed: ' + String(error))
          sendJson(res, 500, { error: 'storage-error' })
        }
      }
      return
    }
    if (req.method === 'DELETE') {
      if (!suffix || !suffix.startsWith('/')) {
        sendJson(res, 404, { error: 'not-found' })
        return
      }
      let id
      try { id = decodeURIComponent(suffix.slice(1)) } catch { sendJson(res, 400, { error: 'bad-id' }); return }
      if (!soundStore.remove(id)) {
        sendJson(res, 404, { error: 'not-found' })
        return
      }
      sendJson(res, 200, { ok: true })
      return
    }
    res.writeHead(405, { Allow: 'GET, POST, DELETE' })
    res.end()
  }

  const handleSpeechStatus = (req, res) => {
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' })
      res.end()
      return
    }
    sendJson(res, 200, speechService.readStatus())
  }

  const handleIcon = (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' })
      res.end()
      return
    }
    if (!notificationIcon) {
      res.writeHead(404)
      res.end()
      return
    }
    try {
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Content-Length': String(notificationIcon.length),
        'Cache-Control': 'public, max-age=86400',
      })
      res.end(req.method === 'HEAD' ? undefined : notificationIcon)
    } catch {}
  }

  const handleSpeech = async (req, res) => {
    if (req.method !== 'POST') {
      res.writeHead(405, { Allow: 'POST' })
      res.end()
      return
    }
    let body
    try {
      body = await readBody(req, 4096)
    } catch (error) {
      sendJson(res, error?.code === 'too-large' ? 413 : 400, { error: error?.code || 'bad-request' })
      return
    }
    let payload
    try { payload = JSON.parse(body.toString('utf8') || 'null') } catch { sendJson(res, 400, { error: 'bad-request' }); return }
    let key
    let text
    if (payload && typeof payload.test === 'string') {
      const testText = Object.prototype.hasOwnProperty.call(SPEECH_TEST_SENTENCES, payload.test)
        ? SPEECH_TEST_SENTENCES[payload.test]
        : undefined
      if (!testText) {
        sendJson(res, 400, { error: 'bad-request' })
        return
      }
      key = `test:${payload.test}`
      text = testText
    } else if (payload && typeof payload.id === 'string' && payload.id.length > 0 && payload.id.length <= 160) {
      const item = summaryFor(payload.id)
      if (!item) {
        sendJson(res, 404, { error: 'notification-not-found' })
        return
      }
      if (!item.voice) {
        sendJson(res, 403, { error: 'voice-disabled' })
        return
      }
      key = payload.id
      text = item.summary
    } else {
      sendJson(res, 400, { error: 'bad-request' })
      return
    }
    try {
      const wav = await speechService.getAudio(key, text)
      if (res.writableEnded) return
      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Content-Length': String(wav.length),
        'Cache-Control': 'no-store',
      })
      res.end(wav)
    } catch (error) {
      const code = getSpeechErrorCode(error)
      debug(`speech failed key=${key} code=${code}`)
      if (!res.writableEnded) sendJson(res, 503, { error: code })
    }
  }

  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => {
      const disposers = [
        webCtx.webServer.register({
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
        }),
        webCtx.webServer.register({ kind: 'prefix', path: ASSETS_ROUTE, handler: handleAssets }),
        webCtx.webServer.register({ kind: 'exact', path: SPEECH_STATUS_ROUTE, handler: handleSpeechStatus }),
        webCtx.webServer.register({ kind: 'exact', path: SPEECH_ROUTE, handler: handleSpeech }),
        webCtx.webServer.register({ kind: 'exact', path: ICON_ROUTE, handler: handleIcon }),
      ]
      return () => {
        for (const dispose of disposers) {
          try { dispose?.() } catch {}
        }
      }
    })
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
