/* DSH Notify: Windows system notifications, three sound patterns and settings. */
window.__ModuleLoader__.load({
  id: 'dsh-notify',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const ROW_KEY = 'dsh-notify#dsh-notify'
    const EVENT_ROUTE = '/__dsh-notify/events'
    const zh = String(navigator.language || '').toLowerCase().startsWith('zh')

    const STR = zh ? {
      waiting: '等待处理',
      completed: '任务完成',
      interrupted: '任务中断',
      title: 'DSH Notify',
      enabled: '启用提醒',
      enabledHint: '总开关。关闭后不响铃，也不发送 Windows 系统通知。',
      popup: '显示弹窗',
      popupHint: '关闭后不再发送 Windows 系统通知；提示音仍然播放。',
      volume: '音量',
      timing: '提醒节奏',
      colState: '状态',
      colInterval: '重复间隔（秒）',
      colRate: '组内次数（次/秒）',
      colExtra: '额外组数（组）',
      previews: '测试效果',
      testHint: '点击即可试听提示音并发送 Windows 系统通知；测试时即使 DSH 在前台也会显示。',
      waitHint: '下行“叮—咚”双音',
      doneHint: '上行琶音',
      interruptedHint: '低沉急促警示音',
      play: '测试',
      test_waiting: '测试提醒：任务正在等待你处理。',
      test_completed: '测试提醒：任务已经完成。',
      test_interrupted: '测试提醒：任务被中断了。',
      notes: '测试只预览效果，不会影响正在运行的任务。',
      loading: '正在读取设置…',
    } : {
      waiting: 'Waiting for you',
      completed: 'Task completed',
      interrupted: 'Task interrupted',
      title: 'DSH Notify',
      enabled: 'Enable reminders',
      enabledHint: 'Master switch. When off, no sound and no Windows notifications.',
      popup: 'Show popup',
      popupHint: 'When off, Windows notifications are not sent; sounds still play.',
      volume: 'Volume',
      timing: 'Reminder rhythm',
      colState: 'State',
      colInterval: 'Repeat interval (s)',
      colRate: 'Times per second',
      colExtra: 'Extra groups',
      previews: 'Test effects',
      testHint: 'Plays the sound and sends a Windows notification; even while DSH is in front.',
      waitHint: 'Descending ding-dong chime',
      doneHint: 'Rising arpeggio',
      interruptedHint: 'Low urgent buzzer',
      play: 'Test',
      test_waiting: 'Test reminder: the task is waiting for you.',
      test_completed: 'Test reminder: the task is complete.',
      test_interrupted: 'Test reminder: the task was interrupted.',
      notes: 'Tests only preview the effect and never touch a running task.',
      loading: 'Loading settings…',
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
      { kind: 'waiting', intervalKey: 'waitInterval', rateKey: 'waitRate', extraKey: 'waitExtraGroups' },
      { kind: 'completed', intervalKey: 'doneInterval', rateKey: 'doneRate', extraKey: 'doneExtraGroups' },
      { kind: 'interrupted', intervalKey: 'interruptedInterval', rateKey: 'interruptedRate', extraKey: 'interruptedExtraGroups' },
    ]
    const RHYTHM_GRID = 'minmax(62px, 0.8fr) minmax(82px, 1fr) minmax(100px, 1.2fr) minmax(78px, 0.9fr)'
    const RHYTHM_HEADING_STYLE = {
      fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-secondary)',
    }
    const RHYTHM_INPUT_STYLE = {
      width: '100%', maxWidth: '104px', minWidth: 0, boxSizing: 'border-box', font: 'inherit', fontSize: '13px',
      lineHeight: '20px', color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-layer-1)',
      border: '1px solid var(--dsw-alias-border-l2)', borderRadius: '8px', padding: '6px 8px',
      outline: 'none', fontVariantNumeric: 'tabular-nums',
    }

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
    let audioCtx = null
    let currentJob = null
    const soundQueue = []
    let previewNodes = []
    let runEffectTest = null

    function ensureAudio() {
      const AudioCtor = window.AudioContext || window.webkitAudioContext
      if (!AudioCtor) return null
      try {
        if (!audioCtx) audioCtx = new AudioCtor()
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {})
        return audioCtx
      } catch {
        return null
      }
    }

    function pushTone(ctx, nodes, when, frequency, duration, type, peak, endFrequency) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(frequency, when)
      if (endFrequency) osc.frequency.exponentialRampToValueAtTime(endFrequency, when + duration)
      gain.gain.setValueAtTime(0.0001, when)
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak), when + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(when)
      osc.stop(when + duration + 0.03)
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
    function addOneShot(ctx, nodes, kind, volume, at) {
      if (kind === 'waiting') {
        pushTone(ctx, nodes, at, 1046.5, 0.2, 'sine', 0.11 * volume)
        pushTone(ctx, nodes, at + 0.17, 783.99, 0.38, 'sine', 0.1 * volume)
      } else if (kind === 'completed') {
        for (const [offset, frequency, duration] of COMPLETED_MELODY) {
          pushTone(ctx, nodes, at + offset, frequency, duration, 'triangle', 0.13 * volume)
        }
      } else if (kind === 'interrupted') {
        pushTone(ctx, nodes, at, 196, 0.17, 'sawtooth', 0.19 * volume, 150)
      }
    }

    function addPattern(ctx, nodes, kind, volume, start, timings) {
      const v = Math.max(0, Math.min(100, Number(volume) || 0)) / 100
      if (!(v > 0)) return
      const row = RHYTHM_ROWS.find((entry) => entry.kind === kind)
      if (!row) return
      const t = readTimings(timings)
      const rate = t[row.rateKey]
      const groups = t[row.extraKey] + 1
      for (let group = 0; group < groups; group += 1) {
        const groupStart = start + group * t[row.intervalKey]
        for (let n = 0; n < rate; n += 1) {
          addOneShot(ctx, nodes, kind, v, groupStart + n / rate)
        }
      }
    }

    function pumpQueue() {
      if (currentJob) return
      while (soundQueue.length) {
        const job = soundQueue.shift()
        if (job.cancelled) continue
        const ctx = ensureAudio()
        if (!ctx) {
          currentJob = job
          job.nodes = []
          scheduleJobEnd(job)
          return
        }
        job.nodes = []
        addPattern(ctx, job.nodes, job.kind, job.volume, ctx.currentTime + 0.04, job.timings)
        if (!job.nodes.length) continue
        currentJob = job
        const last = job.nodes[job.nodes.length - 1]
        last.onended = () => finishJob(job)
        return
      }
    }

    function finishJob(job) {
      if (job.finished) return
      job.finished = true
      if (currentJob === job) {
        currentJob = null
        pumpQueue()
      }
    }

    function scheduleJobEnd(job) {
      // No audio support in this environment: consume the job so the queue keeps moving.
      const timer = setTimeout(() => finishJob(job), 50)
      job.cleanupTimer = timer
    }

    function enqueueSound(kind, id, volume, timings) {
      if (!(Number(volume) > 0)) return
      if (soundQueue.some((job) => job.id === id) || (currentJob && currentJob.id === id)) return
      soundQueue.push({ id, kind, volume, timings: readTimings(timings), nodes: [], finished: false, cancelled: false })
      pumpQueue()
    }

    function cancelWaitingSound(id) {
      for (let i = soundQueue.length - 1; i >= 0; i -= 1) {
        if (soundQueue[i].id === id && soundQueue[i].kind === 'waiting') {
          soundQueue[i].cancelled = true
          soundQueue.splice(i, 1)
        }
      }
      if (currentJob && currentJob.id === id && currentJob.kind === 'waiting') {
        const job = currentJob
        job.finished = true
        currentJob = null
        if (job.cleanupTimer) clearTimeout(job.cleanupTimer)
        for (const node of job.nodes) {
          try { node.onended = null; node.stop() } catch {}
        }
        pumpQueue()
      }
    }

    function stopPreview() {
      for (const node of previewNodes) {
        try { node.stop() } catch {}
      }
      previewNodes = []
    }

    function previewSound(kind, volume, timings) {
      stopPreview()
      const ctx = ensureAudio()
      if (!ctx) return
      addPattern(ctx, previewNodes, kind, volume, ctx.currentTime + 0.04, timings)
    }

    function shutAudio() {
      stopPreview()
      for (const job of soundQueue) {
        job.cancelled = true
        if (job.cleanupTimer) clearTimeout(job.cleanupTimer)
      }
      soundQueue.length = 0
      if (currentJob) {
        currentJob.finished = true
        if (currentJob.cleanupTimer) clearTimeout(currentJob.cleanupTimer)
        for (const node of currentJob.nodes) {
          try { node.stop() } catch {}
        }
        currentJob = null
      }
      if (audioCtx) {
        try { audioCtx.close() } catch {}
        audioCtx = null
      }
    }

    function Button(props) {
      return h('button', {
        type: 'button', onClick: props.onClick,
        style: {
          font: 'inherit', fontSize: '13px', lineHeight: '20px', color: 'var(--dsw-alias-label-primary)',
          background: 'var(--dsw-alias-bg-layer-1)', border: '1px solid var(--dsw-alias-border-l2)',
          borderRadius: '8px', padding: '6px 12px', cursor: 'pointer',
        },
      }, props.children)
    }

    function Row(props) {
      return h('div', {
        style: {
          display: 'flex', alignItems: 'center', gap: '16px', padding: '12px 2px', minWidth: 0,
          borderBottom: props.last ? '0' : '0.5px solid var(--dsw-alias-border-l2)',
        },
      }, [
        h('div', { key: 'text', style: { display: 'flex', flexDirection: 'column', gap: '2px', flex: 1, minWidth: 0 } }, [
          h('div', { key: 't', style: { fontSize: '14px', lineHeight: '22px', color: 'var(--dsw-alias-label-primary)' } }, props.title),
          props.description ? h('div', { key: 'd', style: { fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-secondary)' } }, props.description) : null,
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

    function NotifyConfig(props) {
      const form = props.form
      const state = form && form.state
      const ready = Boolean(state && state.status === 'ready' && state.value)
      const value = ready ? state.value : null
      const persistedVolume = ready ? Math.max(0, Math.min(100, Number(value.volume) || 0)) : 0
      const persistedTimings = readTimings(value)
      const timingSignature = TIMING_KEYS.map((key) => persistedTimings[key]).join('|')
      const [draftVolume, setDraftVolume] = React.useState(persistedVolume)
      const [timingDrafts, setTimingDrafts] = React.useState(() => {
        const initial = {}
        for (const key of TIMING_KEYS) initial[key] = String(persistedTimings[key])
        return initial
      })
      const draftRef = React.useRef(persistedVolume)
      const persistedRef = React.useRef(persistedVolume)
      const timingRef = React.useRef(timingDrafts)
      draftRef.current = draftVolume
      persistedRef.current = persistedVolume
      timingRef.current = timingDrafts

      React.useEffect(() => {
        setDraftVolume(persistedVolume)
        draftRef.current = persistedVolume
      }, [persistedVolume])

      React.useEffect(() => {
        const next = {}
        for (const key of TIMING_KEYS) next[key] = String(persistedTimings[key])
        setTimingDrafts(next)
        timingRef.current = next
      }, [timingSignature])

      React.useEffect(() => () => stopPreview(), [])

      const commitVolume = () => {
        if (!ready) return
        const next = Math.round(Number(draftRef.current) || 0)
        if (next !== persistedRef.current) {
          form.mutate([{ op: 'set', path: ['volume'], value: next }])
        }
      }
      const commitTiming = (key) => {
        if (!ready) return
        const cleaned = readTimings(timingRef.current)[key]
        const updated = { ...timingRef.current, [key]: String(cleaned) }
        setTimingDrafts(updated)
        timingRef.current = updated
        if (cleaned !== persistedTimings[key]) {
          form.mutate([{ op: 'set', path: [key], value: cleaned }])
        }
      }
      const triggerTest = (kind) => {
        const timings = readTimings(timingRef.current)
        if (typeof runEffectTest === 'function') runEffectTest(kind, draftVolume, timings)
        else previewSound(kind, draftVolume, timings)
      }
      const timingInput = (row, fieldKey, label, value, disabled = false) => h('input', {
        key: fieldKey,
        type: 'number',
        min: TIMING_SPEC[fieldKey].min,
        max: TIMING_SPEC[fieldKey].max,
        step: TIMING_SPEC[fieldKey].step,
        value,
        disabled,
        'aria-label': `${STR[row.kind]} · ${label}`,
        onChange: (event) => {
          const next = { ...timingRef.current, [fieldKey]: event.target.value }
          timingRef.current = next
          setTimingDrafts(next)
        },
        onBlur: () => commitTiming(fieldKey),
        onKeyDown: (event) => { if (event.key === 'Enter') event.currentTarget.blur() },
        style: disabled ? { ...RHYTHM_INPUT_STYLE, opacity: 0.55, cursor: 'not-allowed' } : RHYTHM_INPUT_STYLE,
      })

      if (props.view !== 'page') return null
      if (!ready) {
        return h('p', { style: { margin: 0, fontSize: '13px', color: 'var(--dsw-alias-label-secondary)' } }, STR.loading)
      }
      const draftTimings = readTimings(timingDrafts)

      return h('div', { style: { display: 'flex', flexDirection: 'column', maxWidth: '720px' } }, [
        h(Section, { key: 'switch' }, [
          h(Row, {
            key: 'enabled', title: STR.enabled, description: STR.enabledHint, last: false,
          }, h('input', {
            type: 'checkbox', checked: value.enabled !== false, 'aria-label': STR.enabled,
            onChange: (event) => form.mutate([{ op: 'set', path: ['enabled'], value: event.target.checked }]),
            style: { width: '18px', height: '18px', accentColor: 'var(--dsw-alias-brand-primary)' },
          })),
          h(Row, {
            key: 'popup', title: STR.popup, description: STR.popupHint, last: true,
          }, h('input', {
            type: 'checkbox', checked: value.popup !== false, 'aria-label': STR.popup,
            onChange: (event) => form.mutate([{ op: 'set', path: ['popup'], value: event.target.checked }]),
            style: { width: '18px', height: '18px', accentColor: 'var(--dsw-alias-brand-primary)' },
          })),
        ]),
        h(Section, { key: 'volume', title: STR.volume }, h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 2px' } }, [
          h('input', {
            type: 'range', min: 0, max: 100, step: 5, value: draftVolume, 'aria-label': STR.volume,
            onChange: (event) => setDraftVolume(Number(event.target.value)),
            onPointerUp: commitVolume, onMouseUp: commitVolume, onTouchEnd: commitVolume,
            onKeyUp: commitVolume, onBlur: commitVolume,
            style: { flex: 1, minWidth: 0, maxWidth: '320px', margin: 0, accentColor: 'var(--dsw-alias-brand-primary)' },
          }),
          h('span', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)', minWidth: '38px', textAlign: 'right' } }, `${draftVolume}%`),
        ])),
        h(Section, { key: 'timing', title: STR.timing }, h('div', { style: { display: 'flex', flexDirection: 'column' } }, [
          h('div', { key: 'heading', style: { display: 'grid', gridTemplateColumns: RHYTHM_GRID, columnGap: '12px', alignItems: 'end', padding: '8px 0 6px' } }, [
            h('span', { key: 'state', style: RHYTHM_HEADING_STYLE }, STR.colState),
            h('span', { key: 'interval', style: RHYTHM_HEADING_STYLE }, STR.colInterval),
            h('span', { key: 'rate', style: RHYTHM_HEADING_STYLE }, STR.colRate),
            h('span', { key: 'extra', style: RHYTHM_HEADING_STYLE }, STR.colExtra),
          ]),
          ...RHYTHM_ROWS.map((row) => {
            const extraGroups = draftTimings[row.extraKey]
            const noExtraGroups = extraGroups === 0
            return h('div', {
              key: row.kind,
              style: {
                display: 'grid', gridTemplateColumns: RHYTHM_GRID, columnGap: '12px', rowGap: '4px',
                alignItems: 'center', padding: '12px 0 10px',
                borderTop: '0.5px solid var(--dsw-alias-border-l2)',
              },
            }, [
              h('span', {
                key: 'label', style: { fontSize: '14px', lineHeight: '22px', color: 'var(--dsw-alias-label-primary)' },
              }, STR[row.kind]),
              timingInput(row, row.intervalKey, STR.colInterval, noExtraGroups ? '0' : timingDrafts[row.intervalKey], noExtraGroups),
              timingInput(row, row.rateKey, STR.colRate, timingDrafts[row.rateKey]),
              timingInput(row, row.extraKey, STR.colExtra, timingDrafts[row.extraKey]),
              h('div', {
                key: 'summary',
                style: {
                  gridColumn: '1 / -1', marginTop: '2px', fontSize: '12px', lineHeight: '18px',
                  color: 'var(--dsw-alias-label-secondary)',
                },
              }, rhythmSummary(row, draftTimings)),
            ])
          }),
        ])),
        h(Section, { key: 'previews', title: STR.previews }, h('div', { style: { display: 'flex', flexDirection: 'column' } }, [
          h('div', { key: 'hint', style: { padding: '4px 2px 2px', fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-secondary)' } }, STR.testHint),
          h(Row, { key: 'waiting', title: STR.waiting, description: STR.waitHint },
            h(Button, { onClick: () => triggerTest('waiting') }, STR.play)),
          h(Row, { key: 'completed', title: STR.completed, description: STR.doneHint },
            h(Button, { onClick: () => triggerTest('completed') }, STR.play)),
          h(Row, { key: 'interrupted', title: STR.interrupted, description: STR.interruptedHint, last: true },
            h(Button, { onClick: () => triggerTest('interrupted') }, STR.play)),
        ])),
        h('p', { key: 'notes', style: { margin: '22px 0 0', fontSize: '12px', lineHeight: '19px', color: 'var(--dsw-alias-label-secondary)' } }, STR.notes),
      ])
    }

    function apply(ctx) {
      ctx.effect(() => {
        let disposed = false
        let controller = null
        let cursor = null
        const systemNotes = new Map()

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
              const note = new Notification(STR[message.kind] || 'DSH Notify', {
                body: message.summary,
                tag: `dsh-notify:${message.id}`,
                silent: true,
                requireInteraction: true,
              })
              systemNotes.set(message.id, note)
              note.onclick = () => {
                try { window.focus() } catch {}
                dismissAllPopups()
              }
              note.onclose = () => systemNotes.delete(message.id)
              note.onerror = () => systemNotes.delete(message.id)
            } catch {
              // Permission or platform constraints can suppress Windows notifications.
            }
          }
          if (Notification.permission === 'granted') {
            present()
          } else if (Notification.permission === 'default') {
            try {
              const answer = Notification.requestPermission()
              if (answer && typeof answer.then === 'function') {
                answer.then(present).catch(() => {})
              }
            } catch {}
          }
        }

        const handleEvent = (message) => {
          if (disposed || !message || typeof message !== 'object') return
          if (message.type === 'notify') {
            enqueueSound(message.kind, message.id, message.volume, message.timings)
            if (document.hasFocus()) return
            if (message.popup === false) return
            showSystemNote(message)
          } else if (message.type === 'resolveWaiting') {
            cancelWaitingSound(message.id)
            closeSystemNote(message.id)
          }
        }

        const runTest = (kind, volume, timings) => {
          if (disposed || !['waiting', 'completed', 'interrupted'].includes(kind)) return
          previewSound(kind, volume, timings)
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
            const url = cursor === null ? EVENT_ROUTE : `${EVENT_ROUTE}?after=${encodeURIComponent(cursor)}`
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
          dismissAllPopups()
          shutAudio()
        }
      })

      ctx.effect(() => ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
        name: 'plugins.row.config', key: ROW_KEY, label: () => 'DSH Notify',
      }, NotifyConfig)))
    }

    return { inject: ['slots'], apply }
  },
})
