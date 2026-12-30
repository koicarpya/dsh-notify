import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, extname, join } from 'node:path'
import { randomUUID } from 'node:crypto'

export const MAX_ASSET_BYTES = 10 * 1024 * 1024
export const MAX_ASSET_DURATION_SECONDS = 30
export const ASSET_TTL_MS = 24 * 60 * 60 * 1000

const MIME_BY_EXT = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav' }
const ASSET_ID = /^[0-9a-zA-Z_-]{1,80}$/
const ASSET_FILE = /^[0-9a-f-]{36}\.(mp3|wav)$/i

export class AssetError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'AssetError'
    this.code = code
  }
}

export function resolveDshHome(env = process.env) {
  const raw = typeof env?.DSH_HOME === 'string' ? env.DSH_HOME.trim() : ''
  if (!raw) return join(homedir(), '.dsh')
  if (raw === '~') return homedir()
  if (raw.startsWith('~/') || raw.startsWith('~\\')) return join(homedir(), raw.slice(2))
  return raw
}

export function resolveSoundsDir(env = process.env) {
  return join(resolveDshHome(env), 'dsh-notify', 'sounds')
}

export function sanitizeAssetName(name) {
  const raw = typeof name === 'string' ? name : ''
  const cleaned = basename(raw.replace(/\\/g, '/')).replace(/[\u0000-\u001f\u007f]/g, '').trim()
  return cleaned.slice(0, 160)
}

function isWav(buffer) {
  return buffer.length >= 12
    && buffer.toString('ascii', 0, 4) === 'RIFF'
    && buffer.toString('ascii', 8, 12) === 'WAVE'
}

function isMp3(buffer) {
  if (buffer.length >= 3 && buffer.toString('ascii', 0, 3) === 'ID3') return true
  return buffer.length >= 2 && buffer[0] === 0xFF && (buffer[1] & 0xE0) === 0xE0
}

function wavDuration(buffer) {
  let offset = 12
  let byteRate = 0
  let dataSize = 0
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4)
    const size = buffer.readUInt32LE(offset + 4)
    const body = offset + 8
    if (id === 'fmt ') {
      if (body + 16 > buffer.length) return null
      const format = buffer.readUInt16LE(body)
      if (format !== 1 && format !== 0xFFFE) return null
      byteRate = buffer.readUInt32LE(body + 8)
    } else if (id === 'data') {
      if (!(byteRate > 0)) return null
      dataSize = Math.min(size, Math.max(0, buffer.length - body))
      break
    }
    offset = body + size + (size % 2)
  }
  if (!(byteRate > 0) || !(dataSize > 0)) return null
  return dataSize / byteRate
}

