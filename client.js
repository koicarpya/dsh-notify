/* DSH Notify: system notifications, three sound patterns and settings. */
window.__ModuleLoader__.load({
  id: '@koicarpya/dsh-notify',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const BUNDLE_NAME = '@koicarpya/dsh-notify'
    const ENTRY_ID = 'dsh-notify'
    const EVENT_PATH = '__dsh-notify/events'
    const zh = String(navigator.language || '').toLowerCase().startsWith('zh')

    const STR = zh ? {
      waiting: '等待处理',
      completed: '任务完成',
      interrupted: '任务中断',
      popup: '系统通知',
      popupHint: '关闭后只保留提示音。',
      notificationsAllowed: '系统通知权限：已允许',
      notificationsPrompt: '系统通知权限：未授权',
      notificationsDenied: '系统通知权限：已拒绝',
      notificationsUnavailable: '系统通知：不可用',
      enableNotifications: '启用系统通知',
      notificationsPromptHint: '点击「启用系统通知」后，浏览器才会弹出通知。',
      notificationsDeniedHint: '请在浏览器的站点设置中重新允许本页面的通知权限。',
      notificationsInsecureHint: '当前页面无法使用系统通知：请通过 HTTPS 或 localhost 访问。',
      notificationsUnsupportedHint: '当前浏览器不支持系统通知，将只保留提示音。',
      colSound: '音效',
      sound: '音效',
      soundDefault: '默认音效',
      soundChange: '更换音效',
      soundReset: '恢复默认',
      soundAudition: '试听',
      soundUploadFailed: '音效上传失败，请重试。',
      soundTooLarge: '文件超过 2 MiB 限制。',
      soundTooLong: '音频超过 10 秒限制。',
      soundUnsupported: '仅支持 MP3、WAV 音频文件。',
      soundInvalid: '无法解码该音频文件。',
      soundMissing: '自定义音效不可用，已回退默认音效。',
      soundHelp: '支持 MP3 / WAV，≤ 2 MiB，≤ 10 秒；保存后生效。',
      soundCurrent: '当前：',
      voiceTitle: '语音朗读',
      voiceMaster: '朗读通知摘要',
      voiceMasterHint: '使用内置朗读的同一语音服务，按提交字符计费；摘要会发送到 DeepSeek 语音合成服务，并在浏览器所在设备播放。',
      voiceKindToggle: '朗读摘要',
      voiceStatusLoading: '语音服务状态：读取中…',
      voiceAvailable: '语音服务：可用（音色 {voice}{rate}）',
      voiceSignIn: '语音服务：需要登录 DeepSeek 账号或 API Key',
      voiceServiceOff: '语音服务：未启用内置「语音朗读」或服务不可用',
      voiceRateLimited: '语音服务：请求过于频繁，请稍后再试',
      voiceQuota: '语音服务：额度不足',
      voiceFailed: '语音服务不可用：{reason}',
      voiceTest: '试听语音',
      voiceTesting: '正在合成试听语音…',
      voiceTestUnavailable: '当前无法试听语音。',
      voiceTestFailed: '语音试听失败：{reason}',
      volume: '音量',
      timing: '提醒节奏',
      colState: '状态',
      colInterval: '重复间隔（秒）',
      colRate: '组内次数（次/秒）',
      colExtra: '额外组数（组）',
      colTest: '测试',
      play: '测试',
      stop: '停止',
      test_waiting: '测试提醒：任务正在等待你处理。',
      test_completed: '测试提醒：任务已经完成。',
      test_interrupted: '测试提醒：任务被中断了。',
      loading: '正在读取设置…',
      unavailable: '设置当前不可用，请关闭页面后重试。',
      readOnly: '当前设置为只读，无法修改。',
      save: '保存',
      saving: '保存中…',
      saved: '已保存',
      unsaved: '有未保存的更改',
      saveFailed: '保存失败，请重试。',
      rangeError: '请输入 {min}–{max} 的整数。',
    } : {
      waiting: 'Waiting for you',
      completed: 'Task completed',
      interrupted: 'Task interrupted',
      popup: 'System notifications',
      popupHint: 'Turn off to keep sound only.',
      notificationsAllowed: 'System notifications: allowed',
      notificationsPrompt: 'System notifications: not granted',
      notificationsDenied: 'System notifications: denied',
      notificationsUnavailable: 'System notifications: unavailable',
      enableNotifications: 'Enable system notifications',
      notificationsPromptHint: 'Click "Enable system notifications" to allow browser notifications.',
      notificationsDeniedHint: 'Allow notifications for this site again in the browser site settings.',
      notificationsInsecureHint: 'System notifications are unavailable on this page: open it via HTTPS or localhost.',
      notificationsUnsupportedHint: 'This browser does not support system notifications. Sound will still play.',
      colSound: 'Sound',
      sound: 'Sound',
      soundDefault: 'Default sound',
      soundChange: 'Change sound',
      soundReset: 'Restore default',
      soundAudition: 'Preview',
      soundUploadFailed: 'Sound upload failed. Try again.',
      soundTooLarge: 'The file exceeds the 2 MiB limit.',
      soundTooLong: 'The audio exceeds the 10 second limit.',
      soundUnsupported: 'Only MP3 and WAV audio files are supported.',
      soundInvalid: 'The audio file could not be decoded.',
      soundMissing: 'The custom sound is unavailable; the default sound is used.',
      soundHelp: 'MP3 / WAV, up to 2 MiB and 10 seconds; saved settings take effect after Save.',
      soundCurrent: 'Current: ',
      voiceTitle: 'Voice reading',
      voiceMaster: 'Read notification summaries aloud',
      voiceMasterHint: 'Uses the same voice service as built-in read-aloud and is billed per submitted character; summaries are sent to DeepSeek speech synthesis and played on the browser device.',
      voiceKindToggle: 'Read summary',
      voiceStatusLoading: 'Voice service status: loading…',
      voiceAvailable: 'Voice service: available (voice {voice}{rate})',
      voiceSignIn: 'Voice service: sign in to a DeepSeek account or configure an API Key',
      voiceServiceOff: 'Voice service: built-in read-aloud is not enabled or the service is unavailable',
      voiceRateLimited: 'Voice service: rate limited; try again later',
      voiceQuota: 'Voice service: quota exceeded',
      voiceFailed: 'Voice service unavailable: {reason}',
      voiceTest: 'Preview voice',
      voiceTesting: 'Synthesizing preview…',
      voiceTestUnavailable: 'Voice preview is unavailable.',
      voiceTestFailed: 'Voice preview failed: {reason}',
      volume: 'Volume',
      timing: 'Reminder rhythm',
      colState: 'State',
      colInterval: 'Repeat interval (s)',
      colRate: 'Times per second',
      colExtra: 'Extra groups',
      colTest: 'Test',
      play: 'Test',
      stop: 'Stop',
      test_waiting: 'Test reminder: the task is waiting for you.',
      test_completed: 'Test reminder: the task is complete.',
      test_interrupted: 'Test reminder: the task was interrupted.',
      loading: 'Loading settings…',
      unavailable: 'Settings are unavailable. Close this page and try again.',
      readOnly: 'These settings are read-only.',
      save: 'Save',
      saving: 'Saving…',
      saved: 'Saved',
      unsaved: 'Unsaved changes',
      saveFailed: 'Save failed. Try again.',
      rangeError: 'Enter a whole number from {min} to {max}.',
    }

    // Resolve client routes against the page base so reverse-proxy subpath
    // deployments (for example https://host/ui/) keep working. Desktop pages
    // use dsh-app://app/ and resolve to the same origin-root host route.
    function apiUrl(path, params) {
      const url = new URL(path, document.baseURI)
      if (params && typeof params === 'object') {
        for (const [key, value] of Object.entries(params)) {
          if (value !== null && value !== undefined) url.searchParams.set(key, String(value))
        }
      }
      return url.href
    }

    function eventUrl(cursor) {
      return apiUrl(EVENT_PATH, cursor !== null && cursor !== undefined ? { after: cursor } : null)
    }

    const ASSETS_PATH = '__dsh-notify/assets'
    const SPEECH_PATH = '__dsh-notify/speech'
    const SPEECH_STATUS_PATH = '__dsh-notify/speech/status'
    const MAX_ASSET_BYTES = 2 * 1024 * 1024
    const MAX_ASSET_DURATION_SECONDS = 10
    const SPEECH_WAIT_MS = 8000
    const PRIMARY_LOCK = 'dsh-notify-primary'

    async function fetchAssets() {
      const res = await fetch(apiUrl(ASSETS_PATH), { cache: 'no-store' })
      if (!res.ok) throw new Error('assets-unavailable')
      const body = await res.json()
      return Array.isArray(body?.assets) ? body.assets : []
    }

    async function uploadAssetFile(file) {
      const bytes = await file.arrayBuffer()
      const res = await fetch(apiUrl(ASSETS_PATH, { name: file.name }), {
        method: 'POST',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: bytes,
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        const error = new Error(body?.error || 'upload-failed')
        error.code = body?.error || 'upload-failed'
        throw error
      }
      return body
    }

    async function fetchSpeechAudio(payload) {
      const res = await fetch(apiUrl(SPEECH_PATH), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        cache: 'no-store',
      })
      if (!res.ok) throw new Error('speech-request-failed')
      return res.arrayBuffer()
    }

    function decodeAudioBuffer(ctx, data) {
      return new Promise((resolve, reject) => {
        let settled = false
        const done = (value) => { if (!settled) { settled = true; resolve(value) } }
        const fail = (error) => { if (!settled) { settled = true; reject(error) } }
        try {
          const maybe = ctx.decodeAudioData(data, done, fail)
          if (maybe && typeof maybe.then === 'function') maybe.then(done, fail)
        } catch (error) {
          fail(error)
        }
      })
    }

    const assetIssueMap = new Map()
    const assetIssueListeners = new Set()

    function reportAssetIssue(id, message) {
      if (!id) return
      if (assetIssueMap.get(id) === message) return
      assetIssueMap.set(id, message)
      for (const listener of [...assetIssueListeners]) {
        try { listener() } catch {}
      }
    }

    function clearAssetIssue(id) {
      if (!id || !assetIssueMap.delete(id)) return
      for (const listener of [...assetIssueListeners]) {
        try { listener() } catch {}
      }
    }

    function subscribeAssetIssues(listener) {
      assetIssueListeners.add(listener)
      return () => assetIssueListeners.delete(listener)
    }

    function createTabLeader() {
      let disposed = false
      let primary = false
      let releaseLock = null
      let abort = null
      let timer = null
      const tabId = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
      const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
      if (locks && typeof locks.request === 'function') {
        abort = typeof AbortController === 'function' ? new AbortController() : null
        try {
          const request = locks.request(PRIMARY_LOCK, abort ? { signal: abort.signal } : {}, () => {
            if (disposed) return undefined
            primary = true
            return new Promise((resolve) => { releaseLock = resolve })
          })
          if (request && typeof request.catch === 'function') request.catch(() => {})
        } catch {}
      } else {
        let storage = null
        try { storage = window.localStorage } catch {}
        if (storage && typeof storage.getItem === 'function') {
          const key = 'dsh-notify-primary-tab'
          const leaseMs = 6000
          const check = () => {
            if (disposed) return
            const now = Date.now()
            let lease = null
            try { lease = JSON.parse(storage.getItem(key) || 'null') } catch {}
            if (!lease || typeof lease !== 'object' || lease.owner === tabId || !(lease.expires > now)) {
              try { storage.setItem(key, JSON.stringify({ owner: tabId, expires: now + leaseMs })) } catch {}
              primary = true
            } else {
              primary = false
            }
          }
          check()
          timer = setInterval(check, 2000)
          timer.unref?.()
        } else {
          primary = true
        }
      }
      return {
        isPrimary: () => primary,
        dispose() {
          disposed = true
          primary = false
          if (timer) clearInterval(timer)
          if (abort) { try { abort.abort() } catch {} }
          try { releaseLock?.() } catch {}
        },
      }
    }

    function notificationTitle(kind) {
      return STR[kind] || 'DSH Notify'
    }

    function openNotificationSession(message, uiWorkspace) {
      if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') return false
      if (typeof message?.sessionId !== 'string' || !message.sessionId) return false
      try {
        uiWorkspace.openSession(message.sessionId)
        return true
      } catch {
        return false
      }
    }

    function readNotificationState() {
      if (typeof window !== 'undefined' && window.isSecureContext === false) {
        return { status: 'insecure', permission: 'default' }
      }
      if (typeof Notification === 'undefined' || typeof Notification.requestPermission !== 'function') {
        return { status: 'unsupported', permission: 'default' }
      }
      const permission = Notification.permission
      if (permission === 'granted') return { status: 'granted', permission }
      if (permission === 'denied') return { status: 'denied', permission }
      return { status: 'prompt', permission: 'default' }
    }

    const notificationStateListeners = new Set()

    function broadcastNotificationState() {
      const next = readNotificationState()
      for (const listener of [...notificationStateListeners]) {
        try { listener(next) } catch {}
      }
      return next
    }

    function subscribeNotificationState(listener) {
      notificationStateListeners.add(listener)
      return () => notificationStateListeners.delete(listener)
    }

    // requestPermission must run synchronously inside a click gesture; callers
    // invoke this helper directly from their click handler.
    function requestNotificationPermission() {
      if (typeof Notification === 'undefined' || typeof Notification.requestPermission !== 'function') {
        return Promise.resolve(broadcastNotificationState())
      }
      let pending
      try {
        pending = Notification.requestPermission()
      } catch {
        return Promise.resolve(broadcastNotificationState())
      }
      return Promise.resolve(pending).then(
        () => broadcastNotificationState(),
        () => broadcastNotificationState(),
      )
    }

    const TIMING_SPEC = {
      waitInterval: { min: 1, max: 60, step: 1, fallback: 3 },
      waitRate: { min: 1, max: 10, step: 1, fallback: 1 },
      waitExtraGroups: { min: 0, max: 20, step: 1, fallback: 2 },
      doneInterval: { min: 1, max: 60, step: 1, fallback: 3 },
      doneRate: { min: 1, max: 10, step: 1, fallback: 1 },
      doneExtraGroups: { min: 0, max: 20, step: 1, fallback: 0 },
      interruptedInterval: { min: 1, max: 60, step: 1, fallback: 2 },
      interruptedRate: { min: 1, max: 10, step: 1, fallback: 3 },
      interruptedExtraGroups: { min: 0, max: 20, step: 1, fallback: 2 },
    }
    const TIMING_KEYS = Object.keys(TIMING_SPEC)
    const DEFAULT_TIMINGS = Object.fromEntries(TIMING_KEYS.map((key) => [key, TIMING_SPEC[key].fallback]))
    const RHYTHM_ROWS = [
      { kind: 'waiting', intervalKey: 'waitInterval', rateKey: 'waitRate', extraKey: 'waitExtraGroups', soundKey: 'waitingSound', voiceKey: 'waitingVoice' },
      { kind: 'completed', intervalKey: 'doneInterval', rateKey: 'doneRate', extraKey: 'doneExtraGroups', soundKey: 'completedSound', voiceKey: 'completedVoice' },
      { kind: 'interrupted', intervalKey: 'interruptedInterval', rateKey: 'interruptedRate', extraKey: 'interruptedExtraGroups', soundKey: 'interruptedSound', voiceKey: 'interruptedVoice' },
    ]
    const FIELD_COLUMN = {
      waitInterval: 'colInterval', waitRate: 'colRate', waitExtraGroups: 'colExtra',
      doneInterval: 'colInterval', doneRate: 'colRate', doneExtraGroups: 'colExtra',
      interruptedInterval: 'colInterval', interruptedRate: 'colRate', interruptedExtraGroups: 'colExtra',
    }
    const STYLES = `
      .dsh-notify-button {
        appearance: none; display: inline-flex; align-items: center; justify-content: center;
        height: 32px; padding: 0 12px; box-sizing: border-box; white-space: nowrap; cursor: pointer;
        font: inherit; font-size: 13px; color: var(--dsw-alias-label-primary);
        background: var(--dsw-alias-bg-layer-3); border: 0.5px solid var(--dsw-alias-border-l4);
        border-radius: var(--dsw-radius-md, 8px); transition: background 120ms ease;
      }
      .dsh-notify-button:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
      .dsh-notify-button:focus-visible {
        outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
        outline-offset: 1px;
      }
      .dsh-notify-button:disabled { opacity: 0.4; cursor: default; }
      .dsh-notify-save { background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-layer-3); border-color: transparent; }
      .dsh-notify-save:hover:not(:disabled) { background: var(--dsw-alias-label-primary); opacity: 0.86; }
      .dsh-notify-input {
        width: 100%; max-width: 104px; height: 34px; min-width: 0; box-sizing: border-box;
        padding: 0 10px; font: inherit; font-size: 13px; color: var(--dsw-alias-label-primary);
        background: var(--dsw-alias-bg-layer-3); border: 0.5px solid var(--dsw-alias-border-l4);
        border-radius: var(--dsw-radius-md, 8px); font-variant-numeric: tabular-nums;
        transition: border-color 120ms ease;
      }
      .dsh-notify-input:hover:not(:disabled) { border-color: var(--dsw-alias-border-l3); }
      .dsh-notify-input:focus-visible {
        outline: none; border-color: var(--dsw-alias-state-business-primary);
        box-shadow: 0 0 0 1px var(--dsw-alias-state-business-primary);
      }
      .dsh-notify-input:disabled { color: var(--dsw-alias-label-tertiary); opacity: 0.6; cursor: default; }
      .dsh-notify-input[aria-invalid="true"] { border-color: var(--dsw-alias-state-error-primary); }
      .dsh-notify-range { flex: 1; min-width: 0; max-width: 320px; margin: 0; accent-color: var(--dsw-alias-brand-primary); }
      .dsh-notify-range:focus-visible {
        outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
        outline-offset: 3px; border-radius: 4px;
      }
      .dsh-notify-range:disabled { opacity: 0.5; cursor: default; }
      .dsh-notify-switch {
        box-sizing: border-box; position: relative; flex: 0 0 auto; width: 36px; height: 20px;
        padding: 2px; border: 0; border-radius: 999px; background: var(--dsw-alias-border-l3); cursor: pointer;
      }
      .dsh-notify-switch[aria-checked="true"] { background: var(--dsw-alias-brand-primary); }
      .dsh-notify-switch:disabled { cursor: default; opacity: 0.5; }
      .dsh-notify-switch:focus-visible {
        outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
        outline-offset: 2px;
      }
      .dsh-notify-switch-thumb {
        display: block; width: 16px; height: 16px; border-radius: 50%;
        background: var(--dsw-alias-label-primary-foreground); transition: transform 120ms ease;
      }
      .dsh-notify-switch[aria-checked="false"] .dsh-notify-switch-thumb { background: var(--dsw-alias-switch-thumb); }
      .dsh-notify-switch[aria-checked="true"] .dsh-notify-switch-thumb { transform: translateX(16px); }
      .dsh-notify-rhythm { container-type: inline-size; display: flex; flex-direction: column; }
      .dsh-notify-rhythm-head, .dsh-notify-rhythm-row {
        display: grid; grid-template-columns: minmax(76px, 0.9fr) repeat(3, minmax(0, 1fr)) auto auto;
        column-gap: 12px; align-items: center;
      }
      .dsh-notify-rhythm-head { align-items: end; padding: 8px 0 6px; }
      .dsh-notify-rhythm-head > span {
        font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary);
      }
      .dsh-notify-rhythm-row {
        row-gap: 4px; padding: 12px 0 10px; border-top: 0.5px solid var(--dsw-alias-border-l2);
      }
      .dsh-notify-rhythm-state {
        font-size: 13px; font-weight: 500; line-height: 20px; color: var(--dsw-alias-label-primary);
      }
      .dsh-notify-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
      .dsh-notify-field-label { display: none; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
      .dsh-notify-rhythm-summary {
        grid-column: 1 / -1; margin-top: 2px; font-size: 12px; line-height: 18px;
        color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere;
      }
      .dsh-notify-rhythm-summary[data-error="true"] { color: var(--dsw-alias-state-error-primary); }
      .dsh-notify-rhythm-sound { justify-self: start; }
      .dsh-notify-rhythm-test { justify-self: start; }
      .dsh-notify-rhythm-panel { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 6px; padding: 8px 0 2px; }
      .dsh-notify-sound-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .dsh-notify-sound-current { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
      .dsh-notify-sound-help { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
      .dsh-notify-sound-message { font-size: 12px; line-height: 18px; color: var(--dsw-alias-state-error-primary); }
      .dsh-notify-sound-upload { position: relative; overflow: hidden; }
      .dsh-notify-permission { display: flex; flex-direction: column; gap: 4px; padding: 8px 0 12px; }
      .dsh-notify-permission-line { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
      .dsh-notify-permission-status { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
      .dsh-notify-permission-hint { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
      .dsh-notify-voice-status { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); padding: 4px 0 8px; }
      .dsh-notify-voice-kinds { display: flex; gap: 16px; flex-wrap: wrap; padding: 4px 0 10px; }
      .dsh-notify-voice-kind { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
      .dsh-notify-voice-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 4px 0 8px; }
      .dsh-notify-voice-message { font-size: 12px; line-height: 18px; color: var(--dsw-alias-state-error-primary); }
      @container (max-width: 560px) {
        .dsh-notify-rhythm-head { display: none; }
        .dsh-notify-rhythm-row { grid-template-columns: repeat(3, minmax(0, 1fr)) auto; row-gap: 8px; padding: 14px 0 12px; }
        .dsh-notify-rhythm-state { grid-column: 1 / -2; grid-row: 1; }
        .dsh-notify-rhythm-test { grid-column: -2 / -1; grid-row: 1; justify-self: end; }
        .dsh-notify-field-label { display: block; }
        .dsh-notify-input { max-width: none; }
        .dsh-notify-rhythm-summary { grid-column: 1 / -1; grid-row: 3; }
        .dsh-notify-rhythm-sound { grid-column: 1 / -1; grid-row: 4; justify-self: start; }
        .dsh-notify-rhythm-panel { grid-column: 1 / -1; grid-row: 5; }
      }
      @media (prefers-reduced-motion: reduce) {
        .dsh-notify-button, .dsh-notify-input, .dsh-notify-switch-thumb { transition: none; }
      }
    `

    function readTimings(source) {
      const input = source && typeof source === 'object' ? source : {}
      const result = {}
      for (const key of TIMING_KEYS) {
        const spec = TIMING_SPEC[key]
        const raw = input[key]
        let number = raw === '' || raw === null || raw === undefined ? Number.NaN : Number(raw)
        if (!Number.isFinite(number)) number = DEFAULT_TIMINGS[key]
        number = Math.min(spec.max, Math.max(spec.min, number))
        result[key] = Math.round(number)
      }
      return result
    }

    function timingErrors(drafts, values) {
      const errors = {}
      for (const key of TIMING_KEYS) {
        const raw = drafts[key]
        const number = Number(raw)
        const spec = TIMING_SPEC[key]
        if (raw === '' || raw === null || raw === undefined
          || !Number.isFinite(number) || !Number.isInteger(number)
          || number < spec.min || number > spec.max) {
          errors[key] = true
        }
      }
      return errors
    }

    function timingErrorText(row, errors) {
      const key = [row.intervalKey, row.rateKey, row.extraKey].find((field) => errors[field])
      if (!key) return ''
      const spec = TIMING_SPEC[key]
      const message = STR.rangeError.replace('{min}', String(spec.min)).replace('{max}', String(spec.max))
      const label = STR[FIELD_COLUMN[key]]
      return zh ? `${label}：${message}` : `${label}: ${message}`
    }

    function rhythmSummary(row, timings) {
      const groups = timings[row.extraKey] + 1
      const starts = Array.from({ length: groups }, (_, index) => index * timings[row.intervalKey])
      const rate = timings[row.rateKey]
      if (zh) {
        return `第 ${starts.join('、')} 秒开始一组 · 每组响 ${rate} 次 · 共 ${groups} 组`
      }
      const startText = starts.map((seconds) => `${seconds}s`).join(', ')
      return `Groups start at ${startText} · ${rate} ${rate === 1 ? 'play' : 'plays'} per group · ${groups} ${groups === 1 ? 'group' : 'groups'} total`
    }

    // ---------------------------------------------------------------------
    // Sound: three deliberately different timbres, all generated in the page.
    // Every state uses the same repeat rule: play its one-shot cue at a
    // per-second rate inside one-second groups, then repeat the groups.
    // ---------------------------------------------------------------------
    // The calibrated master gain is now 9 (+6 dB over the previous 4.5).
    // A memoryless soft limiter catches the resulting peaks and overlapping
    // cues without the compressor's transient overshoot or level pumping.
    const OUTPUT_GAIN = 9
    const OUTPUT_CEILING = 0.95
    const LIMITER_CURVE_POINTS = 4097
    const VOLUME_RANGE_DB = 25

    // Map the 0-100 control to a 25 dB range below the maximum. Zero remains
    // true silence; every 5% step above it changes the requested gain by 1.25 dB.
    function volumeGain(volume) {
      const percent = Math.max(0, Math.min(100, Number(volume) || 0))
      if (!(percent > 0)) return 0
      const relativeDb = -VOLUME_RANGE_DB * (100 - percent) / 100
      return 10 ** (relativeDb / 20)
    }
    let audioCtx = null
    let audioOutput = null
    let currentJob = null
    const soundQueue = []
    let previewNodes = []
    let previewKind = null
    let previewGeneration = 0
    const previewListeners = new Set()
    let runEffectTest = null

    function createAudioOutput(ctx) {
      const input = ctx.createGain()
      input.gain.value = OUTPUT_GAIN
      const limiter = ctx.createWaveShaper()
      const curve = new Float32Array(LIMITER_CURVE_POINTS)
      const normalization = Math.tanh(1)
      for (let index = 0; index < curve.length; index += 1) {
        const x = (index / (curve.length - 1)) * 2 - 1
        curve[index] = OUTPUT_CEILING * Math.tanh(x) / normalization
      }
      limiter.curve = curve
      limiter.oversample = 'none'
      input.connect(limiter)
      limiter.connect(ctx.destination)
      return { input, limiter }
    }

    function ensureAudio() {
      const AudioCtor = window.AudioContext || window.webkitAudioContext
      if (!AudioCtor) return null
      try {
        if (!audioCtx) {
          const next = new AudioCtor()
          audioOutput = createAudioOutput(next)
          audioCtx = next
        }
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {})
        return audioCtx
      } catch {
        return null
      }
    }

    function pushTone(ctx, nodes, when, frequency, duration, type, peak, endFrequency, destination) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(frequency, when)
      if (endFrequency) osc.frequency.exponentialRampToValueAtTime(endFrequency, when + duration)
      gain.gain.setValueAtTime(0.0001, when)
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak), when + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration)
      osc.connect(gain)
      gain.connect(destination || ctx.destination)
      osc.start(when)
      osc.stop(when + duration + 0.03)
      osc.dshNotifyEnd = when + duration + 0.03
      nodes.push(osc)
    }

    const COMPLETED_MELODY = [
      [0, 523.25, 0.16],
      [0.12, 659.25, 0.16],
      [0.24, 783.99, 0.16],
      [0.36, 1046.5, 0.5],
    ]

    // One complete, single-shot cue for the state. Repeating it is handled
    // only by the shared group scheduler below.
    function addOneShot(ctx, nodes, kind, volume, at, destination) {
      if (kind === 'waiting') {
        pushTone(ctx, nodes, at, 1046.5, 0.2, 'sine', 0.11 * volume, undefined, destination)
        pushTone(ctx, nodes, at + 0.17, 783.99, 0.38, 'sine', 0.1 * volume, undefined, destination)
      } else if (kind === 'completed') {
        for (const [offset, frequency, duration] of COMPLETED_MELODY) {
          pushTone(ctx, nodes, at + offset, frequency, duration, 'triangle', 0.13 * volume, undefined, destination)
        }
      } else if (kind === 'interrupted') {
        pushTone(ctx, nodes, at, 196, 0.17, 'sawtooth', 0.19 * volume, 150, destination)
      }
    }

    function addAssetCue(ctx, nodes, buffer, when, volume, destination) {
      const source = ctx.createBufferSource()
      source.buffer = buffer
      const gain = ctx.createGain()
      gain.gain.value = volume
      source.connect(gain)
      gain.connect(destination || ctx.destination)
      source.start(when)
      source.dshNotifyEnd = when + Math.max(0, Number(buffer.duration) || 0)
      nodes.push(source)
    }

    function addGroup(ctx, nodes, kind, volume, start, rate, destination, assetBuffer) {
      for (let n = 0; n < rate; n += 1) {
        const at = start + n / rate
        if (assetBuffer) addAssetCue(ctx, nodes, assetBuffer, at, volume, destination)
        else addOneShot(ctx, nodes, kind, volume, at, destination)
      }
    }

    function addPattern(ctx, nodes, kind, volume, start, timings, destination, assetBuffer) {
      const v = volumeGain(volume)
      if (!(v > 0)) return
      const row = RHYTHM_ROWS.find((entry) => entry.kind === kind)
      if (!row) return
      const t = readTimings(timings)
      const rate = t[row.rateKey]
      const groups = t[row.extraKey] + 1
      for (let group = 0; group < groups; group += 1) {
        addGroup(ctx, nodes, kind, v, start + group * t[row.intervalKey], rate, destination, assetBuffer)
      }
    }

    let assetBufferCache = new WeakMap()
    let previewSettle = null
    const speechEntries = new Map()

    function assetBuffersFor(ctx) {
      let map = assetBufferCache.get(ctx)
      if (!map) {
        map = new Map()
        assetBufferCache.set(ctx, map)
      }
      return map
    }

    async function loadAssetBuffer(id, ctx) {
      if (!id) return null
      const cache = assetBuffersFor(ctx)
      if (cache.has(id)) return cache.get(id)
      const res = await fetch(apiUrl(ASSETS_PATH + '/' + encodeURIComponent(id)), { cache: 'no-store' })
      if (!res.ok) throw new Error('asset-unavailable')
      const data = await res.arrayBuffer()
      const buffer = await decodeAudioBuffer(ctx, data)
      cache.set(id, buffer)
      clearAssetIssue(id)
      return buffer
    }

    function createDeferred() {
      let resolve
      const promise = new Promise((done) => { resolve = done })
      return { promise, resolve }
    }

    function speechEntryFor(id) {
      let entry = speechEntries.get(id)
      if (!entry) {
        const deferred = createDeferred()
        entry = { promise: deferred.promise, resolve: deferred.resolve, started: false }
        speechEntries.set(id, entry)
      }
      return entry
    }

    function startSpeechFetch(id) {
      const entry = speechEntryFor(id)
      if (entry.started) return entry.promise
      entry.started = true
      fetchSpeechAudio({ id }).then(
        (buffer) => entry.resolve(buffer),
        () => entry.resolve(null),
      )
      return entry.promise
    }

    function cancelSpeechEntry(id) {
      const entry = speechEntries.get(id)
      if (!entry) return
      speechEntries.delete(id)
      entry.resolve(null)
    }

    function waitForSpeechAudio(id, timeoutMs) {
      const entry = speechEntryFor(id)
      return new Promise((resolve) => {
        let settled = false
        const timer = setTimeout(() => {
          if (settled) return
          settled = true
          resolve(null)
        }, timeoutMs)
        timer.unref?.()
        entry.promise.then((buffer) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          resolve(buffer)
        })
      })
    }

    function maxNodeEnd(nodes) {
      let max = 0
      for (const node of nodes) {
        if (typeof node?.dshNotifyEnd === 'number' && node.dshNotifyEnd > max) max = node.dshNotifyEnd
      }
      return max
    }

    function waitForNodes(job) {
      return new Promise((resolve) => {
        if (job.finished || job.cancelled) { resolve(); return }
        const nodes = job.nodes.filter(Boolean)
        if (!nodes.length) { resolve(); return }
        let done = false
        let timer = null
        const settle = () => {
          if (done) return
          done = true
          if (timer) clearTimeout(timer)
          for (const node of nodes) {
            try { node.onended = null } catch {}
          }
          job.settlePhase = null
          resolve()
        }
        job.settlePhase = settle
        const last = nodes[nodes.length - 1]
        try { last.onended = settle } catch {}
        const ctx = audioCtx
        const remaining = ctx ? Math.max(0, maxNodeEnd(nodes) - ctx.currentTime) : 0
        timer = setTimeout(settle, Math.ceil(remaining * 1000) + 300)
        timer.unref?.()
      })
    }

    function stopJobNodes(job) {
      const settle = job.settlePhase
      job.settlePhase = null
      for (const node of job.nodes) {
        try { node.onended = null; if (typeof node.stop === 'function') node.stop() } catch {}
      }
      job.nodes = []
      if (settle) { try { settle() } catch {} }
    }

    async function playSpeechBuffer(job, ctx, wavBuffer) {
      let buffer
      try {
        buffer = await decodeAudioBuffer(ctx, wavBuffer.slice(0))
      } catch {
        return false
      }
      if (job.cancelled || job.finished) return false
      const source = ctx.createBufferSource()
      source.buffer = buffer
      const gain = ctx.createGain()
      gain.gain.value = volumeGain(job.volume)
      source.connect(gain)
      gain.connect(audioOutput.input)
      const when = ctx.currentTime + 0.03
      source.dshNotifyEnd = when + (Number(buffer.duration) || 0)
      job.nodes = [source]
      source.start(when)
      await waitForNodes(job)
      return true
    }

    async function runJob(job) {
      const ctx = ensureAudio()
      if (!ctx) {
        await new Promise((resolve) => setTimeout(resolve, 50))
        finishJob(job)
        return
      }
      let assetBuffer = null
      if (job.assetId) {
        try {
          assetBuffer = await loadAssetBuffer(job.assetId, ctx)
        } catch {
          assetBuffer = null
          reportAssetIssue(job.assetId, STR.soundMissing)
        }
        if (job.cancelled || job.finished) { finishJob(job); return }
      }
      const row = RHYTHM_ROWS.find((entry) => entry.kind === job.kind)
      if (!row) { finishJob(job); return }
      const t = job.timings
      const groups = t[row.extraKey] + 1
      const start = ctx.currentTime + 0.04
      const v = volumeGain(job.volume)
      job.nodes = []
      if (!job.voice || groups === 1) {
        addPattern(ctx, job.nodes, job.kind, job.volume, start, t, audioOutput.input, assetBuffer)
        if (!job.nodes.length) { finishJob(job); return }
        await waitForNodes(job)
        if (job.cancelled || job.finished) { finishJob(job); return }
      } else {
        addGroup(ctx, job.nodes, job.kind, v, start, t[row.rateKey], audioOutput.input, assetBuffer)
        if (!job.nodes.length) { finishJob(job); return }
        await waitForNodes(job)
        if (job.cancelled || job.finished) { finishJob(job); return }
      }
      if (job.voice) {
        const audio = await waitForSpeechAudio(job.id, SPEECH_WAIT_MS)
        if (job.cancelled || job.finished) { finishJob(job); return }
        if (audio) {
          job.nodes = []
          await playSpeechBuffer(job, ctx, audio)
          if (job.cancelled || job.finished) { finishJob(job); return }
        }
      }
      if (groups > 1 && job.voice) {
        const remainingStart = ctx.currentTime + 0.04
        job.nodes = []
        for (let group = 1; group < groups; group += 1) {
          addGroup(ctx, job.nodes, job.kind, v, remainingStart + (group - 1) * t[row.intervalKey], t[row.rateKey], audioOutput.input, assetBuffer)
        }
        if (job.nodes.length) {
          await waitForNodes(job)
          if (job.cancelled || job.finished) { finishJob(job); return }
        }
      }
      finishJob(job)
    }

    function pumpQueue() {
      if (currentJob) return
      while (soundQueue.length) {
        const job = soundQueue.shift()
        if (job.cancelled) continue
        currentJob = job
        runJob(job).catch(() => finishJob(job))
        return
      }
    }

    function finishJob(job) {
      if (job.finished) return
      job.finished = true
      speechEntries.delete(job.id)
      if (currentJob === job) {
        currentJob = null
        pumpQueue()
      }
    }

    function enqueueSound(kind, id, volume, timings, soundId = '', voice = false) {
      if (!(Number(volume) > 0)) return
      if (soundQueue.some((job) => job.id === id) || (currentJob && currentJob.id === id)) return
      soundQueue.push({
        id,
        kind,
        volume,
        timings: readTimings(timings),
        assetId: typeof soundId === 'string' ? soundId : '',
        voice: voice === true,
        nodes: [],
        finished: false,
        cancelled: false,
      })
      pumpQueue()
    }

    function cancelWaitingSound(id) {
      let removed = false
      for (let i = soundQueue.length - 1; i >= 0; i -= 1) {
        if (soundQueue[i].id === id && soundQueue[i].kind === 'waiting') {
          soundQueue[i].cancelled = true
          soundQueue.splice(i, 1)
          removed = true
        }
      }
      if (currentJob && currentJob.id === id && currentJob.kind === 'waiting') {
        const job = currentJob
        job.cancelled = true
        job.finished = true
        currentJob = null
        if (job.cleanupTimer) clearTimeout(job.cleanupTimer)
        cancelSpeechEntry(id)
        stopJobNodes(job)
        pumpQueue()
      } else if (removed || currentJob?.id === id) {
        cancelSpeechEntry(id)
      }
    }

    function notifyPreviewChanged() {
      for (const listener of previewListeners) listener(previewKind)
    }

    function subscribePreview(listener) {
      previewListeners.add(listener)
      return () => previewListeners.delete(listener)
    }

    function stopPreview() {
      previewGeneration += 1
      previewKind = null
      const settle = previewSettle
      previewSettle = null
      if (settle) { try { settle() } catch {} }
      for (const node of previewNodes) {
        try { node.onended = null; if (typeof node.stop === 'function') node.stop() } catch {}
      }
      previewNodes = []
      notifyPreviewChanged()
    }

    async function previewSound(kind, volume, timings, assetId = '', voiceOn = false) {
      stopPreview()
      if (!(Number(volume) > 0)) return
      const ctx = ensureAudio()
      if (!ctx) return
      const generation = previewGeneration
      const row = RHYTHM_ROWS.find((entry) => entry.kind === kind)
      if (!row) return
      previewKind = kind
      notifyPreviewChanged()
      const t = readTimings(timings)
      let assetBuffer = null
      if (assetId) {
        try {
          assetBuffer = await loadAssetBuffer(assetId, ctx)
        } catch {
          assetBuffer = null
          reportAssetIssue(assetId, STR.soundMissing)
        }
        if (generation !== previewGeneration) return
      }
      const start = ctx.currentTime + 0.04
      previewNodes = []
      addPattern(ctx, previewNodes, kind, volume, start, t, audioOutput.input, assetBuffer)
      if (!previewNodes.length) {
        previewKind = null
        notifyPreviewChanged()
        return
      }
      const waitNodes = () => new Promise((resolve) => {
        if (generation !== previewGeneration) { resolve(); return }
        let done = false
        let timer = null
        const settle = () => {
          if (done) return
          done = true
          if (timer) clearTimeout(timer)
          previewSettle = null
          resolve()
        }
        previewSettle = settle
        try { previewNodes[previewNodes.length - 1].onended = settle } catch {}
        timer = setTimeout(settle, Math.ceil(Math.max(0, maxNodeEnd(previewNodes) - ctx.currentTime) * 1000) + 300)
        timer.unref?.()
      })
      await waitNodes()
      if (generation !== previewGeneration) return
      if (voiceOn) {
        try {
          const wav = await fetchSpeechAudio({ test: zh ? 'zh' : 'en' })
          if (generation !== previewGeneration) return
          const buffer = await decodeAudioBuffer(ctx, wav.slice(0))
          if (buffer && generation === previewGeneration) {
            const source = ctx.createBufferSource()
            source.buffer = buffer
            const gain = ctx.createGain()
            gain.gain.value = volumeGain(volume)
            source.connect(gain)
            gain.connect(audioOutput.input)
            const when = ctx.currentTime + 0.02
            source.dshNotifyEnd = when + (Number(buffer.duration) || 0)
            previewNodes = [source]
            source.start(when)
            await new Promise((resolve) => {
              if (generation !== previewGeneration) { resolve(); return }
              let done = false
              let timer = null
              const settle = () => {
                if (done) return
                done = true
                if (timer) clearTimeout(timer)
                previewSettle = null
                resolve()
              }
              previewSettle = settle
              source.onended = settle
              timer = setTimeout(settle, Math.ceil(Math.max(0, source.dshNotifyEnd - ctx.currentTime) * 1000) + 300)
              timer.unref?.()
            })
          }
        } catch {}
      }
      if (generation !== previewGeneration) return
      previewKind = null
      previewNodes = []
      notifyPreviewChanged()
    }

    function shutAudio() {
      stopPreview()
      for (const job of soundQueue) {
        job.cancelled = true
        job.finished = true
        if (job.cleanupTimer) clearTimeout(job.cleanupTimer)
      }
      soundQueue.length = 0
      if (currentJob) {
        const job = currentJob
        job.cancelled = true
        job.finished = true
        if (job.cleanupTimer) clearTimeout(job.cleanupTimer)
        stopJobNodes(job)
        currentJob = null
      }
      for (const id of [...speechEntries.keys()]) cancelSpeechEntry(id)
      if (audioCtx) {
        try { audioCtx.close() } catch {}
        audioCtx = null
        audioOutput = null
        assetBufferCache = new WeakMap()
      }
    }

    function Button(props) {
      return h('button', {
        type: 'button',
        className: props.className ? `dsh-notify-button ${props.className}` : 'dsh-notify-button',
        disabled: props.disabled === true,
        'aria-label': props.ariaLabel,
        title: props.title,
        onClick: props.onClick,
      }, props.children)
    }

    function Toggle(props) {
      return h('button', {
        type: 'button',
        role: 'switch',
        className: 'dsh-notify-switch',
        'aria-checked': props.checked,
        'aria-label': props.label,
        disabled: props.disabled === true,
        onClick: () => props.onChange(!props.checked),
      }, h('span', { className: 'dsh-notify-switch-thumb' }))
    }

    function Row(props) {
      return h('div', {
        style: {
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '24px', padding: '12px 0', minWidth: 0,
          borderBottom: props.last ? '0' : '0.5px solid var(--dsw-alias-border-l2)',
        },
      }, [
        h('div', { key: 'text', style: { display: 'flex', flexDirection: 'column', gap: '4px', flex: 1, minWidth: 0 } }, [
          h('div', { key: 't', style: { fontSize: '13px', fontWeight: 500, lineHeight: '1.5', color: 'var(--dsw-alias-label-primary)' } }, props.title),
          props.description ? h('div', { key: 'd', style: { margin: 0, fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-secondary)' } }, props.description) : null,
        ]),
        props.children,
      ])
    }

    function Section(props) {
      const hasTitle = props.title !== undefined
      return h('section', { style: { marginTop: hasTitle ? '26px' : '0' } }, [
        hasTitle ? h('h3', { key: 'h', style: { margin: 0, fontSize: '14px', fontWeight: 500, lineHeight: '20px', color: 'var(--dsw-alias-label-primary)' } }, props.title) : null,
        h('div', { key: 'b', style: { marginTop: hasTitle ? '4px' : '0' } }, props.children),
      ])
    }

    function useConfigSnapshot(form) {
      const [snapshot, setSnapshot] = React.useState(() => form.getSnapshot())
      React.useEffect(() => {
        setSnapshot(form.getSnapshot())
        return form.subscribe(() => setSnapshot(form.getSnapshot()))
      }, [form])
      return snapshot
    }

    function useNotificationState() {
      const [notificationState, setNotificationState] = React.useState(() => readNotificationState())
      React.useEffect(() => {
        const sync = () => setNotificationState(readNotificationState())
        const unsubscribe = subscribeNotificationState(setNotificationState)
        sync()
        window.addEventListener('focus', sync)
        document.addEventListener('visibilitychange', sync)
        return () => {
          unsubscribe()
          window.removeEventListener('focus', sync)
          document.removeEventListener('visibilitychange', sync)
        }
      }, [])
      return notificationState
    }

    function useAssetIssues() {
      const [issues, setIssues] = React.useState(() => new Map(assetIssueMap))
      React.useEffect(() => {
        const sync = () => setIssues(new Map(assetIssueMap))
        return subscribeAssetIssues(sync)
      }, [])
      return issues
    }

    function NotifyConfig(props) {
      const form = props.scope
      const state = useConfigSnapshot(form)
      const notificationState = useNotificationState()
      const assetIssues = useAssetIssues()
      const status = state?.status ?? 'loading'
      const ready = status === 'ready' && Boolean(state?.value)
      const value = ready ? state.value : null
      const writable = ready && state?.writable !== false
      const persistedPopup = ready ? value.popup !== false : true
      const persistedVolume = ready ? Math.max(0, Math.min(100, Number(value.volume) || 0)) : 0
      const persistedTimings = readTimings(value)
      const persistedSounds = Object.fromEntries(RHYTHM_ROWS.map((row) => [
        row.soundKey,
        ready && typeof value[row.soundKey] === 'string' ? value[row.soundKey] : '',
      ]))
      const persistedVoice = ready ? value.voice === true : false
      const persistedVoiceKinds = Object.fromEntries(RHYTHM_ROWS.map((row) => [
        row.voiceKey,
        ready ? value[row.voiceKey] !== false : true,
      ]))
      const savedSignature = [
        persistedPopup ? '1' : '0',
        persistedVolume,
        ...TIMING_KEYS.map((key) => persistedTimings[key]),
        ...RHYTHM_ROWS.map((row) => persistedSounds[row.soundKey]),
        persistedVoice ? '1' : '0',
        ...RHYTHM_ROWS.map((row) => (persistedVoiceKinds[row.voiceKey] ? '1' : '0')),
      ].join('|')
      const [draftPopup, setDraftPopup] = React.useState(persistedPopup)
      const [draftVolume, setDraftVolume] = React.useState(persistedVolume)
      const [timingDrafts, setTimingDrafts] = React.useState(() => {
        const initial = {}
        for (const key of TIMING_KEYS) initial[key] = String(persistedTimings[key])
        return initial
      })
      const [saveStatus, setSaveStatus] = React.useState('idle')
      const [previewing, setPreviewing] = React.useState(previewKind)
      const [soundDrafts, setSoundDrafts] = React.useState(persistedSounds)
      const [draftVoice, setDraftVoice] = React.useState(persistedVoice)
      const [voiceKindDrafts, setVoiceKindDrafts] = React.useState(persistedVoiceKinds)
      const [assets, setAssets] = React.useState([])
      const [soundPanelKind, setSoundPanelKind] = React.useState(null)
      const [soundMessage, setSoundMessage] = React.useState({ kind: null, text: '' })
      const [uploading, setUploading] = React.useState(false)
      const [voiceStatus, setVoiceStatus] = React.useState(null)
      const [voiceMessage, setVoiceMessage] = React.useState('')
      const [testingVoice, setTestingVoice] = React.useState(false)

      React.useEffect(() => {
        const next = {}
        for (const key of TIMING_KEYS) next[key] = String(persistedTimings[key])
        setDraftPopup(persistedPopup)
        setDraftVolume(persistedVolume)
        setTimingDrafts(next)
        const nextSounds = {}
        const nextVoiceKinds = {}
        for (const row of RHYTHM_ROWS) {
          nextSounds[row.soundKey] = persistedSounds[row.soundKey]
          nextVoiceKinds[row.voiceKey] = persistedVoiceKinds[row.voiceKey]
        }
        setSoundDrafts(nextSounds)
        setDraftVoice(persistedVoice)
        setVoiceKindDrafts(nextVoiceKinds)
        setSaveStatus((current) => current === 'saved' ? 'saved' : 'idle')
      }, [savedSignature])

      React.useEffect(() => {
        const unsubscribe = subscribePreview(setPreviewing)
        setPreviewing(previewKind)
        return () => {
          unsubscribe()
          stopPreview()
        }
      }, [])

      React.useEffect(() => {
        let cancelled = false
        const load = () => {
          fetchAssets().then((list) => {
            if (cancelled) return
            setAssets(list)
            for (const asset of list) clearAssetIssue(asset.id)
          }, () => {})
        }
        load()
        const timer = setInterval(load, 30000)
        timer.unref?.()
        return () => {
          cancelled = true
          clearInterval(timer)
        }
      }, [savedSignature])

      React.useEffect(() => {
        let cancelled = false
        const load = () => {
          fetch(apiUrl(SPEECH_STATUS_PATH), { cache: 'no-store' }).then((res) => res.ok ? res.json() : null).then((status) => {
            if (!cancelled) setVoiceStatus(status || { available: false, reason: 'service-unavailable' })
          }, () => {
            if (!cancelled) setVoiceStatus({ available: false, reason: 'service-unavailable' })
          })
        }
        load()
        window.addEventListener('focus', load)
        const timer = setInterval(load, 15000)
        timer.unref?.()
        return () => {
          cancelled = true
          clearInterval(timer)
          window.removeEventListener('focus', load)
        }
      }, [])

      const draftTimings = readTimings(timingDrafts)
      const errors = timingErrors(timingDrafts, draftTimings)
      const invalid = Object.keys(errors).length > 0
      const dirty = draftPopup !== persistedPopup
        || draftVolume !== persistedVolume
        || TIMING_KEYS.some((key) => draftTimings[key] !== persistedTimings[key])
        || RHYTHM_ROWS.some((row) => soundDrafts[row.soundKey] !== persistedSounds[row.soundKey])
        || draftVoice !== persistedVoice
        || RHYTHM_ROWS.some((row) => voiceKindDrafts[row.voiceKey] !== persistedVoiceKinds[row.voiceKey])
      const busy = saveStatus === 'saving'
      const controlsDisabled = !writable || busy

      const editVolume = (number) => {
        setDraftVolume(Math.max(0, Math.min(100, Math.round(Number(number) || 0))))
        setSaveStatus('idle')
      }
      const editTiming = (key, text) => {
        setTimingDrafts((current) => ({ ...current, [key]: text }))
        setSaveStatus('idle')
      }
      const editSound = (key, value) => {
        setSoundDrafts((current) => ({ ...current, [key]: value }))
        setSaveStatus('idle')
      }
      const saveDraft = async () => {
        if (!writable || busy || invalid || !dirty) return
        const ops = []
        if (draftPopup !== persistedPopup) ops.push({ op: 'set', path: ['popup'], value: draftPopup })
        if (draftVolume !== persistedVolume) ops.push({ op: 'set', path: ['volume'], value: draftVolume })
        for (const key of TIMING_KEYS) {
          if (draftTimings[key] !== persistedTimings[key]) ops.push({ op: 'set', path: [key], value: draftTimings[key] })
        }
        for (const row of RHYTHM_ROWS) {
          if (soundDrafts[row.soundKey] !== persistedSounds[row.soundKey]) {
            ops.push({ op: 'set', path: [row.soundKey], value: soundDrafts[row.soundKey] })
          }
        }
        if (draftVoice !== persistedVoice) ops.push({ op: 'set', path: ['voice'], value: draftVoice })
        for (const row of RHYTHM_ROWS) {
          if (voiceKindDrafts[row.voiceKey] !== persistedVoiceKinds[row.voiceKey]) {
            ops.push({ op: 'set', path: [row.voiceKey], value: voiceKindDrafts[row.voiceKey] })
          }
        }
        if (!ops.length) return
        setSaveStatus('saving')
        try {
          const accepted = await form.mutate(ops, state.revision)
          setSaveStatus(accepted ? 'saved' : 'failed')
        } catch {
          setSaveStatus('failed')
        }
      }
      const triggerTest = (kind) => {
        if (controlsDisabled) return
        if (previewing === kind) {
          stopPreview()
          return
        }
        const row = RHYTHM_ROWS.find((entry) => entry.kind === kind)
        const soundId = row ? soundDrafts[row.soundKey] : ''
        const voiceOn = row ? (draftVoice && voiceKindDrafts[row.voiceKey]) : false
        if (typeof runEffectTest === 'function') runEffectTest(kind, draftVolume, draftTimings, draftPopup, soundId, voiceOn)
        else previewSound(kind, draftVolume, draftTimings, soundId, voiceOn)
      }
      const uploadSound = async (row, file) => {
        if (!file) return
        setSoundMessage({ kind: row.kind, text: '' })
        if (file.size > MAX_ASSET_BYTES) {
          setSoundMessage({ kind: row.kind, text: STR.soundTooLarge })
          return
        }
        const extension = (String(file.name || '').match(/\.[^.]+$/) || [''])[0].toLowerCase()
        if (!['.mp3', '.wav'].includes(extension)) {
          setSoundMessage({ kind: row.kind, text: STR.soundUnsupported })
          return
        }
        const ctx = ensureAudio()
        if (!ctx) {
          setSoundMessage({ kind: row.kind, text: STR.soundInvalid })
          return
        }
        setUploading(true)
        try {
          const data = await file.arrayBuffer()
          let decoded
          try { decoded = await decodeAudioBuffer(ctx, data.slice(0)) } catch { decoded = null }
          if (!decoded) {
            setSoundMessage({ kind: row.kind, text: STR.soundInvalid })
            return
          }
          if (Number(decoded.duration) > MAX_ASSET_DURATION_SECONDS + 0.01) {
            setSoundMessage({ kind: row.kind, text: STR.soundTooLong })
            return
          }
          const meta = await uploadAssetFile(file)
          setAssets((current) => [...current.filter((asset) => asset.id !== meta.id), meta])
          setSoundDrafts((current) => ({ ...current, [row.soundKey]: meta.id }))
          setSaveStatus('idle')
          clearAssetIssue(meta.id)
          setSoundMessage({ kind: row.kind, text: '' })
          previewSound(row.kind, draftVolume, draftTimings, meta.id, false)
        } catch (error) {
          const code = error?.code
          const text = code === 'too-large' ? STR.soundTooLarge
            : code === 'too-long' ? STR.soundTooLong
              : code === 'unsupported-type' ? STR.soundUnsupported
                : code === 'invalid-audio' ? STR.soundInvalid
                  : STR.soundUploadFailed
          setSoundMessage({ kind: row.kind, text })
        } finally {
          setUploading(false)
        }
      }
      const runVoiceTest = async () => {
        if (!voiceStatus?.available || !(draftVolume > 0)) {
          setVoiceMessage(STR.voiceTestUnavailable)
          return
        }
        setTestingVoice(true)
        setVoiceMessage('')
        try {
          const ctx = ensureAudio()
          if (!ctx) throw new Error('audio-unavailable')
          const wav = await fetchSpeechAudio({ test: zh ? 'zh' : 'en' })
          const buffer = await decodeAudioBuffer(ctx, wav.slice(0))
          if (!buffer) throw new Error('decode-failed')
          const source = ctx.createBufferSource()
          source.buffer = buffer
          const gain = ctx.createGain()
          gain.gain.value = volumeGain(draftVolume)
          source.connect(gain)
          gain.connect(audioOutput.input)
          source.start(ctx.currentTime + 0.02)
        } catch (error) {
          setVoiceMessage(STR.voiceTestFailed.replace('{reason}', String(error?.message || 'service-error')))
        } finally {
          setTestingVoice(false)
        }
      }
      const timingInput = (row, fieldKey, label, fieldValue, invalidField) => h('input', {
        key: 'input',
        type: 'number',
        className: 'dsh-notify-input',
        min: TIMING_SPEC[fieldKey].min,
        max: TIMING_SPEC[fieldKey].max,
        step: TIMING_SPEC[fieldKey].step,
        value: fieldValue,
        disabled: controlsDisabled,
        'aria-invalid': invalidField ? 'true' : undefined,
        'aria-label': zh ? `${STR[row.kind]}：${label}` : `${STR[row.kind]}: ${label}`,
        onChange: (event) => editTiming(fieldKey, event.target.value),
      })

      if (props.view !== 'page') return null
      if (status === 'unavailable') {
        return h('p', { role: 'status', style: { margin: 0, fontSize: '13px', color: 'var(--dsw-alias-label-secondary)' } }, STR.unavailable)
      }
      if (!ready) {
        return h('p', { style: { margin: 0, fontSize: '13px', color: 'var(--dsw-alias-label-secondary)' } }, STR.loading)
      }

      let statusText = ''
      if (busy) statusText = STR.saving
      else if (saveStatus === 'failed') statusText = STR.saveFailed
      else if (saveStatus === 'saved') statusText = STR.saved
      else if (dirty) statusText = STR.unsaved
      const saveDisabled = !writable || busy || invalid || !dirty
      const notificationPermissionText = notificationState.status === 'granted'
        ? STR.notificationsAllowed
        : notificationState.status === 'prompt'
          ? STR.notificationsPrompt
          : notificationState.status === 'denied'
            ? STR.notificationsDenied
            : STR.notificationsUnavailable
      const notificationGuidance = notificationState.status === 'prompt'
        ? STR.notificationsPromptHint
        : notificationState.status === 'denied'
          ? STR.notificationsDeniedHint
          : notificationState.status === 'insecure'
            ? STR.notificationsInsecureHint
            : notificationState.status === 'unsupported'
              ? STR.notificationsUnsupportedHint
              : ''
      let voiceStatusText = STR.voiceStatusLoading
      if (voiceStatus) {
        if (voiceStatus.available) {
          const voice = voiceStatus.voice || 'default'
          const sampleRate = Number(voiceStatus.sampleRate)
          const rate = sampleRate > 0 ? `, ${Math.round(sampleRate / 100) / 10} kHz` : ''
          voiceStatusText = STR.voiceAvailable.replace('{voice}', voice).replace('{rate}', rate)
        } else {
          const reason = voiceStatus.reason || 'service-unavailable'
          if (reason === 'sign-in-required') voiceStatusText = STR.voiceSignIn
          else if (reason === 'service-unavailable') voiceStatusText = STR.voiceServiceOff
          else if (reason === 'rate-limited') voiceStatusText = STR.voiceRateLimited
          else if (reason === 'quota-exceeded') voiceStatusText = STR.voiceQuota
          else voiceStatusText = STR.voiceFailed.replace('{reason}', reason)
        }
      }

      return h('div', { className: 'dsh-notify-settings', style: { display: 'flex', flexDirection: 'column', maxWidth: '720px' } }, [
        h('style', { key: 'styles' }, STYLES),
        writable ? null : h('p', {
          key: 'readonly', role: 'status',
          style: { margin: '0 0 12px', fontSize: '12px', lineHeight: '1.5', color: 'var(--dsw-alias-label-tertiary)' },
        }, STR.readOnly),
        h(Section, { key: 'notifications' }, [
          h(Row, {
            key: 'row',
            title: STR.popup, description: STR.popupHint,
          }, h(Toggle, {
            checked: draftPopup,
            label: STR.popup,
            disabled: controlsDisabled,
            onChange: (checked) => {
              setDraftPopup(checked)
              setSaveStatus('idle')
            },
          })),
          h('div', { key: 'permission', className: 'dsh-notify-permission' }, [
            h('div', { key: 'line', className: 'dsh-notify-permission-line' }, [
              h('span', { key: 'status', className: 'dsh-notify-permission-status' }, notificationPermissionText),
              notificationState.status === 'prompt' ? h(Button, {
                key: 'enable',
                onClick: () => { requestNotificationPermission() },
              }, STR.enableNotifications) : null,
            ]),
            notificationGuidance
              ? h('div', { key: 'hint', className: 'dsh-notify-permission-hint' }, notificationGuidance)
              : null,
          ]),
        ]),
        h(Section, { key: 'volume', title: STR.volume }, h('div', {
          style: { display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 0' },
        }, [
          h('input', {
            key: 'range',
            type: 'range', className: 'dsh-notify-range', min: 0, max: 100, step: 5,
            value: draftVolume, disabled: controlsDisabled, 'aria-label': STR.volume,
            onChange: (event) => editVolume(event.target.value),
          }),
          h('span', {
            key: 'value',
            style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)', minWidth: '38px', textAlign: 'right' },
          }, `${draftVolume}%`),
        ])),
        h(Section, { key: 'timing', title: STR.timing }, h('div', { className: 'dsh-notify-rhythm' }, [
          h('div', { key: 'heading', className: 'dsh-notify-rhythm-head' }, [
            h('span', { key: 'state' }, STR.colState),
            h('span', { key: 'interval' }, STR.colInterval),
            h('span', { key: 'rate' }, STR.colRate),
            h('span', { key: 'extra' }, STR.colExtra),
            h('span', { key: 'sound' }, STR.colSound),
            h('span', { key: 'test' }, STR.colTest),
          ]),
          ...RHYTHM_ROWS.map((row) => {
            const errorText = timingErrorText(row, errors)
            const voiceOn = draftVoice && voiceKindDrafts[row.voiceKey]
            const quiet = !(draftVolume > 0) && !draftPopup && !voiceOn
            const testDisabled = controlsDisabled || (previewing !== row.kind && (Boolean(errorText) || quiet))
            const field = (key, label, fieldValue, invalidField) => h('label', { key, className: 'dsh-notify-field' }, [
              h('span', { key: 'label', className: 'dsh-notify-field-label' }, label),
              timingInput(row, key, label, fieldValue, invalidField),
            ])
            const soundId = soundDrafts[row.soundKey]
            const selectedAsset = assets.find((asset) => asset.id === soundId)
            const soundName = selectedAsset ? selectedAsset.name : (soundId || STR.soundDefault)
            const issue = soundId ? assetIssues.get(soundId) : null
            const panelOpen = soundPanelKind === row.kind
            return h('div', { key: row.kind, className: 'dsh-notify-rhythm-row' }, [
              h('span', { key: 'state', className: 'dsh-notify-rhythm-state' }, STR[row.kind]),
              field(row.intervalKey, STR.colInterval, timingDrafts[row.intervalKey], Boolean(errors[row.intervalKey])),
              field(row.rateKey, STR.colRate, timingDrafts[row.rateKey], Boolean(errors[row.rateKey])),
              field(row.extraKey, STR.colExtra, timingDrafts[row.extraKey], Boolean(errors[row.extraKey])),
              h(Button, {
                key: 'sound',
                className: 'dsh-notify-rhythm-sound',
                disabled: controlsDisabled,
                ariaLabel: `${STR.sound} — ${STR[row.kind]}`,
                onClick: () => setSoundPanelKind((current) => current === row.kind ? null : row.kind),
              }, STR.sound),
              h(Button, {
                key: 'test',
                className: 'dsh-notify-rhythm-test',
                disabled: testDisabled,
                ariaLabel: `${previewing === row.kind ? STR.stop : STR.play} — ${STR[row.kind]}`,
                onClick: () => triggerTest(row.kind),
              }, previewing === row.kind ? STR.stop : STR.play),
              h('div', {
                key: 'summary',
                className: 'dsh-notify-rhythm-summary',
                'data-error': errorText ? 'true' : 'false',
                role: errorText ? 'status' : undefined,
              }, errorText || rhythmSummary(row, draftTimings)),
              panelOpen ? h('div', { key: 'panel', className: 'dsh-notify-rhythm-panel' }, [
                h('div', { key: 'current', className: 'dsh-notify-sound-current' }, STR.soundCurrent + soundName),
                h('div', { key: 'line', className: 'dsh-notify-sound-line' }, [
                  h('label', { key: 'upload', className: 'dsh-notify-button dsh-notify-sound-upload' }, [
                    STR.soundChange,
                    h('input', {
                      key: 'file',
                      type: 'file',
                      accept: '.mp3,.wav,audio/mpeg,audio/wav',
                      disabled: controlsDisabled || uploading,
                      style: { position: 'absolute', width: '1px', height: '1px', opacity: 0, overflow: 'hidden' },
                      onChange: (event) => {
                        const file = event.target.files && event.target.files[0]
                        event.target.value = ''
                        if (file) uploadSound(row, file)
                      },
                    }),
                  ]),
                  h(Button, {
                    key: 'reset',
                    disabled: controlsDisabled || !soundId,
                    onClick: () => editSound(row.soundKey, ''),
                  }, STR.soundReset),
                  h(Button, {
                    key: 'audition',
                    disabled: controlsDisabled || !(draftVolume > 0),
                    onClick: () => previewSound(row.kind, draftVolume, draftTimings, soundId, false),
                  }, STR.soundAudition),
                ]),
                h('div', { key: 'help', className: 'dsh-notify-sound-help' }, STR.soundHelp),
                issue ? h('div', { key: 'issue', className: 'dsh-notify-sound-message', role: 'status' }, issue) : null,
                soundMessage.kind === row.kind && soundMessage.text
                  ? h('div', { key: 'message', className: 'dsh-notify-sound-message', role: 'status' }, soundMessage.text)
                  : null,
              ]) : null,
            ])
          }),
        ])),
        h(Section, { key: 'voice', title: STR.voiceTitle }, [
          h(Row, {
            key: 'master',
            title: STR.voiceMaster,
            description: STR.voiceMasterHint,
          }, h(Toggle, {
            checked: draftVoice,
            label: STR.voiceMaster,
            disabled: controlsDisabled,
            onChange: (checked) => {
              setDraftVoice(checked)
              setSaveStatus('idle')
            },
          })),
          h('div', { key: 'status', className: 'dsh-notify-voice-status', role: 'status' }, voiceStatusText),
          h('div', { key: 'kinds', className: 'dsh-notify-voice-kinds' }, RHYTHM_ROWS.map((row) => h('div', {
            key: row.kind,
            className: 'dsh-notify-voice-kind',
          }, [
            h('span', { key: 'label' }, STR[row.kind]),
            h(Toggle, {
              key: 'toggle',
              checked: voiceKindDrafts[row.voiceKey],
              label: `${STR[row.kind]}：${STR.voiceKindToggle}`,
              disabled: controlsDisabled,
              onChange: (checked) => {
                setVoiceKindDrafts((current) => ({ ...current, [row.voiceKey]: checked }))
                setSaveStatus('idle')
              },
            }),
          ]))),
          h('div', { key: 'actions', className: 'dsh-notify-voice-actions' }, [
            h(Button, {
              key: 'voiceTest',
              disabled: controlsDisabled || testingVoice || !(voiceStatus?.available) || !(draftVolume > 0),
              onClick: runVoiceTest,
            }, testingVoice ? STR.voiceTesting : STR.voiceTest),
          ]),
          voiceMessage ? h('div', { key: 'message', className: 'dsh-notify-voice-message', role: 'status' }, voiceMessage) : null,
        ]),
        (writable && (dirty || invalid || saveStatus === 'saved' || saveStatus === 'failed')) ? h('div', {
          key: 'footer',
          style: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '12px', paddingTop: '16px' },
        }, [
          h('span', {
            key: 'status', role: 'status',
            style: {
              fontSize: '12px', lineHeight: '1.5',
              color: saveStatus === 'failed' ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-label-secondary)',
            },
          }, statusText),
          writable ? h(Button, {
            key: 'save', className: 'dsh-notify-save', disabled: saveDisabled, onClick: saveDraft,
          }, busy ? STR.saving : STR.save) : null,
        ]) : null,
      ])
    }

    function apply(ctx) {
      const form = ctx.configForms.get(ENTRY_ID)
      ctx.effect(() => {
        let disposed = false
        let controller = null
        let cursor = null
        const systemNotes = new Map()
        const uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace
        const leader = createTabLeader()

        const closeSystemNote = (id) => {
          const note = systemNotes.get(id)
          if (!note) return
          systemNotes.delete(id)
          try { note.close() } catch {}
        }

        const dismissAllPopups = () => {
          for (const id of [...systemNotes.keys()]) closeSystemNote(id)
        }

        const showSystemNote = (message) => {
          if (typeof Notification === 'undefined') return
          const present = () => {
            if (disposed || Notification.permission !== 'granted') return
            try {
              const note = new Notification(notificationTitle(message.kind), {
                body: message.summary,
                icon: apiUrl('__dsh-notify/icon'),
                tag: `dsh-notify:${message.id}`,
                silent: true,
                requireInteraction: true,
              })
              systemNotes.set(message.id, note)
              note.onclick = () => {
                openNotificationSession(message, uiWorkspace)
                try { window.focus() } catch {}
                dismissAllPopups()
              }
              note.onclose = () => systemNotes.delete(message.id)
              note.onerror = () => systemNotes.delete(message.id)
            } catch {
            // Permission or platform constraints can suppress notifications.
            }
          }
          if (Notification.permission === 'granted') {
            present()
          } else if (Notification.permission === 'default') {
            requestNotificationPermission().then((next) => {
              if (next?.permission === 'granted') present()
            }, () => {})
          }
        }

        const handleEvent = (message) => {
          if (disposed || !message || typeof message !== 'object') return
          if (message.type === 'notify') {
            if (!leader.isPrimary()) return
            enqueueSound(message.kind, message.id, message.volume, message.timings, message.sound, message.voice)
          } else if (message.type === 'notifyReady') {
            if (!leader.isPrimary()) return
            const focused = document.hasFocus()
            const hasSummary = typeof message.summary === 'string' && message.summary.trim().length > 0
            if (hasSummary && message.popup !== false && !focused) showSystemNote(message)
            if (hasSummary && message.voice === true && !focused) startSpeechFetch(message.id)
            else cancelSpeechEntry(message.id)
          } else if (message.type === 'resolveWaiting') {
            cancelWaitingSound(message.id)
            cancelSpeechEntry(message.id)
            closeSystemNote(message.id)
          }
        }

        const runTest = (kind, volume, timings, popup, soundId, voiceOn) => {
          if (disposed || !['waiting', 'completed', 'interrupted'].includes(kind)) return
          previewSound(kind, volume, timings, soundId, voiceOn === true)
          if (!popup) return
          const message = {
            id: `test-${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
            kind,
            summary: STR['test_' + kind] || '',
          }
          showSystemNote(message)
        }
        runEffectTest = runTest

        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
        const readEvents = async () => {
          while (!disposed) {
            controller = new AbortController()
            const url = eventUrl(cursor)
            try {
              const res = await fetch(url, { method: 'GET', cache: 'no-store', signal: controller.signal })
              if (!res.ok) {
                await wait(1200)
                continue
              }
              const payload = await res.json()
              if (Array.isArray(payload.events)) {
                for (const message of payload.events) handleEvent(message)
              }
              if (typeof payload.cursor === 'number') cursor = payload.cursor
            } catch {
              if (disposed) break
              await wait(1200)
            }
          }
        }
        readEvents()

        const onFocus = () => dismissAllPopups()
        window.addEventListener('focus', onFocus)
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden && document.hasFocus()) dismissAllPopups()
        })

        return () => {
          disposed = true
          if (runEffectTest === runTest) runEffectTest = null
          window.removeEventListener('focus', onFocus)
          if (controller) {
            try { controller.abort() } catch {}
          }
          leader.dispose()
          dismissAllPopups()
          shutAudio()
        }
      })

      ctx.effect(() => ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
        name: 'plugins.bundle.config', key: BUNDLE_NAME, label: () => 'DSH Notify',
      }, (props) => h(NotifyConfig, { view: props.view, scope: form }))))
    }

    return { inject: ['slots', 'configForms'], apply }
  },
})
