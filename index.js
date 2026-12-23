import { spawn } from 'node:child_process'
import { appendFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import z from '@deepseek-ai/schemastery'
import { createNotificationEngine } from './lib/engine.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const ENTRY_ID = 'dsh-notify'
const HELPER_FILE = join(HERE, 'helper', 'dsh-notify-helper.exe')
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

function normalizeConfig(raw) {
  const input = raw && typeof raw === 'object' ? raw : {}
  const volume = Number(readValue(input.volume))
  return {
    enabled: readValue(input.enabled) !== false,
    volume: Number.isFinite(volume) ? Math.min(100, Math.max(0, volume)) : 80,
  }
}

function textField(value) {
  if (value === null || value === undefined) return ''
  return typeof value === 'string' ? value : String(value)
}

export const Config = z.object({
  enabled: z.boolean().default(true).description('启用提醒（三种提示音与后台提示卡）').volatile(),
  volume: z.number().min(0).max(100).step(5).default(80).description('提示音音量，0 为静音').volatile(),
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

  let child
  let restartTimer = null
  let disposed = false

  const sendLine = (line) => {
    try {
      if (child && !child.killed && child.stdin && !child.stdin.destroyed) {
        child.stdin.write(line + '\n')
      }
    } catch (error) {
      debug('helper write failed: ' + String(error))
    }
  }

  const notifyEngine = (record) => {
    if (!record) return
    if (record.type === 'notify') {
      const config = normalizeConfig(rawConfig)
      if (!config.enabled) return
      const summary = textField(record.summary).replace(/[\t\r\n]+/g, ' ').slice(0, 140)
      const encoded = Buffer.from(summary, 'utf8').toString('base64')
      sendLine(`notify\t${record.id}\t${record.kind}\t${encoded}\t${record.sessionId}\t${Math.round(config.volume)}`)
      debug(`notify ${record.kind} ${record.id} volume=${Math.round(config.volume)}`)
    } else if (record.type === 'resolveWaiting') {
      sendLine(`resolve\t${record.id}`)
      debug(`resolveWaiting ${record.id}`)
    }
  }

  const engine = createNotificationEngine({ emit: notifyEngine })

  const startHelper = () => {
    if (disposed || child) return
    if (!existsSync(HELPER_FILE)) {
      debug('helper missing: ' + HELPER_FILE)
      return
    }
    try {
      child = spawn(HELPER_FILE, ['--dsh-exe', process.execPath], {
        stdio: ['pipe', 'ignore', 'pipe'],
        windowsHide: true,
      })
      debug('helper started pid=' + child.pid + ' dshExe=' + process.execPath)
      child.stderr?.on('data', (chunk) => {
        const text = String(chunk).trim()
        if (text) debug('helper stderr: ' + text.slice(0, 500))
      })
      child.on('error', (error) => {
        debug('helper error: ' + String(error))
      })
      child.on('exit', (code) => {
        debug('helper exit code=' + code)
        child = undefined
        if (!disposed) {
          restartTimer = setTimeout(() => {
            restartTimer = null
            startHelper()
          }, 1500)
          if (typeof restartTimer.unref === 'function') restartTimer.unref()
        }
      })
    } catch (error) {
      debug('helper spawn failed: ' + String(error))
      child = undefined
    }
  }

  ctx.effect(() => {
    startHelper()
    return () => {
      disposed = true
      if (restartTimer !== null) clearTimeout(restartTimer)
      engine.dispose()
      const current = child
      child = undefined
      if (current) {
        try { current.stdin.end('quit\n') } catch {}
        setTimeout(() => {
          try { if (!current.killed) current.kill() } catch {}
        }, 500).unref?.()
      }
    }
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

  ctx.on('session/event', (session, event) => engine.sessionEvent(session, event))
  ctx.on('agent/status', (payload) => engine.agentStatus(payload))
  ctx.on('agent/error', (payload) => engine.agentError(payload))

  ctx.on('tools/pre-execute', async (exec, next) => {
    const decision = await next()
    try {
      const kind = typeof decision === 'string' ? decision : decision?.kind
      if (kind === 'ask') {
        const sessionId = sessionIdOfTool(exec)
        engine.approvalRequested(sessionId, toolNameOf(exec))
      }
    } catch (error) {
      debug('pre-execute observe failed: ' + String(error))
    }
    return decision
  })

  // The question tool itself is allowed to block; every other tool starting
  // execution means the user has answered its approval request.
  ctx.on('tools/execute', async (exec, next) => {
    try {
      const sessionId = sessionIdOfTool(exec)
      const name = toolNameOf(exec)
      if (name !== 'ask_user_question') engine.toolActivity(sessionId, name)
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
