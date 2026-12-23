import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { normalizeConfig } from '../index.js'

function loadClient(language = 'zh-CN') {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
    .replace(
      'return { inject: [\'slots\', \'configForms\'], apply }',
      'return { inject: [\'slots\', \'configForms\'], apply, __test: { readTimings, rhythmSummary, timingErrors, addPattern, RHYTHM_ROWS, BUNDLE_NAME, ENTRY_ID, OUTPUT_GAIN, OUTPUT_CEILING, LIMITER_CURVE_POINTS, VOLUME_RANGE_DB, volumeGain, createAudioOutput } }',
    )
  let definition
  const sandbox = {
    navigator: { language },
    window: { __ModuleLoader__: { load(value) { definition = value } } },
  }
  vm.runInNewContext(source, sandbox, { filename: 'client.js' })
  return definition.factory(() => ({ createElement() {} })).__test
}

function capture(kind, timings) {
  const starts = []
  const nodes = []
  const ctx = {
    createOscillator() {
      return {
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        start(when) { starts.push(when) },
        stop() {},
      }
    },
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }
    },
  }
  loadClient().addPattern(ctx, nodes, kind, 100, 10, timings)
  return { nodes, starts }
}

function createAudioRig(client) {
  const gains = []
  const peaks = []
  const ctx = {
    destination: { name: 'destination' },
    createGain() {
      const node = {
        gain: {
          value: 0,
          setValueAtTime() {},
          exponentialRampToValueAtTime(value) { peaks.push(value) },
        },
        connect(target) { this.connectedTo = target },
      }
      gains.push(node)
      return node
    },
    createWaveShaper() {
      return {
        curve: null,
        oversample: 'none',
        connect(target) { this.connectedTo = target },
      }
    },
    createOscillator() {
      return {
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect(target) { this.connectedTo = target },
        start() {},
        stop() {},
      }
    },
  }
  const output = client.createAudioOutput(ctx)
  return { ctx, output, gains, peaks }
}

test('audio output doubles the calibrated master gain and caps it with a shared soft limiter', () => {
  const client = loadClient()
  const { ctx, output, gains } = createAudioRig(client)
  assert.equal(client.OUTPUT_GAIN, 9)
  assert.equal(output.input, gains[0])
  assert.equal(output.input.gain.value, client.OUTPUT_GAIN)
  assert.equal(output.input.connectedTo, output.limiter)
  assert.equal(output.limiter.connectedTo, ctx.destination)
  assert.equal(output.limiter.curve.length, client.LIMITER_CURVE_POINTS)
  assert.equal(output.limiter.oversample, 'none')
  const ceiling = Math.max(...output.limiter.curve)
  assert.ok(ceiling <= client.OUTPUT_CEILING && ceiling > client.OUTPUT_CEILING - 0.001)
  assert.equal(output.limiter.curve[(output.limiter.curve.length - 1) / 2], 0)
  assert.equal(output.limiter.curve[0], -output.limiter.curve[output.limiter.curve.length - 1])
})

test('volume control spans 25 dB in equal 1.25 dB steps and zero is silent', () => {
  const client = loadClient()
  assert.equal(client.VOLUME_RANGE_DB, 25)
  assert.equal(client.volumeGain(0), 0)
  assert.equal(client.volumeGain(100), 1)
  let previous = 0
  for (let volume = 5; volume <= 100; volume += 5) {
    const gain = client.volumeGain(volume)
    const relativeDb = 20 * Math.log10(gain)
    const expectedDb = -25 * (100 - volume) / 100
    assert.ok(Math.abs(relativeDb - expectedDb) < 1e-10)
    assert.ok(gain > previous)
    if (volume > 5) {
      const stepDb = 20 * Math.log10(gain / previous)
      assert.ok(Math.abs(stepDb - 1.25) < 1e-10)
    }
    previous = gain
  }
})

test('all three cues use the calibrated output bus and volume zero stays silent', () => {
  const client = loadClient()
  const rig = createAudioRig(client)
  const timings = { waitExtraGroups: 0, doneExtraGroups: 0, interruptedExtraGroups: 0 }
  for (const kind of ['waiting', 'completed', 'interrupted']) {
    const nodes = []
    const offset = rig.gains.length
    client.addPattern(rig.ctx, nodes, kind, 100, 10, timings, rig.output.input)
    assert.ok(nodes.length > 0)
    assert.ok(rig.gains.slice(offset).every((gain) => gain.connectedTo === rig.output.input))
  }
  const loudestPeak = Math.max(...rig.peaks)
  assert.ok(loudestPeak * client.OUTPUT_GAIN > 0.5)

  const levels = []
  for (const volume of [0, 25, 50, 100]) {
    const nodes = []
    const start = rig.peaks.length
    client.addPattern(rig.ctx, nodes, 'waiting', volume, 10, timings, rig.output.input)
    const added = rig.peaks.slice(start)
    levels.push(added.length ? Math.max(...added) : 0)
    assert.equal(nodes.length, volume === 0 ? 0 : 2)
  }
  assert.deepEqual(levels, [...levels].sort((a, b) => a - b))
  assert.ok(levels[1] > 0 && levels[1] < levels[2] && levels[2] < levels[3])
})

