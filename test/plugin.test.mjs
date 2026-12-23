import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (file) => readFileSync(resolve(root, file), 'utf8')

test('README embeds the packaged settings screenshot', () => {
  const manifest = JSON.parse(read('package.json'))
  assert.ok(manifest.files.includes('docs'))
  const match = read('README.md').match(/^!\[[^\]]+\]\((docs\/screenshot-settings\.png)\)$/m)
  assert.ok(match)
  const png = readFileSync(resolve(root, match[1]))
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
  assert.equal(png.readUInt32BE(16), 1577)
  assert.equal(png.readUInt32BE(20), 1033)
})

test('plugin metadata restores a concise localized introduction', () => {
  const manifest = JSON.parse(read('package.json'))
  assert.equal(manifest.name, '@koicarpya/dsh-notify')
  assert.equal(manifest.version, '0.4.0')
  assert.equal(manifest.publishConfig?.access, 'public')
  assert.equal(manifest.description, 'A notification plugin for DeepSeek Harness Desktop on Windows.')
  assert.ok(manifest.files.includes('docs'))
  assert.ok(manifest.files.includes('lib/summary.js'))
  const descriptions = {
    zh: '应用于 Windows 系统 DeepSeek Harness 桌面端的通知插件。',
    en: 'A notification plugin for DeepSeek Harness Desktop on Windows.',
  }
  for (const locale of ['zh', 'en']) {
    const meta = JSON.parse(read(`locale/${locale}.json`)).meta
    assert.equal(meta.title, 'DSH Notify')
    assert.equal(meta.description, descriptions[locale])
    assert.ok(existsSync(resolve(root, meta.detail)))
  }
})

test('configuration renders on the bundle page through the official config form service', () => {
  const manifest = JSON.parse(read('package.json'))
  const client = read('client.js')
  assert.match(client, /id: '@koicarpya\/dsh-notify'/)
  assert.ok(client.includes(`const BUNDLE_NAME = '${manifest.name}'`))
  assert.match(client, /name: 'plugins\.bundle\.config'/)
  assert.doesNotMatch(client, /name: 'plugins\.row\.config'/)
  assert.match(client, /ctx\.configForms\.get\(ENTRY_ID\)/)
  assert.match(client, /return \{ inject: \['slots', 'configForms'\], apply \}/)
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-settings'))
  assert.doesNotMatch(client, /noExtraGroups/)
})

test('detail documents contain one image line pointing to a packaged text-free SVG', () => {
  for (const locale of ['zh', 'en']) {
    const meta = JSON.parse(read(`locale/${locale}.json`)).meta
    const lines = read(meta.detail).trim().split(/\r?\n/)
    assert.equal(lines.length, 1)
    const match = lines[0].match(/^!\[[^\]]+\]\(([^)]+)\)$/)
    assert.ok(match)
    const imagePath = resolve(root, dirname(meta.detail), match[1])
    assert.ok(existsSync(imagePath))
    const svg = readFileSync(imagePath, 'utf8')
    assert.match(svg, /^<svg [^>]*width="640" height="300" viewBox="0 0 640 300"/)
    assert.doesNotMatch(svg, /<(?:text|script|style|foreignObject)\b|\son\w+=/i)
  }
})

test('README uses the confirmed user-oriented interruption wording', () => {
  const readme = read('README.md')
  assert.match(readme, /任务中断报错、达到输出上限、被阻止，或被外部取消等非正常结束时触发。/)
  assert.doesNotMatch(readme, /你|任务最终/)
})
