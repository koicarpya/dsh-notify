import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  ASSET_TTL_MS,
  AssetError,
  MAX_ASSET_BYTES,
  createSoundStore,
  resolveDshHome,
  resolveSoundsDir,
  sanitizeAssetName,
} from '../lib/sounds.js'

const base = mkdtempSync(join(tmpdir(), 'dsh-notify-sounds-test-'))
let storeSeq = 0
const newStore = (options = {}) => createSoundStore({ dir: join(base, `store-${++storeSeq}`), ...options })

function makeWav(seconds, sampleRate = 8000) {
  const data = Buffer.alloc(Math.max(2, Math.round(seconds * sampleRate * 2)))
  const wav = Buffer.alloc(44 + data.length)
  wav.write('RIFF', 0, 'ascii')
  wav.writeUInt32LE(36 + data.length, 4)
  wav.write('WAVE', 8, 'ascii')
  wav.write('fmt ', 12, 'ascii')
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(sampleRate, 24)
  wav.writeUInt32LE(sampleRate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36, 'ascii')
  wav.writeUInt32LE(data.length, 40)
  return wav
}

function makeMp3(seconds) {
  const frame = Buffer.alloc(417)
  frame[0] = 0xFF
  frame[1] = 0xFB
  frame[2] = 0x90
  frame[3] = 0x00
  const frames = Math.ceil(seconds / (1152 / 44100))
  return Buffer.concat(Array.from({ length: frames }, () => frame))
}

const rejectsAsset = async (fn, code) => {
  await assert.rejects(async () => fn(), (error) => error instanceof AssetError && error.code === code)
}

test('DSH home follows the environment, tilde expansion, and the ~/.dsh fallback', () => {
  assert.equal(resolveDshHome({}), join(homedir(), '.dsh'))
  assert.equal(resolveDshHome({ DSH_HOME: '   ' }), join(homedir(), '.dsh'))
  assert.equal(resolveDshHome({ DSH_HOME: '~/custom-home' }), join(homedir(), 'custom-home'))
  assert.equal(resolveDshHome({ DSH_HOME: '/opt/dsh' }), '/opt/dsh')
  assert.equal(resolveSoundsDir({ DSH_HOME: '/opt/dsh' }), join('/opt/dsh', 'dsh-notify', 'sounds'))
})

test('asset names never carry path segments or control characters', () => {
  assert.equal(sanitizeAssetName('..\\..\\evil.wav'), 'evil.wav')
  assert.equal(sanitizeAssetName('a/b/提示音.mp3'), '提示音.mp3')
  assert.equal(sanitizeAssetName('bad\u0000name.wav'), 'badname.wav')
})

test('WAV uploads are stored, listed, readable, and removable', () => {
  const store = newStore()
  const meta = store.save(makeWav(1), '../bell.wav')
  assert.equal(meta.name, 'bell.wav')
  assert.equal(meta.mime, 'audio/wav')
  assert.equal(meta.bytes, makeWav(1).length)
  assert.equal(meta.durationMs, 1000)
  assert.equal(store.list().length, 1)
  const found = store.get(meta.id)
  assert.equal(found.meta.id, meta.id)
  assert.deepEqual(found.data, makeWav(1))
  assert.equal(store.get('../../index.json'), null)
  assert.equal(store.remove(meta.id), true)
  assert.equal(store.get(meta.id), null)
  assert.equal(store.remove(meta.id), false)
  assert.equal(existsSync(join(store.dir, 'index.json')), true)
})

test('MP3 frames are accepted with a server-side duration and oversize or long input is rejected', () => {
  const store = newStore()
  const meta = store.save(makeMp3(2), 'tone.MP3')
  assert.equal(meta.mime, 'audio/mpeg')
  assert.ok(meta.durationMs >= 2000 && meta.durationMs <= 2100)
  const longOk = store.save(makeMp3(25), 'long-ok.mp3')
  assert.ok(longOk.durationMs >= 25000 && longOk.durationMs <= 25500)
  rejectsAsset(() => store.save(makeWav(30.5), 'long.wav'), 'too-long')
  rejectsAsset(() => store.save(makeMp3(30.5), 'long.mp3'), 'too-long')
  rejectsAsset(() => store.save(Buffer.alloc(MAX_ASSET_BYTES + 1, 1), 'big.wav'), 'too-large')
  rejectsAsset(() => store.save(makeWav(1), 'voice.ogg'), 'unsupported-type')
  rejectsAsset(() => store.save(Buffer.from('not audio at all'), 'fake.wav'), 'invalid-audio')
  rejectsAsset(() => store.save(Buffer.from('not audio at all'), 'fake.mp3'), 'invalid-audio')
  rejectsAsset(() => store.save(Buffer.alloc(0), 'empty.wav'), 'invalid-audio')
})

test('cleanup drops only unreferenced assets older than the TTL', () => {
  let clock = 1000
  const store = newStore({ now: () => clock })
  const referenced = store.save(makeWav(0.2), 'keep.wav')
  const temporary = store.save(makeWav(0.2), 'temp.wav')
  assert.equal(store.cleanup([referenced.id]), 0)
  clock += ASSET_TTL_MS + 1
  const fresh = store.save(makeWav(0.2), 'fresh.wav')
  assert.equal(store.cleanup([referenced.id]), 1)
  assert.deepEqual(store.list().map((asset) => asset.id).sort(), [referenced.id, fresh.id].sort())
  assert.equal(store.get(temporary.id), null)
  assert.ok(store.get(referenced.id))
})
