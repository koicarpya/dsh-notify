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
  assert.equal(png.readUInt32BE(16), 680)
  assert.equal(png.readUInt32BE(20), 1422)
})

test('plugin metadata restores a concise localized introduction', () => {
  const manifest = JSON.parse(read('package.json'))
  assert.equal(manifest.name, '@koicarpya/dsh-notify')
  assert.equal(manifest.version, '0.6.0-rc.2')
  assert.equal(manifest.publishConfig?.access, 'public')
  assert.equal(manifest.description, 'A notification plugin for DeepSeek Harness Desktop and Web.')
  assert.ok(manifest.files.includes('docs'))
  assert.ok(manifest.files.includes('lib/summary.js'))
  assert.ok(manifest.files.includes('lib/sounds.js'))
  assert.ok(manifest.files.includes('lib/speech.js'))
  const descriptions = {
    zh: '应用于 DeepSeek Harness Desktop 与 Web 的通知插件。',
    en: 'A notification plugin for DeepSeek Harness Desktop and Web.',
  }
  for (const locale of ['zh', 'en']) {
    const meta = JSON.parse(read(`locale/${locale}.json`)).meta
    assert.equal(meta.title, 'DSH Notify')
    assert.equal(meta.description, descriptions[locale])
    assert.ok(existsSync(resolve(root, meta.detail)))
  }
  const readme = read('README.md')
  assert.ok(readme.includes('应用于 DeepSeek Harness Desktop 与 Web 的通知插件。'))
  assert.equal(readme.includes('适用于 DeepSeek Harness 桌面端与 Web 端的跨平台通知插件。'), false)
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

test('detail documents show the preview image followed by the three-state table', () => {
  const readme = read('README.md')
  for (const locale of ['zh', 'en']) {
    const meta = JSON.parse(read(`locale/${locale}.json`)).meta
    const lines = read(meta.detail).trim().split(/\r?\n/)
    const match = lines[0].match(/^!\[[^\]]+\]\(([^)]+)\)$/)
    assert.ok(match)
    const imagePath = resolve(root, dirname(meta.detail), match[1])
    assert.ok(existsSync(imagePath))
    const svg = readFileSync(imagePath, 'utf8')
    assert.match(svg, /^<svg [^>]*width="640" height="300" viewBox="0 0 640 300"/)
    assert.doesNotMatch(svg, /<(?:text|script|style|foreignObject)\b|\son\w+=/i)
    const table = lines.filter((line) => line.trim().startsWith('|'))
    assert.ok(table.length >= 5, `${locale} detail table is missing`)
    const body = lines.join('\n')
    for (const label of locale === 'zh'
      ? ['| 等待处理 |', '| 任务完成 |', '| 任务中断 |']
      : ['| Waiting for you |', '| Task completed |', '| Task interrupted |']) {
      assert.ok(body.includes(label), `${locale} detail table is missing ${label}`)
    }
    if (locale === 'zh') {
      for (const row of lines.filter((line) => /^\| (等待处理|任务完成|任务中断) \|/.test(line))) {
        assert.ok(readme.includes(row), `README and detail table differ: ${row}`)
      }
    }
  }
})

test('system notifications do not set a custom icon', () => {
  assert.equal(read('client.js').includes("icon: apiUrl('__dsh-notify/icon')"), false)
  assert.equal(read('index.js').includes('__dsh-notify/icon'), false)
  assert.equal(read('package.json').includes('icon-notify.png'), false)
})

test('README uses the confirmed user-oriented interruption wording', () => {
  const readme = read('README.md')
  assert.match(readme, /任务中断报错、达到输出上限、被阻止，或被外部取消等非正常结束时触发。/)
  assert.doesNotMatch(readme, /你|任务最终/)
})

test('README keeps only current installation copy and drops retired descriptions', () => {
  const readme = read('README.md')
  assert.match(readme, /^## 安装$/m)
  assert.doesNotMatch(readme, /^## 安装与试用$/m)
  assert.match(readme, /^3\. 安装完成后，打开 DSH Notify 的插件详情页进行配置。$/m)
  for (const retired of [
    '真实提醒的正文由当前会话上下文概括',
    '插件详情页：可直接设置 Windows 系统通知',
    '无需克隆仓库，也无需手动执行',
    '无需再点「配置」',
    '## 更新',
    '公共 npm 上的 `dsh-notify` 已被另一插件占用',
    '从 Git 地址安装的第三方插件不参与官方版本检查',
  ]) {
    assert.equal(readme.includes(retired), false, `retired copy remains: ${retired}`)
  }
})

test('shipped copy and metadata are platform-neutral', () => {
  for (const file of [
    'client.js',
    'index.js',
    'lib/summary.js',
    'package.json',
    'locale/zh.json',
    'locale/en.json',
    'cordis.patch.yml',
  ]) {
    assert.equal(read(file).includes('Windows'), false, `Windows-only copy remains in ${file}`)
  }
})

test('README documents cross-platform web usage and permission requirements', () => {
  const readme = read('README.md')
  for (const expected of ['HTTPS', 'localhost', '允许通知', '--public-url', '/ui/', '系统通知']) {
    assert.ok(readme.includes(expected), `README is missing ${expected}`)
  }
  assert.equal(readme.includes('Windows 系统通知'), false)
})

test('README documents custom sounds, voice reading, and multi-tab behavior', () => {
  const readme = read('README.md')
  for (const expected of [
    '## 自定义音效',
    '## 语音朗读',
    '10 MB',
    '30 秒',
    'DeepSeek 内置语音',
    '系统通知关闭或 DeepSeek Harness 在前台时不弹窗、不朗读',
    '改动后立即生效',
    '保存按钮只在存在未保存改动时显示在提醒节奏说明文字下方',
    '音效无论 DeepSeek Harness 在前台还是后台都会播放',
    '每组铃声结束后朗读一次摘要，再进入下一组',
    '<DSH_HOME>/dsh-notify/sounds/',
    'textToSpeech',
    '按提交给 DeepSeek 语音合成接口的字符计费',
    '主标签',
    '打开对应的 DSH 会话',
  ]) {
    assert.ok(readme.includes(expected), `README is missing ${expected}`)
  }
})