const BITRATES = {
  '1-1': [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
  '1-2': [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
  '1-3': [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  '2-1': [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
  '2-2': [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
  '2-3': [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
}
const SAMPLE_RATES = {
  3: [44100, 48000, 32000],
  2: [22050, 24000, 16000],
  0: [11025, 12000, 8000],
}

function mp3Frame(buffer, at) {
  if (at + 4 > buffer.length) return null
  if (buffer[at] !== 0xFF || (buffer[at + 1] & 0xE0) !== 0xE0) return null
  const b1 = buffer[at + 1]
  const b2 = buffer[at + 2]
  const versionBits = (b1 >> 3) & 0x03
  const layerBits = (b1 >> 1) & 0x03
  if (versionBits === 1 || layerBits === 0) return null
  const bitrateIndex = (b2 >> 4) & 0x0F
  const sampleRateIndex = (b2 >> 2) & 0x03
  if (bitrateIndex === 0 || bitrateIndex === 15 || sampleRateIndex === 3) return null
  const padding = (b2 >> 1) & 0x01
  const layer = layerBits === 1 ? 3 : layerBits === 2 ? 2 : 1
  const isMpeg1 = versionBits === 3
  const bitrate = BITRATES[`${isMpeg1 ? 1 : 2}-${layer}`][bitrateIndex]
  const sampleRate = SAMPLE_RATES[versionBits][sampleRateIndex]
  const samples = layer === 1 ? 384 : layer === 2 ? 1152 : (isMpeg1 ? 1152 : 576)
  const length = layer === 1
    ? Math.floor((12 * bitrate * 1000 / sampleRate + padding) * 4)
    : Math.floor((layer === 2 ? 144 : (isMpeg1 ? 144 : 72)) * bitrate * 1000 / sampleRate + padding)
  if (!(length >= 4)) return null
  return { samples, sampleRate, length }
}

function mp3Duration(buffer) {
  let offset = 0
  if (buffer.length >= 10 && buffer.toString('ascii', 0, 3) === 'ID3') {
    const size = ((buffer[6] & 0x7f) << 21) | ((buffer[7] & 0x7f) << 14) | ((buffer[8] & 0x7f) << 7) | (buffer[9] & 0x7f)
    offset = 10 + size
  }
  let total = 0
  let frames = 0
  while (offset + 4 <= buffer.length) {
    let found = -1
    let parsed = null
    for (let i = offset; i + 4 <= buffer.length; i += 1) {
      if (buffer[i] === 0xFF && (buffer[i + 1] & 0xE0) === 0xE0) {
        const candidate = mp3Frame(buffer, i)
        if (candidate) { found = i; parsed = candidate; break }
      }
    }
    if (found < 0 || !parsed) break
    total += parsed.samples / parsed.sampleRate
    frames += 1
    offset = found + parsed.length
  }
  return frames > 0 ? total : null
}

function publicMeta(meta) {
  return {
    id: meta.id,
    name: meta.name,
    bytes: meta.bytes,
    mime: meta.mime,
    durationMs: meta.durationMs,
    uploadedAt: meta.uploadedAt,
  }
}

export function createSoundStore(options = {}) {
  const dir = options.dir || resolveSoundsDir(options.env || process.env)
  const indexPath = join(dir, 'index.json')
  const now = options.now || Date.now
  const log = options.debug || (() => {})

  const readIndex = () => {
    try {
      const parsed = JSON.parse(readFileSync(indexPath, 'utf8'))
      return Array.isArray(parsed?.assets) ? parsed.assets : []
    } catch {
      return []
    }
  }

  const writeIndex = (assets) => {
    const tmp = `${indexPath}.${randomUUID()}.tmp`
    writeFileSync(tmp, JSON.stringify({ assets }, null, 2), { encoding: 'utf8', mode: 0o600 })
    renameSync(tmp, indexPath)
  }

  const list = () => {
    if (!existsSync(dir)) return []
    return readIndex()
      .filter((asset) => asset && ASSET_ID.test(asset.id) && ASSET_FILE.test(asset.file) && existsSync(join(dir, asset.file)))
      .map(publicMeta)
  }

  const save = (buffer, rawName) => {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw new AssetError('invalid-audio', 'Audio data is empty')
    if (buffer.length > MAX_ASSET_BYTES) throw new AssetError('too-large', 'Audio file exceeds 10 MB')
    const name = sanitizeAssetName(rawName)
    const ext = extname(name).toLowerCase()
    if (!MIME_BY_EXT[ext]) throw new AssetError('unsupported-type', 'Only MP3 and WAV files are accepted')
    let duration
    if (ext === '.wav') {
      if (!isWav(buffer)) throw new AssetError('invalid-audio', 'File contents are not WAV')
      duration = wavDuration(buffer)
    } else {
      if (!isMp3(buffer)) throw new AssetError('invalid-audio', 'File contents are not MP3')
      duration = mp3Duration(buffer)
    }
    if (!(duration > 0)) throw new AssetError('invalid-audio', 'Audio duration could not be read')
    if (duration > MAX_ASSET_DURATION_SECONDS + 1e-6) throw new AssetError('too-long', 'Audio exceeds 30 seconds')
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    const id = randomUUID()
    const file = `${id}${ext}`
    const target = join(dir, file)
    const tmp = join(dir, `.${id}.tmp`)
    writeFileSync(tmp, buffer, { mode: 0o600 })
    renameSync(tmp, target)
    const meta = {
      id,
      name,
      file,
      bytes: buffer.length,
      mime: MIME_BY_EXT[ext],
      durationMs: Math.round(duration * 1000),
      uploadedAt: now(),
    }
    try {
      const assets = readIndex()
      assets.push(meta)
      writeIndex(assets)
    } catch (error) {
      try { unlinkSync(target) } catch {}
      throw error
    }
    log(`sound saved id=${id} bytes=${meta.bytes} durationMs=${meta.durationMs}`)
    return publicMeta(meta)
  }

  const get = (id) => {
    if (typeof id !== 'string' || !ASSET_ID.test(id)) return null
    const meta = readIndex().find((asset) => asset && asset.id === id)
    if (!meta || !ASSET_ID.test(meta.id) || !ASSET_FILE.test(meta.file)) return null
    try {
      const data = readFileSync(join(dir, meta.file))
      return { data, meta: publicMeta(meta) }
    } catch {
      return null
    }
  }

  const remove = (id) => {
    if (typeof id !== 'string' || !ASSET_ID.test(id)) return false
    const assets = readIndex()
    const index = assets.findIndex((asset) => asset && asset.id === id)
    if (index < 0) return false
    const [removed] = assets.splice(index, 1)
    writeIndex(assets)
    try { unlinkSync(join(dir, removed.file)) } catch {}
    return true
  }

  const cleanup = (referencedIds = []) => {
    if (!existsSync(dir)) return 0
    const referenced = new Set(Array.isArray(referencedIds) ? referencedIds : [])
    const time = now()
    const assets = readIndex()
    const keep = []
    let removed = 0
    for (const asset of assets) {
      if (!asset || !ASSET_ID.test(asset.id) || !ASSET_FILE.test(asset.file)) { removed += 1; continue }
      const fileExists = existsSync(join(dir, asset.file))
      if (!fileExists) { removed += 1; continue }
      if (!referenced.has(asset.id) && time - Number(asset.uploadedAt || 0) > ASSET_TTL_MS) {
        try { unlinkSync(join(dir, asset.file)) } catch {}
        removed += 1
        continue
      }
      keep.push(asset)
    }
    if (removed > 0) writeIndex(keep)
    if (removed > 0) log(`sound cleanup removed=${removed}`)
    return removed
  }

  return { dir, list, save, get, remove, cleanup }
}
