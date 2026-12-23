/* DSH Notify: DSH-rendered reminder cards, native Electron notifications and sound. */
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
      close: '关闭提醒',
      title: 'DSH Notify',
      intro: '三种状态，三种节奏。提醒音在前台和后台都会播放。',
      enabled: '启用提醒',
      enabledHint: '总开关。关闭后不响铃，也不显示提示卡。',
      popup: '显示弹窗',
      popupHint: '关闭后不再显示提示卡与系统通知；提示音仍然播放。',
      volume: '音量',
      previews: '测试效果',
      testHint: '点击即可试听提示音并预览提示卡；测试时即使 DSH 在前台也会显示。',
      waitHint: '下行双音 · 每 3 秒 1 次，最多 3 次',
      doneHint: '上行琶音 · 仅 1 次',
      interruptedHint: '低沉急促警示音 · 1 秒 3 声，空 5 秒，共 3 组',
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
      close: 'Dismiss reminder',
      title: 'DSH Notify',
      intro: 'Three states, three rhythms. Cues play in front or in the background.',
      enabled: 'Enable reminders',
      enabledHint: 'Master switch. When off, no sound or cards.',
      popup: 'Show popup',
      popupHint: 'When off, reminder cards and system notifications are hidden; sounds still play.',
      volume: 'Volume',
      previews: 'Test effects',
      testHint: 'Plays the sound and previews the card; even while DSH is in front.',
      waitHint: 'Descending chime · every 3 seconds, up to 3 times',
      doneHint: 'Rising arpeggio · plays once',
      interruptedHint: 'Low urgent buzzer · 3 beats in 1 s, 5 s pause, 3 groups',
      play: 'Test',
      test_waiting: 'Test reminder: the task is waiting for you.',
      test_completed: 'Test reminder: the task is complete.',
      test_interrupted: 'Test reminder: the task was interrupted.',
      notes: 'Tests only preview the effect and never touch a running task.',
      loading: 'Loading settings…',
    }

    const COLORS = {
      waiting: 'var(--dsw-alias-state-warn-primary)',
      completed: 'var(--dsw-alias-state-success-primary)',
      interrupted: 'var(--dsw-alias-state-error-primary)',
    }

    // Keep the snapshot stable so React can subscribe cheaply.
    const store = {
      items: [],
      snapshot: [],
      listeners: new Set(),
      changed() {
        store.snapshot = store.items.slice()
        for (const listener of [...store.listeners]) listener()
      },
      subscribe(listener) {
        store.listeners.add(listener)
        return () => store.listeners.delete(listener)
      },
      add(item) {
        if (store.items.some((entry) => entry.id === item.id)) return
        store.items = [...store.items, item].slice(-3)
        store.changed()
      },
      remove(id) {
        const next = store.items.filter((entry) => entry.id !== id)
        if (next.length === store.items.length) return
        store.items = next
        store.changed()
      },
      clear() {
        if (!store.items.length) return
        store.items = []
        store.changed()
      },
    }

    function useToasts() {
      const [items, setItems] = React.useState(store.snapshot)
      React.useEffect(() => {
        setItems(store.snapshot)
        return store.subscribe(() => setItems(store.snapshot))
      }, [])
      return items
    }

    // ---------------------------------------------------------------------
    // Sound: three deliberately different timbres, all generated in the page.
    // waiting     C6 -> G5 "ding-dong", repeated at 0 / 3 / 6 s
    // completed   C5 E5 G5 C6 rising triangle arpeggio, once
    // interrupted low descending sawtooth buzz, 3 beats in 1 s x 3 groups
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

    function addPattern(ctx, nodes, kind, volume, start) {
      const v = Math.max(0, Math.min(100, Number(volume) || 0)) / 100
      if (!(v > 0)) return
      if (kind === 'waiting') {
        for (const offset of [0, 3, 6]) {
          pushTone(ctx, nodes, start + offset, 1046.5, 0.2, 'sine', 0.11 * v)
          pushTone(ctx, nodes, start + offset + 0.17, 783.99, 0.38, 'sine', 0.1 * v)
        }
      } else if (kind === 'completed') {
        const melody = [
          [0, 523.25, 0.16],
          [0.12, 659.25, 0.16],
          [0.24, 783.99, 0.16],
          [0.36, 1046.5, 0.5],
        ]
        for (const [offset, frequency, duration] of melody) {
          pushTone(ctx, nodes, start + offset, frequency, duration, 'triangle', 0.13 * v)
        }
      } else if (kind === 'interrupted') {
        for (let group = 0; group < 3; group += 1) {
          for (let beat = 0; beat < 3; beat += 1) {
            pushTone(ctx, nodes, start + group * 6 + beat * 0.333, 196, 0.17, 'sawtooth', 0.19 * v, 150)
          }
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
        addPattern(ctx, job.nodes, job.kind, job.volume, ctx.currentTime + 0.04)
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

    function enqueueSound(kind, id, volume) {
      if (!(Number(volume) > 0)) return
      if (soundQueue.some((job) => job.id === id) || (currentJob && currentJob.id === id)) return
      soundQueue.push({ id, kind, volume, nodes: [], finished: false, cancelled: false })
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

    function previewSound(kind, volume) {
      stopPreview()
      const ctx = ensureAudio()
      if (!ctx) return
      addPattern(ctx, previewNodes, kind, volume, ctx.currentTime + 0.04)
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

    // ---------------------------------------------------------------------
    // DSH-rendered cards and the matching Electron system notifications.
    // ---------------------------------------------------------------------
    function NotificationIcon(props) {
      const common = {
        width: 18, height: 18, viewBox: '0 0 20 20', 'aria-hidden': true, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
      }
      if (props.kind === 'completed') {
        return h('svg', common, [
          h('circle', { key: 'c', cx: 10, cy: 10, r: 7.4 }),
          h('path', { key: 'p', d: 'm6.3 10.2 2.5 2.5 5-5.3' }),
        ])
      }
      if (props.kind === 'interrupted') {
        return h('svg', common, [
          h('path', { key: 't', d: 'M10 3.5 17 16.2H3L10 3.5Z' }),
          h('path', { key: 'b', d: 'M10 8.2v3.3' }),
          h('circle', { key: 'd', cx: 10, cy: 13.6, r: 0.8, fill: 'currentColor', stroke: 'none' }),
        ])
      }
      return h('svg', common, [
        h('circle', { key: 'c', cx: 10, cy: 10, r: 7.4 }),
        h('path', { key: 'p', d: 'M10 6.1v4.4l2.8 1.6' }),
      ])
    }

    function ToastCard(props) {
      const item = props.item
      const accent = COLORS[item.kind] || 'var(--dsw-alias-brand-primary)'
      return h('div', {
        role: 'status',
        'aria-live': item.kind === 'interrupted' ? 'assertive' : 'polite',
        style: {
          pointerEvents: 'auto', display: 'flex', alignItems: 'flex-start', gap: '10px',
          padding: '12px 10px 12px 13px', boxSizing: 'border-box', width: '100%',
          background: 'var(--dsw-alias-bg-overlay)',
          border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '14px',
          color: 'var(--dsw-alias-label-primary)',
          boxShadow: '0 6px 24px color-mix(in srgb, var(--dsw-alias-label-primary) 13%, transparent)',
          fontFamily: 'inherit',
        },
      }, [
        h('div', {
          key: 'icon',
          style: {
            flex: 'none', width: '28px', height: '28px', borderRadius: '9px', display: 'grid',
            placeItems: 'center', color: accent, background: 'var(--dsw-alias-bg-layer-2)',
          },
        }, h(NotificationIcon, { kind: item.kind })),
        h('div', { key: 'text', style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' } }, [
          h('div', { key: 'title', style: { fontSize: '13px', fontWeight: 600, lineHeight: '19px', color: 'var(--dsw-alias-label-primary)' } }, STR[item.kind] || item.kind),
          h('div', { key: 'body', style: { fontSize: '13px', lineHeight: '19px', color: 'var(--dsw-alias-label-secondary)', overflowWrap: 'anywhere' } }, item.summary),
        ]),
        h('button', {
          key: 'close', type: 'button', 'aria-label': STR.close, title: STR.close,
          onClick: () => store.remove(item.id),
          style: {
            flex: 'none', width: '24px', height: '24px', padding: 0, marginTop: '-1px',
            border: 'none', borderRadius: '7px', background: 'transparent',
            color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer',
            fontSize: '18px', lineHeight: '20px', fontFamily: 'inherit',
          },
        }, '×'),
      ])
    }

    function ToastStack() {
      const items = useToasts()
      if (!items.length) return null
      return h('div', {
        style: {
          position: 'fixed', right: '18px', bottom: '18px', zIndex: 2147483000,
          width: 'min(360px, calc(100vw - 32px))', display: 'flex', flexDirection: 'column',
          gap: '10px', pointerEvents: 'none',
        },
      }, items.map((item) => h(ToastCard, { key: item.id, item })))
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
      return h('section', { style: { marginTop: '26px' } }, [
        h('h3', { key: 'h', style: { margin: 0, fontSize: '14px', fontWeight: 500, lineHeight: '20px', color: 'var(--dsw-alias-label-primary)' } }, props.title),
        h('div', { key: 'b', style: { marginTop: '4px' } }, props.children),
      ])
    }

    function NotifyConfig(props) {
      const form = props.form
      const state = form && form.state
      const ready = Boolean(state && state.status === 'ready' && state.value)
      const value = ready ? state.value : null
      const persistedVolume = ready ? Math.max(0, Math.min(100, Number(value.volume) || 0)) : 0
      const [draftVolume, setDraftVolume] = React.useState(persistedVolume)
      const draftRef = React.useRef(persistedVolume)
      const persistedRef = React.useRef(persistedVolume)
      draftRef.current = draftVolume
      persistedRef.current = persistedVolume

      React.useEffect(() => {
        setDraftVolume(persistedVolume)
        draftRef.current = persistedVolume
      }, [persistedVolume])

      React.useEffect(() => () => stopPreview(), [])

      const commitVolume = () => {
        if (!ready) return
        const next = Math.round(Number(draftRef.current) || 0)
        if (next !== persistedRef.current) {
          form.mutate([{ op: 'set', path: ['volume'], value: next }])
        }
      }
      const triggerTest = (kind) => {
        if (typeof runEffectTest === 'function') runEffectTest(kind, draftVolume)
        else previewSound(kind, draftVolume)
      }

      if (props.view !== 'page') return null
      if (!ready) {
        return h('p', { style: { margin: 0, fontSize: '13px', color: 'var(--dsw-alias-label-secondary)' } }, STR.loading)
      }

      return h('div', { style: { display: 'flex', flexDirection: 'column', maxWidth: '720px' } }, [
        h('p', { key: 'intro', style: { margin: 0, fontSize: '13px', lineHeight: '22px', color: 'var(--dsw-alias-label-secondary)' } }, STR.intro),
        h(Section, { key: 'switch', title: 'DSH Notify' }, [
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
          store.clear()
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
              // The in-page DSH card remains available if the OS notification is refused.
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
            enqueueSound(message.kind, message.id, message.volume)
            if (document.hasFocus()) return
            if (message.popup === false) return
            store.add({ id: message.id, kind: message.kind, summary: String(message.summary || '') })
            showSystemNote(message)
          } else if (message.type === 'resolveWaiting') {
            cancelWaitingSound(message.id)
            store.remove(message.id)
            closeSystemNote(message.id)
          }
        }

        const runTest = (kind, volume) => {
          if (disposed || !['waiting', 'completed', 'interrupted'].includes(kind)) return
          previewSound(kind, volume)
          const message = {
            id: `test-${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
            kind,
            summary: STR['test_' + kind] || '',
          }
          store.add({ id: message.id, kind: message.kind, summary: message.summary })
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

      ctx.effect(() => ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay', id: 'dsh-notify.toasts', order: 80,
      }, ToastStack)))
    }

    return { inject: ['slots'], apply }
  },
})
