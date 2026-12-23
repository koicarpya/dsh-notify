/* DSH Notify: settings page and sound previews for the dsh-notify bundle. */
window.__ModuleLoader__.load({
  id: 'dsh-notify',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const ROW_KEY = 'dsh-notify#dsh-notify'
    const zh = String(navigator.language || '').toLowerCase().startsWith('zh')
    const T = {
      label: 'var(--dsw-alias-label-primary)',
      secondary: 'var(--dsw-alias-label-secondary)',
      border: 'var(--dsw-alias-border-l2)',
      brand: 'var(--dsw-alias-brand-primary)',
      surface: 'var(--dsw-alias-bg-layer-1)',
    }
    const S = zh ? {
      title: 'DSH Notify',
      intro: '三种状态，三种节奏。提醒音在前台和后台都会播放。',
      enabled: '启用提醒',
      enabledHint: '关闭后不再播放提醒声音，也不再生成提示卡。',
      volume: '音量',
      previews: '试听',
      wait: '等待处理',
      waitHint: '每 3 秒 1 次，共 3 次，响完安静等待',
      done: '任务完成',
      doneHint: '仅响 1 次',
      interrupted: '任务中断',
      interruptedHint: '1 秒内 3 声，空 5 秒，共 3 组',
      play: '试听',
      stop: '停止试听',
      notes: '弹窗只在状态触发的那一刻、DSH 不在前台时出现。切回前台或手动关闭后，提示卡消失；不会改变任务状态。',
      loading: '正在读取设置…',
    } : {
      title: 'DSH Notify',
      intro: 'Three states, three rhythms. Cues play in front or in the background.',
      enabled: 'Enable reminders',
      enabledHint: 'When off, cues stop and no reminder card is created.',
      volume: 'Volume',
      previews: 'Previews',
      wait: 'Waiting for you',
      waitHint: 'Once every 3 seconds, at most 3 times',
      done: 'Task completed',
      doneHint: 'Plays once',
      interrupted: 'Task interrupted',
      interruptedHint: '3 beats in 1 second, 5 seconds of silence, 3 groups',
      play: 'Preview',
      stop: 'Stop preview',
      notes: 'A card appears only at the moment a state triggers while DSH is not in front. Returning to DSH or closing it dismisses it; task state is never changed.',
      loading: 'Loading settings…',
    }

    let audioCtx = null
    let previewNodes = []

    function stopPreview() {
      for (const node of previewNodes) {
        try { node.stop() } catch {}
      }
      previewNodes = []
    }

    function tone(ctx, at, frequency, duration) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(0.16, at + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(at)
      osc.stop(at + duration + 0.03)
      previewNodes.push(osc)
    }

    async function preview(kind, volume) {
      const Audio = window.AudioContext || window.webkitAudioContext
      if (!Audio) return
      stopPreview()
      if (!audioCtx) audioCtx = new Audio()
      if (audioCtx.state === 'suspended') await audioCtx.resume()
      const gain = Math.max(0.05, Math.min(1, Number(volume) / 100))
      const ctx = audioCtx
      const t = ctx.currentTime + 0.04
      const peak = 0.16 * gain
      const put = (at, frequency, duration, level = 1) => {
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.value = frequency
        g.gain.setValueAtTime(0.0001, at)
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * level), at + 0.015)
        g.gain.exponentialRampToValueAtTime(0.0001, at + duration)
        osc.connect(g)
        g.connect(ctx.destination)
        osc.start(at)
        osc.stop(at + duration + 0.03)
        previewNodes.push(osc)
      }
      if (kind === 'waiting') {
        for (const offset of [0, 3, 6]) {
          put(t + offset, 659.25, 0.13)
          put(t + offset + 0.14, 880, 0.2)
        }
      } else if (kind === 'completed') {
        put(t, 523.25, 0.13)
        put(t + 0.14, 659.25, 0.13)
        put(t + 0.28, 783.99, 0.3)
      } else {
        for (let group = 0; group < 3; group += 1) {
          for (let beat = 0; beat < 3; beat += 1) {
            put(t + group * 6 + beat * 0.333, 330, 0.11)
          }
        }
      }
    }

    function Button(props) {
      return h('button', {
        type: 'button',
        onClick: props.onClick,
        style: {
          font: 'inherit', fontSize: '13px', lineHeight: '20px', color: T.label,
          background: T.surface, border: `1px solid ${T.border}`, borderRadius: '8px',
          padding: '6px 12px', cursor: 'pointer',
        },
      }, props.children)
    }

    function Row(props) {
      return h('div', {
        style: {
          display: 'flex', alignItems: 'center', gap: '16px', padding: '12px 2px',
          minWidth: 0, borderBottom: props.last ? '0' : `0.5px solid ${T.border}`,
        },
      }, [
        h('div', { key: 'text', style: { display: 'flex', flexDirection: 'column', gap: '2px', flex: 1, minWidth: 0 } }, [
          h('div', { key: 't', style: { fontSize: '14px', lineHeight: '22px', color: T.label } }, props.title),
          props.description ? h('div', { key: 'd', style: { fontSize: '12px', lineHeight: '18px', color: T.secondary } }, props.description) : null,
        ]),
        props.children,
      ])
    }

    function Section(props) {
      return h('section', { style: { marginTop: '28px' } }, [
        h('h3', { key: 'h', style: { margin: 0, fontSize: '14px', fontWeight: 500, lineHeight: '20px', color: T.label } }, props.title),
        h('div', { key: 'b', style: { marginTop: '4px' } }, props.children),
      ])
    }

    function NotifyConfig(props) {
      if (props.view !== 'page') return null
      const form = props.form
      const state = form && form.state
      React.useEffect(() => () => stopPreview(), [])
      if (!state || state.status !== 'ready' || !state.value) {
        return h('p', { style: { margin: 0, fontSize: '13px', color: T.secondary } }, S.loading)
      }
      const value = state.value
      const set = (path, next) => form.mutate([{ op: 'set', path, value: next }])
      const previewButton = (kind, label) => h(Button, { key: kind, onClick: () => { preview(kind, value.volume) } }, S.play + ' · ' + label)
      return h('div', { style: { display: 'flex', flexDirection: 'column', maxWidth: '720px' } }, [
        h('p', { key: 'intro', style: { margin: 0, fontSize: '13px', lineHeight: '22px', color: T.secondary } }, S.intro),
        h(Section, { key: 'switch', title: S.title }, h(Row, {
          title: S.enabled, description: S.enabledHint, last: true,
        }, h('input', {
          type: 'checkbox', checked: value.enabled !== false,
          'aria-label': S.enabled,
          onChange: (event) => set(['enabled'], event.target.checked),
          style: { width: '18px', height: '18px', accentColor: T.brand },
        }))),
        h(Section, { key: 'volume', title: S.volume }, h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 2px' } }, [
          h('input', {
            key: 'range', type: 'range', min: 0, max: 100, step: 5,
            value: Number(value.volume) || 0, 'aria-label': S.volume,
            onChange: (event) => set(['volume'], Number(event.target.value)),
            style: { flex: 1, minWidth: 0, maxWidth: '320px', margin: 0, accentColor: T.brand },
          }),
          h('span', { key: 'v', style: { fontSize: '12px', color: T.secondary, minWidth: '38px', textAlign: 'right' } }, `${Number(value.volume) || 0}%`),
        ])),
        h(Section, { key: 'previews', title: S.previews }, h('div', { style: { display: 'flex', flexDirection: 'column' } }, [
          h(Row, { key: 'wait', title: S.wait, description: S.waitHint }, previewButton('waiting', S.wait)),
          h(Row, { key: 'done', title: S.done, description: S.doneHint }, previewButton('completed', S.done)),
          h(Row, { key: 'interrupted', title: S.interrupted, description: S.interruptedHint, last: true }, previewButton('interrupted', S.interrupted)),
        ])),
        h('p', { key: 'notes', style: { margin: '24px 0 0', fontSize: '12px', lineHeight: '19px', color: T.secondary } }, S.notes),
      ])
    }

    function apply(ctx) {
      ctx.effect(() => ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
        name: 'plugins.row.config',
        key: ROW_KEY,
        label: () => 'DSH Notify',
      }, NotifyConfig)))
    }

    return { inject: ['slots'], apply }
  },
})