test('default rhythm uses the three confirmed parameter sets', () => {
  const defaults = normalizeConfig({})
  assert.equal(defaults.enabled, undefined)
  assert.deepEqual(defaults.timings, {
    waitInterval: 3, waitRate: 1, waitExtraGroups: 2,
    doneInterval: 3, doneRate: 1, doneExtraGroups: 0,
    interruptedInterval: 2, interruptedRate: 3, interruptedExtraGroups: 2,
  })
})

test('invalid drafts are marked without silently treating them as saved values or exempting the interval', () => {
  const client = loadClient()
  const valid = Object.fromEntries(Object.entries(client.readTimings({})).map(([key, value]) => [key, String(value)]))
  assert.deepEqual({ ...client.timingErrors(valid, client.readTimings(valid)) }, {})
  const invalid = { ...valid, waitInterval: '', waitRate: '99', doneExtraGroups: '0' }
  assert.deepEqual({ ...client.timingErrors(invalid, client.readTimings(invalid)) }, { waitInterval: true, waitRate: true })
  const single = { ...valid, doneInterval: '0', doneExtraGroups: '0' }
  assert.deepEqual({ ...client.timingErrors(single, client.readTimings(single)) }, { doneInterval: true })
  const editable = { ...valid, doneInterval: '12', doneExtraGroups: '0' }
  assert.deepEqual({ ...client.timingErrors(editable, client.readTimings(editable)) }, {})
})

test('host timing values are clamped and legacy counters migrate', () => {
  assert.deepEqual(normalizeConfig({
    waitRate: 99, waitExtraGroups: 99,
    doneInterval: 0, interruptedRate: 0, interruptedExtraGroups: -3,
  }).timings, {
    waitInterval: 3, waitRate: 10, waitExtraGroups: 20,
    doneInterval: 1, doneRate: 1, doneExtraGroups: 0,
    interruptedInterval: 2, interruptedRate: 1, interruptedExtraGroups: 0,
  })
  assert.deepEqual(normalizeConfig({
    waitCount: 3, doneCount: 1,
    burstBeats: 3, burstSeconds: 1, burstGap: 5, burstGroups: 3,
  }).timings, {
    waitInterval: 3, waitRate: 1, waitExtraGroups: 2,
    doneInterval: 3, doneRate: 1, doneExtraGroups: 0,
    interruptedInterval: 6, interruptedRate: 3, interruptedExtraGroups: 2,
  })
})

test('dynamic summaries follow the approved wording and update with inputs', () => {
  const client = loadClient()
  const defaults = client.readTimings({})
  const [waiting, completed, interrupted] = client.RHYTHM_ROWS
  assert.equal(client.rhythmSummary(waiting, defaults), '第 0、3、6 秒开始一组 · 每组响 1 次 · 共 3 组')
  assert.equal(client.rhythmSummary(completed, defaults), '第 0 秒开始一组 · 每组响 1 次 · 共 1 组')
  assert.equal(client.rhythmSummary(interrupted, defaults), '第 0、2、4 秒开始一组 · 每组响 3 次 · 共 3 组')

  const edited = client.readTimings({ waitInterval: 2, waitRate: 2, waitExtraGroups: 3 })
  assert.equal(client.rhythmSummary(waiting, edited), '第 0、2、4、6 秒开始一组 · 每组响 2 次 · 共 4 组')
  const single = client.readTimings({ waitExtraGroups: 0 })
  assert.equal(client.rhythmSummary(waiting, single), '第 0 秒开始一组 · 每组响 1 次 · 共 1 组')
})

test('completion supports several groups through the shared editable rhythm model', () => {
  const client = loadClient()
  assert.equal(client.BUNDLE_NAME, '@koicarpya/dsh-notify')
  assert.equal(client.ENTRY_ID, 'dsh-notify')
  const completed = client.readTimings({ doneInterval: 5, doneRate: 2, doneExtraGroups: 2 })
  assert.equal(
    client.rhythmSummary(client.RHYTHM_ROWS[1], completed),
    '第 0、5、10 秒开始一组 · 每组响 2 次 · 共 3 组',
  )
  const captured = capture('completed', { doneInterval: 5, doneRate: 2, doneExtraGroups: 2 })
  assert.equal(captured.nodes.length, 24)
  assert.ok(captured.starts.includes(10 + 5))
  assert.ok(captured.starts.includes(10 + 10))
})

test('one shared scheduler repeats full one-shot cues at the configured rate', () => {
  const waiting = capture('waiting', { waitInterval: 2, waitRate: 2, waitExtraGroups: 1 })
  assert.equal(waiting.nodes.length, 8)
  assert.deepEqual(waiting.starts, [10, 10.17, 10.5, 10.67, 12, 12.17, 12.5, 12.67])

  const completed = capture('completed', {})
  assert.equal(completed.nodes.length, 4)
  assert.deepEqual(completed.starts, [10, 10.12, 10.24, 10.36])

  const interrupted = capture('interrupted', {})
  assert.equal(interrupted.nodes.length, 9)
  assert.deepEqual(
    interrupted.starts,
    [0, 2, 4].flatMap((group) => [0, 1 / 3, 2 / 3].map((beat) => 10 + group + beat)),
  )
})
