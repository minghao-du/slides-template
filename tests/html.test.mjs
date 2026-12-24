import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-chromium'

const cli = resolve('theme-minghao/cli/html.mjs')
const example = resolve('examples/minghao/example.md')

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'minghao html '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('protects unrelated files and rejects invalid arguments', (t) => {
  const output = join(tempDir(t), 'existing.html')
  writeFileSync(output, 'Keep this')
  for (const args of [[example, output], [example, example], ['missing.md'], ['--unknown']]) {
    assert.throws(() => execFileSync(process.execPath, [cli, ...args], { stdio: 'pipe' }))
  }
  assert.equal(readFileSync(output, 'utf8'), 'Keep this')
})

test('the example plays from a single file without a network or a server', async (t) => {
  const output = join(tempDir(t), 'copy', 'offline.html')
  execFileSync(process.execPath, [cli, example, output])
  const html = readFileSync(output, 'utf8')
  assert.doesNotMatch(html, /Presenter note link check|data:font\/ttf|<script[^>]+ src=/)
  assert.match(html, /data:font\/woff2/)
  const executablePath = process.env.CHROMIUM_PATH
  const browser = await chromium.launch({
    executablePath,
    channel: executablePath || existsSync(chromium.executablePath()) ? undefined : 'chrome',
  })
  t.after(() => browser.close())
  const page = await browser.newPage({ offline: true })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (request.resourceType() !== 'document') errors.push(request.url().slice(0, 100))
  })
  await page.goto(pathToFileURL(output).href)
  await page.getByRole('heading', { name: 'Minghao', exact: true }).waitFor()
  for (let number = 2; number <= 15; number++) {
    await page.keyboard.press('ArrowRight')
    const slide = page.locator(`#slideshow [data-slidev-no="${number}"]`)
    await slide.waitFor()
    if (number === 3) {
      const background = await slide.locator('[style*="background-image"]').first().evaluate(el => el.style.backgroundImage)
      assert.match(background, /data:image\/svg\+xml;base64,/)
      await page.keyboard.press('p')
      await page.getByTitle('Draw a line', { exact: true }).waitFor()
      await page.keyboard.press('Escape')
      await page.getByTitle('Draw a line', { exact: true }).waitFor({ state: 'hidden' })
    }
    if (number === 8) {
      for (let clicks = 1; clicks <= 3; clicks++) {
        await page.keyboard.press('ArrowRight')
        await page.waitForURL(url => url.hash === `#/8?clicks=${clicks}`)
      }
    }
    if (number === 9) {
      assert.match(await slide.getByText('Local Asset').getAttribute('href'), /^data:image\/svg/)
      assert.equal(await slide.getByText('Documentations').getAttribute('href'), 'https://sli.dev')
    }
  }
  assert.deepEqual(errors, [])
})

test('an external deck supports opt-ins, remote warnings and updating the same file', (t) => {
  const dir = tempDir(t)
  const output = join(dir, 'slides.html')
  mkdirSync(join(dir, 'public'))
  writeFileSync(join(dir, 'public', 'photo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>')
  writeFileSync(join(dir, 'slides.md'), `---
theme: minghao
layout: image-left
image: /photo.svg
---

# Standalone

![Remote](https://example.invalid/remote.png)

[Web link](https://example.org)

<!-- PRIVATE_NOTE_342 -->
`)
  function run(...flags) {
    const result = spawnSync(process.execPath, [cli, ...flags], { cwd: dir, encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stderr, /remote resource needs internet access: https:\/\/example.invalid\/remote.png/)
    assert.doesNotMatch(result.stderr, /example.org/)
  }
  run('--with-notes', '--embed-fonts')
  const privateHtml = readFileSync(output, 'utf8')
  assert.match(privateHtml, /PRIVATE_NOTE_342/)
  assert.match(privateHtml, /data:font\/ttf/)
  run()
  const shared = readFileSync(output, 'utf8')
  assert.doesNotMatch(shared, /PRIVATE_NOTE_342|data:font\/ttf/)
  assert.match(shared, /data:image\/svg\+xml;base64,/)
  assert.match(shared, /https:\/\/example.invalid\/remote.png/)
})
